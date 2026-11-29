"use server";

import type { User } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { getAllDistrictsWithBoards } from "@/features/map-poster/services/poster-boards";
import { saveSiteSettings } from "@/features/site-settings/services/site-settings";
import { createClient } from "@/lib/supabase/client";
import { isAdmin } from "@/lib/utils/admin";
import { validateBasicSettings } from "../utils/validate-basic-settings";

export type ActionState = { success?: boolean; error?: string } | null;

/** 管理者のみ許可する（userId はクライアントから受け取らず、セッションから取得） */
async function authorizeAdmin(): Promise<User | null> {
  const {
    data: { user },
  } = await createClient().auth.getUser();
  return user && isAdmin(user) ? user : null;
}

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
