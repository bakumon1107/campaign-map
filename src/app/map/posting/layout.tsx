import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/config/site";

// NEXT_PUBLIC_FEATURES で無効にした機能は URL 直打ちでも開けないようにする
export default function PostingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isFeatureEnabled("posting")) notFound();
  return children;
}
