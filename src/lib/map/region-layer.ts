import type { Map as LeafletMap } from "leaflet";
import type { BBox, SiteRegion } from "@/features/site-settings/types";
import {
  bboxToLatLngBounds,
  buildOutsideMaskLatLngs,
  expandBBox,
} from "@/features/site-settings/utils/region-geometry";

type Leaflet = typeof import("leaflet");

/** 地域の外へ動かせる余白（地域の幅・高さに対する割合） */
const PAN_MARGIN_RATIO = 0.3;
/** 範囲の外へ出ようとしたときの戻る強さ（1で完全に止める。ゆるめに設定） */
const MAX_BOUNDS_VISCOSITY = 0.8;

// Geoman（描画・編集ツール）の対象から外すためのオプション
const GEOMAN_IGNORE = { pmIgnore: true, snapIgnore: true } as const;

/** 範囲がちょうど収まる位置へアニメーションなしで移動する（点 1 つだけの範囲でも寄りすぎない） */
export function fitToBBox(L: Leaflet, map: LeafletMap, bbox: BBox): void {
  map.fitBounds(L.latLngBounds(bboxToLatLngBounds(bbox)), {
    padding: [16, 16],
    maxZoom: 17,
    animate: false,
  });
}

/**
 * 地図を地域に合わせる。
 * - 地域の周辺（余白付き）より外へはパンできない／それより広くズームアウトできない
 * - 地域の外を半透明グレーで覆い、境界線を引く
 * - fit=true なら地域全体（fitBBox を渡せばその範囲）が収まる位置へ移動する
 *
 * 戻り値はレイヤーと制限を外すクリーンアップ関数。
 */
export function applyRegionToMap(
  L: Leaflet,
  map: LeafletMap,
  region: SiteRegion,
  options: { fit?: boolean; fitBBox?: BBox | null } = {},
): () => void {
  const panBounds = L.latLngBounds(
    bboxToLatLngBounds(expandBBox(region.bbox, PAN_MARGIN_RATIO)),
  );

  // 先にアニメーションなしで位置を決める。
  // Leaflet はズームアニメーション中の移動指示を無視するため、
  // 下限ズームの設定（現在のズームが下限より小さいとアニメーションで拡大する）より前に行う。
  if (options.fit) {
    fitToBBox(L, map, options.fitBBox ?? region.bbox);
  }

  // 余白付きの範囲がちょうど収まるズームより1段だけ引けるようにする
  const minZoom = Math.max(0, map.getBoundsZoom(panBounds) - 1);
  if (map.getZoom() < minZoom) {
    map.setZoom(minZoom, { animate: false });
  }
  map.options.maxBoundsViscosity = MAX_BOUNDS_VISCOSITY;
  map.setMaxBounds(panBounds);
  map.setMinZoom(minZoom);

  const mask = L.polygon(buildOutsideMaskLatLngs(region.geojson, region.bbox), {
    stroke: false,
    fillColor: "#6b7280",
    fillOpacity: 0.35,
    interactive: false,
    ...GEOMAN_IGNORE,
  } as L.PolylineOptions).addTo(map);

  const outline = L.geoJSON(
    region.geojson as GeoJSON.MultiPolygon,
    {
      style: { color: "#2563eb", weight: 2, fill: false, dashArray: "6 4" },
      interactive: false,
      ...GEOMAN_IGNORE,
    } as L.GeoJSONOptions,
  ).addTo(map);

  return () => {
    mask.remove();
    outline.remove();
    // biome-ignore lint/suspicious/noExplicitAny: Leaflet は null で制限解除できるが型定義が未対応
    map.setMaxBounds(null as any);
    map.setMinZoom(0);
  };
}
