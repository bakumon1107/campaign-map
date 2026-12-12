import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/features/site-settings/services/site-settings";

// 無効にした機能は URL 直打ちでも開けないようにする
export default async function PosterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await isFeatureEnabled("poster"))) notFound();
  return children;
}
