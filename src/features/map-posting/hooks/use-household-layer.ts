"use client";

import type {
  GeoJSONOptions,
  Layer,
  LayerGroup,
  Map as LeafletMap,
  PathOptions,
} from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BBox } from "@/features/site-settings/types";
import {
  bboxIntersects,
  computeGeometryBBox,
  isPolygonLike,
} from "@/features/site-settings/utils/region-geometry";
import {
  HOUSEHOLD_BLOCK_MIN_ZOOM,
  HOUSEHOLD_LAYER_ATTRIBUTION,
} from "../constants/households";
import type {
  HouseholdBlockChunk,
  HouseholdBlockIndex,
  HouseholdSource,
  HouseholdsDataUrls,
} from "../types/posting-types";
import {
  formatHouseholdTooltip,
  getHouseholdCategory,
  getHouseholdStyle,
  type HouseholdAreaProperties,
  type HouseholdCategory,
} from "../utils/household-density";

export type HouseholdLayerStatus = "idle" | "loading" | "ready" | "error";
export type HouseholdLevel = "town" | "block";

/** ポスティング区画（overlayPane: 400）より下に描くための専用ペイン */
const HOUSEHOLD_PANE = "householdPane";
const HOUSEHOLD_PANE_Z_INDEX = "350";

/**
 * 区画をまとめたレイヤー（L.GeoJSON / L.LayerGroup）。
 * @types/leaflet と @types/geojson の版の違いで L.GeoJSON・L.LayerGroup が Layer に代入できないため、
 * 地図への付け外し（Layer）と中の区画の出し入れ（LayerGroup の一部）に使う形として持つ。
 */
type HouseholdGroup = Layer &
  Pick<LayerGroup, "hasLayer" | "addLayer" | "removeLayer">;

interface HouseholdFeatureEntry {
  layer: Layer;
  category: HouseholdCategory;
  /** この区画が入っているレイヤー（町丁、または市区町村ごとの基本単位区） */
  group: Pick<LayerGroup, "hasLayer" | "addLayer" | "removeLayer">;
}

interface MapView {
  zoom: number;
  bbox: BBox;
}

/** 今のズームで出す単位。基本単位区が使えないときは常に町丁 */
export function getHouseholdLevel(
  zoom: number,
  blockAvailable: boolean,
): HouseholdLevel {
  return blockAvailable && zoom >= HOUSEHOLD_BLOCK_MIN_ZOOM ? "block" : "town";
}

/** 読み込む基本単位区のファイル: 対象地域（設定があれば）と今見ている範囲の両方にかかるもの */
export function selectBlockChunks(
  chunks: readonly HouseholdBlockChunk[],
  regionBBox: BBox | null,
  viewBBox: BBox,
): HouseholdBlockChunk[] {
  return chunks.filter(
    (chunk) =>
      (!regionBBox || bboxIntersects(chunk.bbox, regionBBox)) &&
      bboxIntersects(chunk.bbox, viewBBox),
  );
}

/** 区画が対象地域の範囲にかかるか（対象地域がなければ常に true） */
export function isFeatureInRegion(
  geometry: unknown,
  regionBBox: BBox | null,
): boolean {
  if (!regionBBox) return true;
  if (!isPolygonLike(geometry)) return false;
  return bboxIntersects(computeGeometryBBox(geometry), regionBBox);
}

