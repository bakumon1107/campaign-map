import type { Metadata } from "next";
import { BasicSettingsForm } from "@/features/admin/components/basic-settings-form";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";

export const metadata: Metadata = {
  title: "管理画面",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const settings = await getSiteSettings();

  return <BasicSettingsForm settings={settings} />;
}
