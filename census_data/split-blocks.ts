import type {
  HouseholdBlockChunk,
  HouseholdBlockIndex,
} from "../src/features/map-posting/types/posting-types";
import type { HouseholdAreaProperties } from "../src/features/map-posting/utils/household-density";
import type { BBox } from "../src/features/site-settings/types";
import {
  computeGeometryBBox,
  type PolygonLike,
} from "../src/features/site-settings/utils/region-geometry";

export interface BlockFeature {
  type: "Feature";
  geometry: PolygonLike;
  properties: HouseholdAreaProperties;
}

export interface SplitBlocksResult {
  index: HouseholdBlockIndex;
  /** 目次からの相対パス → そのファイルの中身 */
  files: Map<string, { type: "FeatureCollection"; features: BlockFeature[] }>;
}

function mergeBBox(a: BBox | null, b: BBox): BBox {
  if (!a) return b;
  return [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.max(a[3], b[3]),
  ];
}

/**
 * 基本単位区を市区町村ごとのファイルに分け、各ファイルの範囲を載せた目次を作る。
 * 区画コードの先頭5桁が市区町村コード（都道府県2桁＋市区町村3桁）。
 */
export function splitBlocksByCity(features: BlockFeature[]): SplitBlocksResult {
  const byCity = new Map<
    string,
    { features: BlockFeature[]; bbox: BBox | null }
  >();
  for (const feature of features) {
    const city = feature.properties.code.slice(0, 5);
    const entry = byCity.get(city) ?? { features: [], bbox: null };
    entry.features.push(feature);
    entry.bbox = mergeBBox(entry.bbox, computeGeometryBBox(feature.geometry));
    byCity.set(city, entry);
  }

  const chunks: HouseholdBlockChunk[] = [];
  const files: SplitBlocksResult["files"] = new Map();
  for (const city of Array.from(byCity.keys()).sort()) {
    const entry = byCity.get(city);
    if (!entry?.bbox) continue;
    const file = `${city}.geojson`;
    chunks.push({ city, file, bbox: entry.bbox, count: entry.features.length });
    files.set(file, { type: "FeatureCollection", features: entry.features });
  }
  return { index: { chunks }, files };
}
