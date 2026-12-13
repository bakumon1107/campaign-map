"use server";

import { revalidatePath } from "next/cache";
import { saveSiteSettings } from "@/features/site-settings/services/site-settings";
import {
  combineToMultiPolygon,
  computeBBox,
  countPoints,
  isPolygonLike,
  MAX_REGION_POINTS,
} from "@/features/site-settings/utils/region-geometry";
import type { Json } from "@/lib/types/supabase";
import { searchRegionCandidates } from "../services/region-search";
import type { RegionCandidate } from "../utils/parse-nominatim";
import { authorizeAdmin } from "./authorize-admin";

const REGION_NAME_MAX = 100;
const QUERY_MAX = 100;

export async function searchRegionAction(
  query: string,
): Promise<{ candidates?: RegionCandidate[]; error?: string }> {
  if (!(await authorizeAdmin())) {
    return { error: "管理者としてログインしてください" };
  }
  const q = typeof query === "string" ? query.trim() : "";
  if (!q) return { error: "市区町村名を入力してください" };
  if (q.length > QUERY_MAX) return { error: "検索語が長すぎます" };

  try {
    const candidates = await searchRegionCandidates(q);
    if (candidates.length === 0) {
      return {
        error:
          "境界が見つかりませんでした。「○○市」「○○町」のように市区町村名で検索するか、地図に手で範囲を描いてください",
      };
    }
    return { candidates };
  } catch (error) {
    console.error("Region search failed:", error);
    return { error: "検索に失敗しました。時間をおいて再度お試しください" };
  }
}

export async function saveRegionAction(input: {
  name: string;
  parts: unknown[];
}): Promise<{ success?: boolean; error?: string }> {
  const user = await authorizeAdmin();
  if (!user) return { error: "管理者としてログインしてください" };

  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const parts = Array.isArray(input?.parts) ? input.parts : [];

  if (!name) return { error: "地域名を入力してください" };
  if (name.length > REGION_NAME_MAX) {
    return { error: `地域名は${REGION_NAME_MAX}文字以内で入力してください` };
  }
  if (parts.length === 0) return { error: "地域を1つ以上追加してください" };
  if (!parts.every(isPolygonLike)) {
    return { error: "地域の形式が正しくありません" };
  }

  const geojson = combineToMultiPolygon(parts);
  if (countPoints(geojson) > MAX_REGION_POINTS) {
    return {
      error:
        "地域の境界が細かすぎます。地域を分けるか、手描きで簡単な範囲を指定してください",
    };
  }

  try {
    await saveSiteSettings(
      {
        region_name: name,
        // interface 型は Json のインデックスシグネチャに合わないため変換する（構造は検証済み）
        region_geojson: geojson as unknown as Json,
        region_bbox: computeBBox(geojson),
      },
      user.id,
    );
  } catch {
    return { error: "保存に失敗しました。時間をおいて再度お試しください" };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function clearRegionAction(): Promise<{
  success?: boolean;
  error?: string;
}> {
  const user = await authorizeAdmin();
  if (!user) return { error: "管理者としてログインしてください" };

  try {
    await saveSiteSettings(
      { region_name: null, region_geojson: null, region_bbox: null },
      user.id,
    );
  } catch {
    return { error: "解除に失敗しました。時間をおいて再度お試しください" };
  }

  revalidatePath("/", "layout");
  return { success: true };
}
