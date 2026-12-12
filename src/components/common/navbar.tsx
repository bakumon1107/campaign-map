import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";
import { createClient } from "@/lib/supabase/client";
import { isAdmin } from "@/lib/utils/admin";

export default async function Navbar() {
  const supabase = createClient();
  const [
    {
      data: { user },
    },
    settings,
  ] = await Promise.all([supabase.auth.getUser(), getSiteSettings()]);

  return (
    <nav className="sticky top-4 z-50 w-full flex justify-center h-16">
      <div className="px-4 w-full flex justify-between items-center gap-2 text-sm bg-white border-b border-b-foreground/10 mx-4 rounded-2xl ">
        <div className="flex gap-5 items-center font-semibold min-w-[60px]">
          <Link href="/" className="flex items-center gap-4">
            <div className="text-lg">{settings.name}</div>
          </Link>
        </div>
        {user ? (
          <div className="flex items-center gap-2">
            {isAdmin(user) && (
              <Link
                href="/admin"
                className="whitespace-nowrap rounded-md px-2 py-2 text-sm font-semibold hover:bg-muted"
              >
                管理
              </Link>
            )}
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                ログアウト
              </Button>
            </form>
          </div>
        ) : (
          <Link
            href="/sign-in"
            className="rounded-md border px-3 py-2 text-sm font-semibold"
          >
            ログイン
          </Link>
        )}
      </div>
    </nav>
  );
}
