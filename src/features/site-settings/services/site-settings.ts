import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import { siteConfig } from "@/config/site";
import { createAdminClient } from "@/lib/supabase/adminClient";
import type { TablesUpdate } from "@/lib/types/supabase";
import type { SiteSettings } from "../types";
import {
  isFeatureEnabledIn,
  isTargetDistrictIn,
  mergeSiteSettings,
} from "../utils/merge-settings";

/**
 * サイト設定を取得する（DB → 環境変数 → 既定値）。
 * 管理画面での変更をすぐ反映させるため、毎リクエスト読み直す（1リクエスト内は React cache で1回）。
 */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  // 静的生成・データキャッシュの対象にしない
  await connection();

  try {
    const supabase = await createAdminClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select("*")
      .eq("id", true)
      .maybeSingle();

    if (error) {
      console.error("Error fetching site settings:", error);
      return mergeSiteSettings(null, siteConfig);
    }
    return mergeSiteSettings(data, siteConfig);
  } catch (error) {
    // DBに接続できなくても、環境変数の設定で表示だけは続ける
    console.error("Error in getSiteSettings:", error);
    return mergeSiteSettings(null, siteConfig);
  }
});

export async function isFeatureEnabled(
  feature: Parameters<typeof isFeatureEnabledIn>[1],
): Promise<boolean> {
  return isFeatureEnabledIn(await getSiteSettings(), feature);
}

export async function isTargetDistrict(
  district: string | null | undefined,
): Promise<boolean> {
  return isTargetDistrictIn(await getSiteSettings(), district);
}

/** 設定を保存する（1行を upsert）。認可は呼び出し側（actions）で行うこと */
export async function saveSiteSettings(
  values: Omit<TablesUpdate<"site_settings">, "id" | "updated_at">,
  userId: string,
): Promise<void> {
  const supabase = await createAdminClient();
  const { error } = await supabase
    .from("site_settings")
    .upsert({ id: true, ...values, updated_by: userId });

  if (error) {
    console.error("Error saving site settings:", error);
    throw error;
  }
}
