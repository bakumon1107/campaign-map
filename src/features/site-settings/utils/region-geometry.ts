import type { BBox, GeoJSONMultiPolygon } from "../types";

/** GeoJSON Polygon / MultiPolygon の最小構造 */
export type PolygonLike =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

/** 地域の座標点数の上限（大きすぎる境界で設定行やページが重くならないように） */
export const MAX_REGION_POINTS = 30000;

function isPosition(p: unknown): p is number[] {
  return (
    Array.isArray(p) &&
    p.length >= 2 &&
    typeof p[0] === "number" &&
    typeof p[1] === "number" &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    p[0] >= -180 &&
    p[0] <= 180 &&
    p[1] >= -90 &&
    p[1] <= 90
  );
}

function isRing(r: unknown): r is number[][] {
  return Array.isArray(r) && r.length >= 4 && r.every(isPosition);
}

function isPolygonCoords(c: unknown): c is number[][][] {
  return Array.isArray(c) && c.length >= 1 && c.every(isRing);
}

/** 入力が有効な Polygon / MultiPolygon かを検証する */
export function isPolygonLike(value: unknown): value is PolygonLike {
  if (typeof value !== "object" || value === null) return false;
  const { type, coordinates } = value as {
    type?: unknown;
    coordinates?: unknown;
  };
  if (type === "Polygon") return isPolygonCoords(coordinates);
  if (type === "MultiPolygon") {
    return (
      Array.isArray(coordinates) &&
      coordinates.length >= 1 &&
      coordinates.every(isPolygonCoords)
    );
  }
  return false;
}

/** Polygon / MultiPolygon の配列を1つの MultiPolygon にまとめる */
export function combineToMultiPolygon(
  parts: readonly PolygonLike[],
): GeoJSONMultiPolygon {
  const coordinates: number[][][][] = [];
  for (const part of parts) {
    if (part.type === "Polygon") {
      coordinates.push(part.coordinates);
    } else {
      coordinates.push(...part.coordinates);
    }
  }
  return { type: "MultiPolygon", coordinates };
}

export function countPoints(geo: GeoJSONMultiPolygon): number {
  let n = 0;
  for (const polygon of geo.coordinates) {
    for (const ring of polygon) n += ring.length;
  }
  return n;
}

/** 範囲 [minLng, minLat, maxLng, maxLat] を求める */
export function computeBBox(geo: GeoJSONMultiPolygon): BBox {
  let minLng = Number.POSITIVE_INFINITY;
  let minLat = Number.POSITIVE_INFINITY;
  let maxLng = Number.NEGATIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  for (const polygon of geo.coordinates) {
    for (const ring of polygon) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lat < minLat) minLat = lat;
        if (lng > maxLng) maxLng = lng;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }
  return [minLng, minLat, maxLng, maxLat];
}

/** 範囲を各方向に ratio（幅・高さに対する割合）だけ広げる */
export function expandBBox(bbox: BBox, ratio: number): BBox {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const dLng = (maxLng - minLng) * ratio;
  const dLat = (maxLat - minLat) * ratio;
  return [
    Math.max(-180, minLng - dLng),
    Math.max(-90, minLat - dLat),
    Math.min(180, maxLng + dLng),
    Math.min(90, maxLat + dLat),
  ];
}

/** Leaflet の LatLngBounds 用 [[south, west], [north, east]] */
export function bboxToLatLngBounds(
  bbox: BBox,
): [[number, number], [number, number]] {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return [
    [minLat, minLng],
    [maxLat, maxLng],
  ];
}

export function isPointInBBox(lat: number, lng: number, bbox: BBox): boolean {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
}

/** 2つの範囲が重なるか（辺が接するだけでも重なりとみなす） */
export function bboxIntersects(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

/** Polygon / MultiPolygon の範囲 */
export function computeGeometryBBox(geometry: PolygonLike): BBox {
  return computeBBox(combineToMultiPolygon([geometry]));
}

/**
 * 地域の外側を塗るためのポリゴン（Leaflet の [lat, lng] 形式）。
 * 外周は地域を大きく囲む矩形、各地域ポリゴンの外周を穴にする。
 */
export function buildOutsideMaskLatLngs(
  geo: GeoJSONMultiPolygon,
  bbox: BBox,
): [number, number][][] {
  // 世界全体だと地図の端の表示が乱れることがあるため、地域の十分外側（各方向に10倍）を外周にする
  const [minLng, minLat, maxLng, maxLat] = expandBBox(bbox, 10);
  const outer: [number, number][] = [
    [minLat, minLng],
    [minLat, maxLng],
    [maxLat, maxLng],
    [maxLat, minLng],
  ];
  const holes = geo.coordinates.map((polygon) =>
    polygon[0].map(([lng, lat]) => [lat, lng] as [number, number]),
  );
  return [outer, ...holes];
}
