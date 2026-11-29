import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageBreadcrumb } from "@/components/common/page-breadcrumb";
import {
  getPosterBoardStatsByDistrictAction,
  getUserEditedBoardIdsByDistrictAction,
} from "@/features/map-poster/actions/poster-boards";
import DetailedPosterMapClient from "@/features/map-poster/components/detailed-poster-map-client";
import { getDistrictsWithBoards } from "@/features/map-poster/loaders/poster-boards-loaders";
import { decodeDistrictParam } from "@/features/map-poster/utils/district-slug";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";
import { createClient } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

// 地図の初期表示（掲示板読み込み後は掲示板全体が収まるよう自動でズームする）
const JAPAN_CENTER: [number, number] = [36.2048, 138.2529];
const JAPAN_ZOOM = 6;

async function findDistrict(param: string): Promise<string | undefined> {
  const name = decodeDistrictParam(param);
  const validDistricts = await getDistrictsWithBoards();
  return validDistricts.find((d) => d === name);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ district: string }>;
}): Promise<Metadata> {
  const { district: districtParam } = await params;
  const district = await findDistrict(districtParam);

  const settings = await getSiteSettings();
  if (district) {
    return {
      title: `${district}のポスター掲示板 | ${settings.name}`,
      description: `${district}のポスター掲示板の配置状況を確認できます`,
    };
  }

  return { title: settings.name, description: settings.description };
}

export default async function DistrictPosterMapPage({
  params,
}: {
  params: Promise<{ district: string }>;
}) {
  const { district: districtParam } = await params;
  const district = await findDistrict(districtParam);

  if (!district) {
    return redirect("/map/poster");
  }

  const supabase = createClient();
  const [
    stats,
    {
      data: { user },
    },
    settings,
  ] = await Promise.all([
    getPosterBoardStatsByDistrictAction(district),
    supabase.auth.getUser(),
    getSiteSettings(),
  ]);

  const userEditedBoardIds = user
    ? await getUserEditedBoardIdsByDistrictAction(district, user.id)
    : [];

  return (
    <>
      <div className="container mx-auto max-w-7xl px-4 pt-4">
        <PageBreadcrumb
          items={[
            { label: "トップ", href: "/" },
            { label: "ポスター掲示板マップ", href: "/map/poster" },
            { label: district },
          ]}
        />
      </div>
      <DetailedPosterMapClient
        userId={user?.id}
        prefecture={district}
        prefectureName={district}
        center={JAPAN_CENTER}
        initialStats={stats}
        boardTotal={null}
        userEditedBoardIds={userEditedBoardIds}
        defaultZoom={JAPAN_ZOOM}
        isDistrict={true}
        fitToBoards={true}
        subtitle={settings.subtitle}
        region={settings.region}
      />
    </>
  );
}
