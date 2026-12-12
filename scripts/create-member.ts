/**
 * ポスター貼りメンバーのログインアカウントを作成する。
 *
 * このアプリは一般公開の新規登録画面を持たず、陣営の管理者がメンバーを登録する運用を想定している
 * （知らない人に掲示板ステータスを書き換えられないようにするため）。
 *
 * 使い方:
 *   pnpm run member:create -- --email taro@example.com --password '********' --name 山田太郎
 *
 *   管理者（管理画面を使える共有アカウント）を作る場合は --admin を付ける:
 *   pnpm run member:create -- --admin --email admin@example.com --password '************' --name 事務局
 *
 * 必要な環境変数（.env / .env.local から読み込む）:
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from "@supabase/supabase-js";
import { Command } from "commander";
import dotenv from "dotenv";

dotenv.config({ path: ".env" });
dotenv.config({ path: ".env.local", override: true });

const program = new Command()
  .requiredOption("--email <email>", "ログインに使うメールアドレス")
  .requiredOption("--password <password>", "初期パスワード（8文字以上）")
  .requiredOption("--name <name>", "更新履歴に表示する名前（50文字以内）")
  .option("--admin", "管理画面を使える管理者として作成する", false)
  // `pnpm run member:create -- --email ...` の "--" がそのまま渡ってくるため取り除く
  .parse(process.argv.filter((arg) => arg !== "--"));

const { email, password, name, admin } = program.opts<{
  email: string;
  password: string;
  name: string;
  admin: boolean;
}>();

// 管理者アカウントは複数人で共有する想定のため、長めのパスワードを求める
const MIN_PASSWORD_LENGTH = admin ? 12 : 8;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を .env に設定してください",
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `パスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください${admin ? "（管理者）" : ""}`,
    );
  }
  if (name.length > 50) {
    throw new Error("名前は50文字以内にしてください");
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // 管理者が登録するので確認メールは送らない
    // 管理者判定（src/lib/utils/admin.ts の isAdmin）は app_metadata.roles を見る
    ...(admin ? { app_metadata: { roles: ["admin"] } } : {}),
  });
  if (error || !data.user) {
    throw new Error(`アカウント作成に失敗しました: ${error?.message}`);
  }

  // 更新履歴に表示する名前
  const { error: profileError } = await supabase
    .from("public_user_profiles")
    .upsert({ id: data.user.id, name, address_prefecture: "" });
  if (profileError) {
    throw new Error(
      `アカウントは作成しましたが、名前の登録に失敗しました: ${profileError.message}`,
    );
  }

  console.log(
    `✓ ${name} (${email}) を${admin ? "管理者として" : ""}登録しました`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
