import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PosterMapPageClientOptimized from "@/features/map-poster/components/poster-map-page-client-optimized";
import {
  getDistrictGroups,
  getPosterBoardSummaryByDistrict,
} from "@/features/map-poster/loaders/poster-boards-loaders";
import { groupDistrictSummary } from "@/features/map-poster/utils/district-groups";
import { districtToPath } from "@/features/map-poster/utils/district-slug";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: `ポスター掲示板マップ | ${settings.name}`,
    description: settings.description,
  };
}

export default async function PosterMapPage() {
  // サーバーサイドで区割り別統計データを取得（対象外の区割りは含まれない）
  const [summary, settings, groups] = await Promise.all([
    getPosterBoardSummaryByDistrict(),
    getSiteSettings(),
    getDistrictGroups(),
  ]);

  // 対象が1地域だけなら、一覧を挟まず地図を直接開く
  const districts = Object.keys(summary);
  if (districts.length === 1) {
    redirect(districtToPath(districts[0]));
  }

  return (
    <PosterMapPageClientOptimized
      initialSummary={summary}
      groups={groupDistrictSummary(summary, groups)}
      subtitle={settings.subtitle}
    />
  );
}
