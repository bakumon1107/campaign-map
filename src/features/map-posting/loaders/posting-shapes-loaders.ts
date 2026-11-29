"use server";

import { createClient } from "@/lib/supabase/client";
import { loadShapes as loadShapesService } from "../services/posting-shapes";

export async function loadShapes(eventId: string) {
  // 図形には作成メンバー名が含まれるため、ログインユーザーにのみ返す
  // （ページ側でもログイン必須だが、Server Action は直接呼べるためここでも確認する）
  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (!user) {
    throw new Error("認証が必要です");
  }
  return loadShapesService(eventId);
}
