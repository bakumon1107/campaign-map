import { type FeatureKey, normalizeFeatures } from "@/config/site";
import {
  DEFAULT_COMPLETED_COLOR,
  isCompletedColorKey,
} from "@/config/status-colors";
import type {
  BBox,
  GeoJSONMultiPolygon,
  SiteRegion,
  SiteSettings,
  SiteSettingsRow,
} from "../types";

/** 環境変数由来の初期値（src/config/site.ts の siteConfig と同じ形） */
export interface SiteSettingsDefaults {
  name: string;
  description: string;
  subtitle: string;
  features: readonly FeatureKey[];
  targetDistricts: readonly string[];
}

function nonEmpty(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function isBBox(value: unknown): value is BBox {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((v) => typeof v === "number" && Number.isFinite(v))
  );
}

function isMultiPolygon(value: unknown): value is GeoJSONMultiPolygon {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { type?: unknown }).type === "MultiPolygon" &&
    Array.isArray((value as { coordinates?: unknown }).coordinates)
  );
}

/** DBの地域データを検証して取り出す（壊れていれば null） */
export function parseRegion(
  row: Pick<SiteSettingsRow, "region_name" | "region_geojson" | "region_bbox">,
): SiteRegion | null {
  if (!isMultiPolygon(row.region_geojson) || !isBBox(row.region_bbox)) {
    return null;
  }
  return {
    name: nonEmpty(row.region_name) ?? "",
    geojson: row.region_geojson,
    bbox: row.region_bbox,
  };
}

/**
 * DB の設定（なければ null）と環境変数の初期値をマージする。
 * DB の値が NULL / 空の項目は初期値を使う。
 */
export function mergeSiteSettings(
  row: SiteSettingsRow | null,
  defaults: SiteSettingsDefaults,
): SiteSettings {
  return {
    name: nonEmpty(row?.site_name) ?? defaults.name,
    description: nonEmpty(row?.site_description) ?? defaults.description,
    // サブタイトルは「空にする」ことも設定として許す（NULL のときだけ初期値）
    subtitle: row?.subtitle != null ? row.subtitle.trim() : defaults.subtitle,
    features:
      row?.features != null
        ? normalizeFeatures(row.features)
        : [...defaults.features],
    targetDistricts:
      row?.target_districts != null
        ? row.target_districts.filter((d) => d.trim().length > 0)
        : [...defaults.targetDistricts],
    region: row ? parseRegion(row) : null,
    completedColor: isCompletedColorKey(row?.completed_color)
      ? row.completed_color
      : DEFAULT_COMPLETED_COLOR,
  };
}

/** 指定した機能が有効かどうか */
export function isFeatureEnabledIn(
  settings: Pick<SiteSettings, "features">,
  feature: FeatureKey,
): boolean {
  return settings.features.includes(feature);
}

/** 指定した区割りが対象かどうか（対象が空なら全区割りが対象） */
export function isTargetDistrictIn(
  settings: Pick<SiteSettings, "targetDistricts">,
  district: string | null | undefined,
): boolean {
  if (!district) return false;
  if (settings.targetDistricts.length === 0) return true;
  return settings.targetDistricts.includes(district);
}
