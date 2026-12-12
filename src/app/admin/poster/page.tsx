import type { Metadata } from "next";
import { PosterSettingsForm } from "@/features/admin/components/poster-settings-form";
import { getAllDistrictsWithBoards } from "@/features/map-poster/services/poster-boards";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";

export const metadata: Metadata = {
  title: "管理画面 | ポスター掲示板マップ",
  robots: { index: false, follow: false },
};

export default async function AdminPosterPage() {
  const [settings, districts] = await Promise.all([
    getSiteSettings(),
    getAllDistrictsWithBoards(),
  ]);

  return <PosterSettingsForm settings={settings} districts={districts} />;
}
