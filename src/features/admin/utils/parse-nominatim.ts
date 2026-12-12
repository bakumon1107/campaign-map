import {
  isPolygonLike,
  type PolygonLike,
} from "@/features/site-settings/utils/region-geometry";

/** 地域検索の候補（管理画面に表示する） */
export interface RegionCandidate {
  /** 重複追加を防ぐためのキー（例: "relation/5301639"） */
  key: string;
  name: string;
  displayName: string;
  geojson: PolygonLike;
}

interface NominatimSearchResult {
  osm_type?: unknown;
  osm_id?: unknown;
  category?: unknown;
  type?: unknown;
  name?: unknown;
  display_name?: unknown;
  geojson?: unknown;
}

/**
 * Nominatim search（format=jsonv2, polygon_geojson=1）の結果から、
 * 境界（ポリゴン）を持つ行政区域だけを候補として取り出す。
 */
export function parseNominatimSearch(json: unknown): RegionCandidate[] {
  if (!Array.isArray(json)) return [];

  const candidates: RegionCandidate[] = [];
  const seen = new Set<string>();
  for (const item of json as NominatimSearchResult[]) {
    if (item?.category !== "boundary" || item?.type !== "administrative") {
      continue;
    }
    if (!isPolygonLike(item.geojson)) continue;
    if (typeof item.osm_type !== "string" || item.osm_id == null) continue;

    const key = `${item.osm_type}/${String(item.osm_id)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const displayName =
      typeof item.display_name === "string" ? item.display_name : "";
    const name =
      typeof item.name === "string" && item.name
        ? item.name
        : (displayName.split(",")[0]?.trim() ?? "");

    candidates.push({ key, name, displayName, geojson: item.geojson });
  }
  return candidates;
}
