import "server-only";

import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { isAdmin } from "@/lib/utils/admin";

/**
 * 管理者のみ許可する。userId はクライアントから受け取らず、セッションから取得する。
 * 管理者でなければ null。
 */
export async function authorizeAdmin(): Promise<User | null> {
  const {
    data: { user },
  } = await createClient().auth.getUser();
  return user && isAdmin(user) ? user : null;
}
