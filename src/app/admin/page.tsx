import type { Metadata } from "next";
import { BasicSettingsForm } from "@/features/admin/components/basic-settings-form";
import { getAllDistrictsWithBoards } from "@/features/map-poster/services/poster-boards";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";

export const metadata: Metadata = {
  title: "管理画面",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const [settings, districts] = await Promise.all([
    getSiteSettings(),
    getAllDistrictsWithBoards(),
  ]);

  return <BasicSettingsForm settings={settings} districts={districts} />;
}
