import "server-only";

import {
  NOMINATIM_TIMEOUT_MS,
  NOMINATIM_USER_AGENT,
  waitForNominatim,
} from "@/lib/services/nominatim";
import {
  parseNominatimSearch,
  type RegionCandidate,
} from "../utils/parse-nominatim";

const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";

/**
 * 市区町村名などで行政区域の境界を検索する（管理画面の地域設定用）。
 * polygon_threshold で境界を簡略化し、保存・表示を軽くする。
 */
export async function searchRegionCandidates(
  query: string,
): Promise<RegionCandidate[]> {
  await waitForNominatim();

  const url = new URL(NOMINATIM_SEARCH_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("countrycodes", "jp");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("polygon_geojson", "1");
  url.searchParams.set("polygon_threshold", "0.0005");
  url.searchParams.set("limit", "8");
  url.searchParams.set("accept-language", "ja");

  const response = await fetch(url.toString(), {
    headers: { "User-Agent": NOMINATIM_USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(NOMINATIM_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Nominatim search error: ${response.status}`);
  }
  return parseNominatimSearch(await response.json());
}
