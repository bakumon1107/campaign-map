/**
 * Nominatim API を使用した逆ジオコーディングサービス
 * OpenStreetMap の無料 API（APIキー不要）
 *
 * 利用規約: https://operations.osmfoundation.org/policies/nominatim/
 * - 1秒に1リクエストを超えないこと
 * - User-Agent を設定すること
 */

import { buildAddressFromGeocode } from "@/features/map-posting/utils/address-utils";
import {
  NOMINATIM_MAX_QUEUE_MS,
  NOMINATIM_TIMEOUT_MS,
  NOMINATIM_USER_AGENT,
  waitForNominatim,
} from "@/lib/services/nominatim";

export interface ReverseGeocodingResult {
  prefecture: string | null;
  city: string | null;
  address: string | null;
  postcode: string | null;
}

interface NominatimAddress {
  province?: string; // 都道府県
  state?: string; // 都道府県（代替）
  "ISO3166-2-lvl4"?: string; // 都道府県コード（例: JP-13）
  city?: string; // 市区
  town?: string; // 町
  village?: string; // 村
  city_district?: string; // 区
  suburb?: string; // 地区
  neighbourhood?: string; // 近隣（丁目）
  quarter?: string; // 街区
  road?: string; // 道路
  house_number?: string; // 番地
  postcode?: string; // 郵便番号
}

interface NominatimResponse {
  address?: NominatimAddress;
  display_name?: string;
  error?: string;
}

const NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org/reverse";

const NO_ADDRESS: ReverseGeocodingResult = {
  prefecture: null,
  city: null,
  address: null,
  postcode: null,
};

/**
 * 座標から住所を引く。
 * 住所がない場所（海上など）は全項目 null の結果を、混雑・タイムアウト・通信エラーなどで
 * 引けなかったときは null を返す（呼び出し側で、既に保存されている住所を消さないようにするため）。
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<ReverseGeocodingResult | null> {
  try {
    const url = new URL(NOMINATIM_BASE_URL);
    url.searchParams.set("lat", lat.toString());
    url.searchParams.set("lon", lng.toString());
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "ja"); // 日本語で結果取得

    // 混んでいるときは住所を諦めて、図形の保存を先に済ませる
    if (!(await waitForNominatim(NOMINATIM_MAX_QUEUE_MS))) {
      console.warn("Reverse geocoding skipped: Nominatim queue is full");
      return null;
    }
    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": NOMINATIM_USER_AGENT,
      },
      // 応答が遅くても図形の保存を長く止めない
      signal: AbortSignal.timeout(NOMINATIM_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error(`Nominatim API error: ${response.status}`);
      return null;
    }

    const data: NominatimResponse = await response.json();

    // "Unable to geocode" など、その場所に住所がないという応答
    if (data.error || !data.address) {
      return NO_ADDRESS;
    }

    return buildAddressFromGeocode(data.address);
  } catch (error) {
    console.error("Reverse geocoding failed:", error);
    return null;
  }
}
