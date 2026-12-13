"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toLoginEmail } from "@/lib/utils/login-id";
import { getSafeReturnPath } from "@/lib/utils/return-url";

export async function signInAction(
  _previousState: { error?: string; success?: boolean } | null,
  formData: FormData,
) {
  const loginId = formData.get("loginId")?.toString() ?? "";
  const password = formData.get("password")?.toString();
  const returnUrl = formData.get("returnUrl")?.toString();

  if (!loginId.trim() || !password) {
    return { error: "IDとパスワードを入力してください" };
  }

  const email = toLoginEmail(loginId);
  if (!email) {
    return { error: "IDまたはパスワードが正しくありません" };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: "IDまたはパスワードが正しくありません" };
  }

  // 外部サイトへ飛ばされないよう、サイト内のパスだけを戻り先にする
  return { success: true, redirectUrl: getSafeReturnPath(returnUrl) };
}

export async function signOutAction() {
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect("/");
}
