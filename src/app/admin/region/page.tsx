import type { Metadata } from "next";
import { RegionEditor } from "@/features/admin/components/region-editor";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";

export const metadata: Metadata = {
  title: "地図の範囲 | 管理画面",
  robots: { index: false, follow: false },
};

export default async function AdminRegionPage() {
  const settings = await getSiteSettings();
  return <RegionEditor region={settings.region} />;
}
