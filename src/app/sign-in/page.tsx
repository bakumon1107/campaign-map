import Link from "next/link";
import SimpleSignInForm from "@/features/auth/components/simple-sign-in-form";
import { isFeatureEnabled } from "@/features/site-settings/services/site-settings";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ returnUrl?: string }>;
}) {
  const { returnUrl } = await searchParams;
  const posterEnabled = await isFeatureEnabled("poster");

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="mb-6 text-center text-2xl font-bold">ログイン</h1>
      <SimpleSignInForm returnUrl={returnUrl} />
      {posterEnabled && (
        <Link
          href="/map/poster"
          className="mt-6 block text-center text-sm text-muted-foreground underline"
        >
          ログインせずポスター掲示板マップを見る
        </Link>
      )}
    </div>
  );
}
