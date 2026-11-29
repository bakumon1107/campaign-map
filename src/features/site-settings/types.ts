import type { FeatureKey } from "@/config/site";
import type { CompletedColorKey } from "@/config/status-colors";
import type { Tables } from "@/lib/types/supabase";

export type SiteSettingsRow = Tables<"site_settings">;

/** [minLng, minLat, maxLng, maxLat] */
export type BBox = [number, number, number, number];

export interface SiteRegion {
  name: string;
  /** GeoJSON MultiPolygon */
  geojson: GeoJSONMultiPolygon;
  bbox: BBox;
}

export interface GeoJSONMultiPolygon {
  type: "MultiPolygon";
  coordinates: number[][][][];
}

/** 画面で使う、フォールバック適用済みの設定 */
export interface SiteSettings {
  name: string;
  description: string;
  subtitle: string;
  features: FeatureKey[];
  targetDistricts: string[];
  region: SiteRegion | null;
  /** 「完了」の色（src/config/status-colors.ts のプリセットのキー） */
  completedColor: CompletedColorKey;
}
