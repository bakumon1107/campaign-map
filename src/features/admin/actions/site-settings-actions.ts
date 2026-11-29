"use server";

import { revalidatePath } from "next/cache";
import { getAllDistrictsWithBoards } from "@/features/map-poster/services/poster-boards";
import { saveSiteSettings } from "@/features/site-settings/services/site-settings";
import { validateBasicSettings } from "../utils/validate-basic-settings";
import { authorizeAdmin } from "./authorize-admin";

export type ActionState = { success?: boolean; error?: string } | null;

export async function updateBasicSettingsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await authorizeAdmin();
  if (!user) {
    return { error: "管理者としてログインしてください" };
  }

  const districts = await getAllDistrictsWithBoards();
  const result = validateBasicSettings(formData, districts);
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
        target_districts: v.targetDistricts,
        completed_color: v.completedColor,
      },
      user.id,
    );
  } catch {
    return { error: "保存に失敗しました。時間をおいて再度お試しください" };
  }

  // 全ページのサイト名・機能・対象区割りが変わるため、レイアウトごと再検証する
  revalidatePath("/", "layout");
  return { success: true };
}
