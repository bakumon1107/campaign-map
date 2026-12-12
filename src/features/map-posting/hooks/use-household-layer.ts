"use client";

import type {
  GeoJSONOptions,
  Layer,
  Map as LeafletMap,
  PathOptions,
} from "leaflet";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  HOUSEHOLD_BLOCK_MIN_ZOOM,
  HOUSEHOLD_LAYER_ATTRIBUTION,
} from "../constants/households";
import type { HouseholdsDataUrls } from "../types/posting-types";
import {
  formatHouseholdTooltip,
  getHouseholdStyle,
  type HouseholdAreaProperties,
} from "../utils/household-density";

export type HouseholdLayerStatus = "idle" | "loading" | "ready" | "error";
export type HouseholdLevel = "town" | "block";

/** ポスティング区画（overlayPane: 400）より下に描くための専用ペイン */
const HOUSEHOLD_PANE = "householdPane";
const HOUSEHOLD_PANE_Z_INDEX = "350";

/** 今のズームで出す単位。基本単位区が使えないときは常に町丁 */
export function getHouseholdLevel(
  zoom: number,
  blockAvailable: boolean,
): HouseholdLevel {
  return blockAvailable && zoom >= HOUSEHOLD_BLOCK_MIN_ZOOM ? "block" : "town";
}

/**
 * 国勢調査の世帯密度レイヤーを地図に出し入れする。
 * 地図を引いているときは町丁、寄せたときは基本単位区（街区に近い単位）を出す。
 * それぞれのデータは初めて必要になったときに1回だけ取得し、以降は付け外しだけする。
 */
export function useHouseholdLayer(
  map: LeafletMap | null,
  urls: HouseholdsDataUrls | null | undefined,
  visible: boolean,
): HouseholdLayerStatus {
  // L.GeoJSON は @types/leaflet と @types/geojson の版の違いで Layer に代入できないため、
  // 付け外しにしか使わないこのレイヤーは Layer として持つ
  const layersRef = useRef<Partial<Record<HouseholdLevel, Layer>>>({});
  const loadingRef = useRef<
    Partial<Record<HouseholdLevel, Promise<Layer | null>>>
  >({});
  const [blockAvailable, setBlockAvailable] = useState(true);
  const [zoom, setZoom] = useState<number | null>(null);
  const [status, setStatus] = useState<HouseholdLayerStatus>("idle");

  const townUrl = urls?.town;
  const blockUrl = urls?.block;

  useEffect(() => {
    if (!map) return;
    const update = () => setZoom(map.getZoom());
    update();
    map.on("zoomend", update);
    return () => {
      map.off("zoomend", update);
    };
  }, [map]);

  /** 指定した単位のレイヤーを用意する（取得に失敗したら null） */
  const loadLayer = useCallback(
    (level: HouseholdLevel): Promise<Layer | null> => {
      const cached = layersRef.current[level];
      if (cached) return Promise.resolve(cached);
      const pending = loadingRef.current[level];
      if (pending) return pending;

      const url = level === "block" ? blockUrl : townUrl;
      if (!map || !url) return Promise.resolve(null);

      const promise = (async () => {
        try {
          const L = (await import("leaflet")).default;
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const data = await response.json();

          if (!map.getPane(HOUSEHOLD_PANE)) {
            const pane = map.createPane(HOUSEHOLD_PANE);
            pane.style.zIndex = HOUSEHOLD_PANE_Z_INDEX;
          }
          // L.geoJSON のオプションは各区画の図形（Path）にもそのまま渡るので、
          // Path の renderer も指定できる（型定義には含まれないため型を合わせて渡す）
          const options: GeoJSONOptions & PathOptions = {
            pane: HOUSEHOLD_PANE,
            // 数千〜数万の区画を軽く描くため canvas を使う
            renderer: L.canvas({ pane: HOUSEHOLD_PANE }),
            attribution: HOUSEHOLD_LAYER_ATTRIBUTION,
            style: (feature) =>
              getHouseholdStyle(
                feature?.properties as HouseholdAreaProperties | undefined,
              ),
            onEachFeature: (feature, layer) => {
              layer.bindTooltip(
                formatHouseholdTooltip(
                  feature.properties as HouseholdAreaProperties,
                ),
                { sticky: true },
              );
            },
          };
          const layer = L.geoJSON(data, options) as unknown as Layer;
          layersRef.current[level] = layer;
          return layer;
        } catch (error) {
          console.error(`Failed to load household data (${level}):`, error);
          return null;
        } finally {
          delete loadingRef.current[level];
        }
      })();
      loadingRef.current[level] = promise;
      return promise;
    },
    [map, townUrl, blockUrl],
  );

  useEffect(() => {
    if (!map || !townUrl || zoom === null) return;
    let cancelled = false;

    const removeAllExcept = (keep: Layer | null) => {
      for (const layer of Object.values(layersRef.current)) {
        if (layer && layer !== keep && map.hasLayer(layer)) {
          map.removeLayer(layer);
        }
      }
    };

    const apply = async () => {
      if (!visible) {
        removeAllExcept(null);
        return;
      }

      const level = getHouseholdLevel(zoom, blockAvailable);
      if (!layersRef.current[level]) setStatus("loading");

      let layer = await loadLayer(level);
      if (!layer && level === "block") {
        // 基本単位区のデータがなければ、どのズームでも町丁で表示する
        if (!cancelled) setBlockAvailable(false);
        layer = await loadLayer("town");
      }
      if (cancelled) return;
      if (!layer) {
        setStatus("error");
        return;
      }
      // 読み込みが終わるまでは前の単位を出したままにし、終わってから差し替える
      removeAllExcept(layer);
      if (!map.hasLayer(layer)) layer.addTo(map);
      setStatus("ready");
    };

    apply();
    return () => {
      cancelled = true;
    };
  }, [map, townUrl, zoom, visible, blockAvailable, loadLayer]);

  // 地図が作り直されたとき・画面を離れたときにレイヤーを外す
  useEffect(() => {
    return () => {
      if (map) {
        for (const layer of Object.values(layersRef.current)) {
          if (layer && map.hasLayer(layer)) map.removeLayer(layer);
        }
      }
      layersRef.current = {};
      loadingRef.current = {};
    };
  }, [map]);

  return status;
}