/** 非表示にした区分の区画をレイヤーから外し、それ以外を戻す（外した区画はツールチップも出ない） */
export function applyHouseholdFilter(
  entries: readonly HouseholdFeatureEntry[],
  hidden: ReadonlySet<HouseholdCategory>,
): void {
  for (const { layer, category, group } of entries) {
    const show = !hidden.has(category);
    const present = group.hasLayer(layer);
    if (show && !present) group.addLayer(layer);
    else if (!show && present) group.removeLayer(layer);
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

export interface UseHouseholdLayerOptions {
  visible: boolean;
  /** 凡例でチェックを外した区分 */
  hiddenCategories?: ReadonlySet<HouseholdCategory>;
  /** 対象地域の範囲。設定されていれば、この範囲にかかる区画だけを読み込んで出す */
  regionBBox?: BBox | null;
  /** 元データ。local は市区町村の住民登録（町丁単位のみ） */
  source?: HouseholdSource;
  /** local のときに地図右下に出す出典 */
  localAttribution?: string;
}

/** 1つのファイルで全体を出すレイヤー（国勢調査の町丁・住民登録）の読み込み状態 */
interface SingleLayerSlot {
  layer: HouseholdGroup | null;
  loading: Promise<HouseholdGroup | null> | null;
}

function emptySlot(): SingleLayerSlot {
  return { layer: null, loading: null };
}

/**
 * 世帯密度レイヤーを地図に出し入れする。
 * 国勢調査は、地図を引いているときは町丁、寄せたときは基本単位区（街区に近い単位）を出す。
 * 住民登録（source: local）はどのズームでも町丁で出す。
 * 基本単位区は市区町村ごとのファイルに分かれていて、対象地域と今見ている範囲にかかるものだけを読み込む。
 * 読み込んだデータは画面を離れるまで持ち、以降は付け外しだけする。
 */
export function useHouseholdLayer(
  map: LeafletMap | null,
  urls: HouseholdsDataUrls | null | undefined,
  {
    visible,
    hiddenCategories = new Set(),
    regionBBox = null,
    source = "census",
    localAttribution,
  }: UseHouseholdLayerOptions,
): HouseholdLayerStatus {
  const townRef = useRef<SingleLayerSlot>(emptySlot());
  const localRef = useRef<SingleLayerSlot>(emptySlot());
  /** 読み込んだ市区町村ごとの基本単位区をまとめて地図に載せるレイヤー */
  const blockGroupRef = useRef<HouseholdGroup | null>(null);
  const chunkLayersRef = useRef(new Map<string, HouseholdGroup>());
  const chunkLoadingRef = useRef(
    new Map<string, Promise<HouseholdGroup | null>>(),
  );
  const indexRef = useRef<Promise<HouseholdBlockIndex | null> | null>(null);
  const entriesRef = useRef<HouseholdFeatureEntry[]>([]);
  // 読み込み完了時にも今の絞り込みを当てるため、最新の値を ref でも持つ
  const hiddenRef = useRef(hiddenCategories);
  hiddenRef.current = hiddenCategories;

  const [blockAvailable, setBlockAvailable] = useState(true);
  const [view, setView] = useState<MapView | null>(null);
  const [status, setStatus] = useState<HouseholdLayerStatus>("idle");

  const townUrl = urls?.town;
  const blockIndexUrl = urls?.blockIndex;
  const localUrl = urls?.local;
  // 配列は描画のたびに作り直されるので、値で比べられるよう文字列にしておく
  const regionKey = regionBBox ? regionBBox.join(",") : "";
  const region = useMemo(
    () => (regionKey ? (regionKey.split(",").map(Number) as BBox) : null),
    [regionKey],
  );

  useEffect(() => {
    if (!map) return;
    const update = () => {
      const b = map.getBounds();
      setView({
        zoom: map.getZoom(),
        bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
      });
    };
    update();
    // moveend はズームの後にも起きる
    map.on("moveend", update);
    return () => {
      map.off("moveend", update);
    };
  }, [map]);

  /** GeoJSON から区画のレイヤーを作る（対象地域の外の区画は作らない） */
  const buildLayer = useCallback(
    async (data: unknown, attribution?: string): Promise<HouseholdGroup> => {
      const L = (await import("leaflet")).default;
      if (map && !map.getPane(HOUSEHOLD_PANE)) {
        const pane = map.createPane(HOUSEHOLD_PANE);
        pane.style.zIndex = HOUSEHOLD_PANE_Z_INDEX;
      }
      const entries: Array<Omit<HouseholdFeatureEntry, "group">> = [];
      // L.geoJSON のオプションは各区画の図形（Path）にもそのまま渡るので、
      // Path の renderer も指定できる（型定義には含まれないため型を合わせて渡す）
      const options: GeoJSONOptions & PathOptions = {
        pane: HOUSEHOLD_PANE,
        // 数千〜数万の区画を軽く描くため canvas を使う
        renderer: L.canvas({ pane: HOUSEHOLD_PANE }),
        attribution,
        filter: (feature) => isFeatureInRegion(feature.geometry, region),
        style: (feature) =>
          getHouseholdStyle(
            feature?.properties as HouseholdAreaProperties | undefined,
          ),
        onEachFeature: (feature, layer) => {
          const props = feature.properties as HouseholdAreaProperties;
          layer.bindTooltip(formatHouseholdTooltip(props), { sticky: true });
          entries.push({ layer, category: getHouseholdCategory(props) });
        },
      };
      const group = L.geoJSON(
        data as Parameters<typeof L.geoJSON>[0],
        options,
      ) as unknown as HouseholdGroup;
      const withGroup = entries.map((entry) => ({ ...entry, group }));
      applyHouseholdFilter(withGroup, hiddenRef.current);
      entriesRef.current.push(...withGroup);
      return group;
    },
    [map, region],
  );

  /** 1つのファイルで全体を出すレイヤーを読み込む（読み込み済み・読み込み中なら使い回す） */
  const loadSingle = useCallback(
    (
      slot: SingleLayerSlot,
      url: string | undefined,
      attribution: string | undefined,
      label: string,
    ): Promise<HouseholdGroup | null> => {
      if (slot.layer) return Promise.resolve(slot.layer);
      if (slot.loading) return slot.loading;
      if (!url) return Promise.resolve(null);
      const promise = (async () => {
        try {
          const layer = await buildLayer(await fetchJson(url), attribution);
          slot.layer = layer;
          return layer;
        } catch (error) {
          console.error(`Failed to load household data (${label}):`, error);
          return null;
        } finally {
          slot.loading = null;
        }
      })();
      slot.loading = promise;
      return promise;
    },
    [buildLayer],
  );

  const loadTown = useCallback(
    () =>
      loadSingle(townRef.current, townUrl, HOUSEHOLD_LAYER_ATTRIBUTION, "town"),
    [loadSingle, townUrl],
  );

  const loadLocal = useCallback(
    () => loadSingle(localRef.current, localUrl, localAttribution, "local"),
    [loadSingle, localUrl, localAttribution],
  );

  const loadIndex = useCallback((): Promise<HouseholdBlockIndex | null> => {
    if (!blockIndexUrl) return Promise.resolve(null);
    if (!indexRef.current) {
      indexRef.current = fetchJson<HouseholdBlockIndex>(blockIndexUrl)
        .then((index) => (Array.isArray(index?.chunks) ? index : null))
        .catch((error) => {
          console.error("Failed to load household block index:", error);
          return null;
        });
    }
    return indexRef.current;
  }, [blockIndexUrl]);

  const loadChunk = useCallback(
    (chunk: HouseholdBlockChunk): Promise<HouseholdGroup | null> => {
      const cached = chunkLayersRef.current.get(chunk.file);
      if (cached) return Promise.resolve(cached);
      const pending = chunkLoadingRef.current.get(chunk.file);
      if (pending) return pending;
      if (!blockIndexUrl) return Promise.resolve(null);
      const promise = (async () => {
        try {
          // 各ファイルは目次からの相対パス
          const url = new URL(chunk.file, blockIndexUrl).toString();
          const layer = await buildLayer(await fetchJson(url));
          chunkLayersRef.current.set(chunk.file, layer);
          return layer;
        } catch (error) {
          console.error(
            `Failed to load household data (block ${chunk.city}):`,
            error,
          );
          return null;
        } finally {
          chunkLoadingRef.current.delete(chunk.file);
        }
      })();
      chunkLoadingRef.current.set(chunk.file, promise);
      return promise;
    },
    [blockIndexUrl, buildLayer],
  );

  useEffect(() => {
    if (!map || !townUrl || !view) return;
    let cancelled = false;

    const detach = (layer: Layer | null) => {
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    };

    const showBlocks = async (): Promise<boolean> => {
      if (!indexRef.current) setStatus("loading");
      const index = await loadIndex();
      if (cancelled) return true;
      if (!index) {
        // 基本単位区のデータがなければ、どのズームでも町丁で表示する
        setBlockAvailable(false);
        return false;
      }
      const targets = selectBlockChunks(index.chunks, region, view.bbox);
      if (targets.some((c) => !chunkLayersRef.current.has(c.file))) {
        setStatus("loading");
      }
      const layers = await Promise.all(targets.map(loadChunk));
      if (cancelled) return true;

      if (!blockGroupRef.current) {
        const L = (await import("leaflet")).default;
        if (cancelled) return true;
        blockGroupRef.current = L.layerGroup([], {
          attribution: HOUSEHOLD_LAYER_ATTRIBUTION,
        } as L.LayerOptions) as unknown as HouseholdGroup;
      }
      const blockGroup = blockGroupRef.current;
      for (const layer of layers) {
        if (layer && !blockGroup.hasLayer(layer)) blockGroup.addLayer(layer);
      }
      // 読み込みが終わるまでは町丁を出したままにし、終わってから差し替える
      detach(townRef.current.layer);
      detach(localRef.current.layer);
      if (!map.hasLayer(blockGroup)) blockGroup.addTo(map);
      const failed = targets.length > 0 && layers.every((l) => !l);
      setStatus(failed ? "error" : "ready");
      return true;
    };

    /** 1つのファイルで全体を出すレイヤー（国勢調査の町丁・住民登録）に切り替える */
    const showSingle = async (
      slot: SingleLayerSlot,
      load: () => Promise<HouseholdGroup | null>,
      others: Array<HouseholdGroup | null>,
    ) => {
      if (!slot.layer) setStatus("loading");
      const layer = await load();
      if (cancelled) return;
      if (!layer) {
        setStatus("error");
        return;
      }
      for (const other of others) detach(other);
      if (!map.hasLayer(layer)) layer.addTo(map);
      setStatus("ready");
    };

    const showTown = () =>
      showSingle(townRef.current, loadTown, [
        blockGroupRef.current,
        localRef.current.layer,
      ]);

    const apply = async () => {
      if (!visible) {
        detach(townRef.current.layer);
        detach(blockGroupRef.current);
        detach(localRef.current.layer);
        return;
      }
      if (source === "local") {
        await showSingle(localRef.current, loadLocal, [
          townRef.current.layer,
          blockGroupRef.current,
        ]);
        return;
      }
      if (getHouseholdLevel(view.zoom, blockAvailable) === "block") {
        if (await showBlocks()) return;
      }
      await showTown();
    };

    apply();
    return () => {
      cancelled = true;
    };
  }, [
    map,
    townUrl,
    view,
    visible,
    source,
    blockAvailable,
    region,
    loadTown,
    loadLocal,
    loadIndex,
    loadChunk,
  ]);

  // 区分の絞り込みが変わったら、読み込み済みの区画すべてに当てる
  useEffect(() => {
    applyHouseholdFilter(entriesRef.current, hiddenCategories);
  }, [hiddenCategories]);

  // 地図が作り直されたとき・対象地域が変わったとき・画面を離れたときにレイヤーを外して作り直せるようにする
  // biome-ignore lint/correctness/useExhaustiveDependencies: regionKey が変わったら読み込み済みのデータを捨てる
  useEffect(() => {
    return () => {
      if (map) {
        for (const layer of [
          townRef.current.layer,
          blockGroupRef.current,
          localRef.current.layer,
        ]) {
          if (layer && map.hasLayer(layer)) map.removeLayer(layer);
        }
      }
      townRef.current = emptySlot();
      localRef.current = emptySlot();
      blockGroupRef.current = null;
      chunkLayersRef.current = new Map();
      chunkLoadingRef.current = new Map();
      indexRef.current = null;
      entriesRef.current = [];
    };
  }, [map, regionKey]);

  return status;
}
