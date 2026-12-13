"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getSafeReturnPath } from "@/lib/utils/return-url";

export async function signInAction(
  _previousState: { error?: string; success?: boolean } | null,
  formData: FormData,
) {
  const email = formData.get("email")?.toString();
  const password = formData.get("password")?.toString();
  const returnUrl = formData.get("returnUrl")?.toString();

  if (!email || !password) {
    return { error: "メールアドレスとパスワードを入力してください" };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: "メールアドレスまたはパスワードが正しくありません" };
  }

  // 外部サイトへ飛ばされないよう、サイト内のパスだけを戻り先にする
  return { success: true, redirectUrl: getSafeReturnPath(returnUrl) };
}

export async function signOutAction() {
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect("/");
}
