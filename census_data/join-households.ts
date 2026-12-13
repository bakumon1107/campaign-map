import type { HouseholdAreaProperties } from "../src/features/map-posting/utils/household-density";
import type { HouseholdRow } from "./households-csv";

/** 境界データ（mapshaper で市区町村を絞り込み・町丁ごとに統合した後）の1件 */
export interface BoundaryFeature {
  type: "Feature";
  geometry: unknown;
  properties: {
    KEY_CODE: string;
    CITY_NAME?: string;
    S_NAME?: string | null;
    /** 面積（m²）。同じ町丁が複数の図形に分かれていた場合は合計済み */
    AREA?: number;
  };
}

export interface JoinResult {
  features: Array<{
    type: "Feature";
    geometry: unknown;
    properties: HouseholdAreaProperties;
  }>;
  /** 境界はあるが世帯数の集計に対応する町丁がなかったもの（区切りの変更など） */
  unmatchedBoundaries: Array<{ code: string; name: string }>;
  /** 世帯数の集計にあるが境界がなかった末端の町丁（新設・分割など） */
  unmatchedRows: Array<{
    code: string;
    name: string;
    households: number | null;
  }>;
}

export function calculateDensity(
  households: number | null,
  areaM2: number,
): number | null {
  if (households === null || !(areaM2 > 0)) return null;
  return Math.floor(households / (areaM2 / 1_000_000));
}

export function joinHouseholds(
  boundaries: BoundaryFeature[],
  rows: HouseholdRow[],
  cityCodes: string[],
): JoinResult {
  const targetRows = rows.filter((r) => cityCodes.includes(r.cityCode));
  const rowsByKey = new Map(targetRows.map((r) => [r.key, r]));
  const matchedKeys = new Set<string>();

  const features: JoinResult["features"] = [];
  const unmatchedBoundaries: JoinResult["unmatchedBoundaries"] = [];

  for (const boundary of boundaries) {
    const code = boundary.properties.KEY_CODE;
    const row = rowsByKey.get(code);
    const name = `${boundary.properties.CITY_NAME ?? ""}${boundary.properties.S_NAME ?? ""}`;
    const areaM2 = Number(boundary.properties.AREA ?? 0);
    if (row) {
      matchedKeys.add(code);
    } else {
      unmatchedBoundaries.push({ code, name });
    }
    const households = row?.households ?? null;
    features.push({
      type: "Feature",
      geometry: boundary.geometry,
      properties: {
        code,
        name,
        households,
        areaM2: Math.round(areaM2),
        density: calculateDensity(households, areaM2),
      },
    });
  }

  // 末端（下位の丁目を持たない町・丁目）だけを対象に、境界がなかったものを報告する
  const unmatchedRows = targetRows
    .filter((r) => (r.level === 2 || r.level === 4) && !matchedKeys.has(r.key))
    .map((r) => ({
      code: r.key,
      name: `${r.cityName}${r.name}`,
      households: r.households,
    }));

  return { features, unmatchedBoundaries, unmatchedRows };
}
