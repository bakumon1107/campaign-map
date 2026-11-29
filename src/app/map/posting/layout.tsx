import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/features/site-settings/services/site-settings";

// 無効にした機能は URL 直打ちでも開けないようにする
export default async function PostingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await isFeatureEnabled("posting"))) notFound();
  return children;
}
