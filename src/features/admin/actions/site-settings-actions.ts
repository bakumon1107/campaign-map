"use server";

import { revalidatePath } from "next/cache";
import { getAllDistrictsWithBoards } from "@/features/map-poster/services/poster-boards";
import { saveSiteSettings } from "@/features/site-settings/services/site-settings";
import { validateBasicSettings } from "../utils/validate-basic-settings";
import { validatePosterSettings } from "../utils/validate-poster-settings";
import { authorizeAdmin } from "./authorize-admin";

export type ActionState = { success?: boolean; error?: string } | null;

/** 基本設定（サイトの表示・使う機能・完了の色）を保存する。対象区割りには触れない */
export async function updateBasicSettingsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await authorizeAdmin();
  if (!user) {
    return { error: "管理者としてログインしてください" };
  }

  const result = validateBasicSettings(formData);
  if (!result.ok) {
    return { error: result.error };
  }

  const v = result.value;
  try {
    await saveSiteSettings(
      {
        site_name: v.siteName,
        site_description: v.siteDescription || null,
        subtitle: v.subtitle,
        features: v.features,
        completed_color: v.completedColor,
      },
      user.id,
    );
  } catch {
    return { error: "保存に失敗しました。時間をおいて再度お試しください" };
  }

  // 全ページのサイト名・機能・完了の色が変わるため、レイアウトごと再検証する
  revalidatePath("/", "layout");
  return { success: true };
}

/** ポスター掲示板マップの設定（対象区割り）を保存する */
export async function updatePosterSettingsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await authorizeAdmin();
  if (!user) {
    return { error: "管理者としてログインしてください" };
  }

  const districts = await getAllDistrictsWithBoards();
  const result = validatePosterSettings(formData, districts);
  if (!result.ok) {
    return { error: result.error };
  }

  try {
    await saveSiteSettings(
      { target_districts: result.value.targetDistricts },
      user.id,
    );
  } catch {
    return { error: "保存に失敗しました。時間をおいて再度お試しください" };
  }

  // 対象区割りはポスター掲示板マップの一覧・地図・更新可否に効くため、レイアウトごと再検証する
  revalidatePath("/", "layout");
  return { success: true };
}
