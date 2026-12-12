import { type FeatureKey, normalizeFeatures } from "@/config/site";
import {
  type CompletedColorKey,
  DEFAULT_COMPLETED_COLOR,
  isCompletedColorKey,
} from "@/config/status-colors";

export const SITE_NAME_MAX = 100;
export const SITE_DESCRIPTION_MAX = 300;
export const SUBTITLE_MAX = 100;

export interface BasicSettingsInput {
  siteName: string;
  siteDescription: string;
  subtitle: string;
  features: FeatureKey[];
  completedColor: CompletedColorKey;
}

export type ValidationResult =
  | { ok: true; value: BasicSettingsInput }
  | { ok: false; error: string };

function getString(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function getStrings(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

/**
 * 基本設定フォームの値を検証する。
 * - サイト名は必須
 * - 機能は1つ以上（不明な値は捨てる）
 * ポスター掲示板マップの対象区割りは別の画面（validate-poster-settings.ts）で扱う
 */
export function validateBasicSettings(formData: FormData): ValidationResult {
  const siteName = getString(formData, "siteName");
  const siteDescription = getString(formData, "siteDescription");
  const subtitle = getString(formData, "subtitle");
  const rawFeatures = getStrings(formData, "features");
  const rawColor = getString(formData, "completedColor");

  if (!siteName) {
    return { ok: false, error: "サイト名を入力してください" };
  }
  if (siteName.length > SITE_NAME_MAX) {
    return {
      ok: false,
      error: `サイト名は${SITE_NAME_MAX}文字以内で入力してください`,
    };
  }
  if (siteDescription.length > SITE_DESCRIPTION_MAX) {
    return {
      ok: false,
      error: `説明文は${SITE_DESCRIPTION_MAX}文字以内で入力してください`,
    };
  }
  if (subtitle.length > SUBTITLE_MAX) {
    return {
      ok: false,
      error: `サブタイトルは${SUBTITLE_MAX}文字以内で入力してください`,
    };
  }
  if (!rawFeatures.some((f) => f === "poster" || f === "posting")) {
    return { ok: false, error: "使う機能を1つ以上選んでください" };
  }
  if (rawColor && !isCompletedColorKey(rawColor)) {
    return { ok: false, error: "完了の色が正しくありません" };
  }
  return {
    ok: true,
    value: {
      siteName,
      siteDescription,
      subtitle,
      features: normalizeFeatures(rawFeatures),
      completedColor: isCompletedColorKey(rawColor)
        ? rawColor
        : DEFAULT_COMPLETED_COLOR,
    },
  };
}
