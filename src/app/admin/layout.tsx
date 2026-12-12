import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isAdmin } from "@/lib/utils/admin";

export const dynamic = "force-dynamic";

// 管理画面は管理者のみ。未ログインはログイン画面へ、管理者以外は存在しないページとして扱う
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    data: { user },
  } = await createClient().auth.getUser();

  if (!user) {
    redirect(`/sign-in?returnUrl=${encodeURIComponent("/admin")}`);
  }
  if (!isAdmin(user)) {
    notFound();
  }

  return (
    <div className="container mx-auto max-w-3xl space-y-6 p-4">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">管理画面</h1>
        <nav className="flex gap-4 border-b text-sm">
          <Link href="/admin" className="pb-2 hover:underline">
            基本設定
          </Link>
          <Link href="/admin/region" className="pb-2 hover:underline">
            地図の範囲
          </Link>
          <Link href="/admin/poster" className="pb-2 hover:underline">
            ポスター掲示板マップ
          </Link>
        </nav>
      </div>
      {children}
    </div>
  );
}
