import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { siteConfig } from "@/config/site";
import PosterMapPageClientOptimized from "@/features/map-poster/components/poster-map-page-client-optimized";
import { getPosterBoardSummaryByDistrict } from "@/features/map-poster/loaders/poster-boards-loaders";
import { districtToPath } from "@/features/map-poster/utils/district-slug";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `ポスター掲示板マップ | ${siteConfig.name}`,
  description: siteConfig.description,
};

export default async function PosterMapPage() {
  // サーバーサイドで区割り別統計データを取得（対象外の区割りは含まれない）
  const summary = await getPosterBoardSummaryByDistrict();

  // 市区町村選挙のように対象が1地域だけなら、一覧を挟まず地図を直接開く
  const districts = Object.keys(summary);
  if (districts.length === 1) {
    redirect(districtToPath(districts[0]));
  }

  return <PosterMapPageClientOptimized initialSummary={summary} />;
}
