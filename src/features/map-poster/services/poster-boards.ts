import "server-only";

import {
  getSiteSettings,
  isTargetDistrict,
} from "@/features/site-settings/services/site-settings";
import type { BBox } from "@/features/site-settings/types";
import { isTargetDistrictIn } from "@/features/site-settings/utils/merge-settings";
import { createAdminClient } from "@/lib/supabase/adminClient";
import type { Database } from "@/lib/types/supabase";
import { POSTER_MISSION_SLUG } from "../constants/poster-mission";
import type {
  BoardStatus,
  PosterBoard,
  PosterBoardTotal,
} from "../types/poster-types";
import { getPosterBoardStats as getPosterBoardStatsUseCase } from "../use-cases/get-poster-board-stats";
import {
  buildSummaryFromAggregatedRows,
  buildSummaryFromIndividualRows,
  extractUniqueValues,
} from "../utils/board-transforms";
import type { DistrictGroupEntry } from "../utils/district-groups";
import {
  countBoardsByStatus,
  createEmptyStatusCounts,
} from "../utils/poster-stats";

/**
 * ポスター貼りミッションのIDを取得
 */
export async function getPosterMissionId(): Promise<string | null> {
  const supabase = await createAdminClient();

  const { data: mission, error } = await supabase
    .from("missions")
    .select("id")
    .eq("slug", POSTER_MISSION_SLUG)
    .single();

  if (error) {
    console.error("Error fetching poster mission:", error);
    return null;
  }

  return mission?.id ?? null;
}

/**
 * 特定の掲示板でユーザーがミッション達成済みかチェック
 */
export async function checkBoardMissionCompleted(
  boardId: string,
  userId: string,
): Promise<boolean> {
  const missionId = await getPosterMissionId();
  if (!missionId) return false;

  const supabase = await createAdminClient();

  const { data: activities, error } = await supabase
    .from("poster_activities")
    .select(
      `
      id,
      mission_artifacts!inner(
        achievements!inner(
          mission_id,
          user_id
        )
      )
    `,
    )
    .eq("board_id", boardId)
    .eq("mission_artifacts.achievements.user_id", userId)
    .eq("mission_artifacts.achievements.mission_id", missionId);

  if (error) {
    console.error("Error checking board mission completion:", error);
    return false;
  }

  return (activities?.length ?? 0) > 0;
}

// 最小限のデータのみ取得（マップ表示用）- 区割り対応版
export async function getPosterBoardsMinimalByDistrict(district: string) {
  // 対象外の区割りの掲示板は返さない（ローダー経由でクライアントから任意の値が来るため）
  if (!(await isTargetDistrict(district))) return [];

  const supabase = await createAdminClient();

  // 全データを取得するためページネーションを使用
  const allBoards: Pick<
    PosterBoard,
    "id" | "lat" | "long" | "status" | "name" | "address" | "city" | "number"
  >[] = [];
  let hasMore = true;
  let rangeStart = 0;
  const pageSize = 5000; // 5000件ずつ取得

  while (hasMore) {
    const { data, error } = await supabase
      .from("poster_boards")
      .select("id,lat,long,status,name,address,city,number")
      .eq("district", district)
      .not("lat", "is", null) // 座標なしを除外
      .not("long", "is", null) // 座標なしを除外
      .eq("archived", false)
      .range(rangeStart, rangeStart + pageSize - 1)
      .order("id", { ascending: true }); // 一貫した順序を保証

    if (error) {
      console.error("Error fetching poster boards by district:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      hasMore = false;
    } else {
      allBoards.push(...data);

      // 取得したデータが pageSize より少ない場合は最後のページ
      if (data.length < pageSize) {
        hasMore = false;
      } else {
        rangeStart += pageSize;
      }
    }
  }

  return allBoards;
}

// 最小限のデータのみ取得（マップ表示用）- レガシー都道府県版
export async function getPosterBoardsMinimal(prefecture?: string) {
  const supabase = await createAdminClient();

  // 全データを取得するためページネーションを使用
  const allBoards: Pick<
    PosterBoard,
    "id" | "lat" | "long" | "status" | "name" | "address" | "city" | "number"
  >[] = [];
  let hasMore = true;
  let rangeStart = 0;
  const pageSize = 5000; // 5000件ずつ取得

  while (hasMore) {
    let query = supabase
      .from("poster_boards")
      .select("id,lat,long,status,name,address,city,number")
      .eq("archived", false)
      .range(rangeStart, rangeStart + pageSize - 1)
      .order("id", { ascending: true }); // 一貫した順序を保証

    if (prefecture) {
      query = query.eq(
        "prefecture",
        prefecture as Database["public"]["Enums"]["poster_prefecture_enum"],
      );
    }

    const { data, error } = await query;

    if (error) {
      console.error("Error fetching poster boards:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      hasMore = false;
    } else {
      allBoards.push(...data);

      // 取得したデータが pageSize より少ない場合は最後のページ
      if (data.length < pageSize) {
        hasMore = false;
      } else {
        rangeStart += pageSize;
      }
    }
  }

  return allBoards;
}

// 全データ取得（既存の関数名を維持）- レガシー都道府県版
export async function getPosterBoards(prefecture?: string) {
  const supabase = await createAdminClient();

  // Fetch all boards with pagination to bypass Supabase's default limit
  let allBoards: PosterBoard[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    let query = supabase
      .from("poster_boards")
      .select("*")
      .eq("archived", false)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (prefecture) {
      query = query.eq(
        "prefecture",
        prefecture as Database["public"]["Enums"]["poster_prefecture_enum"],
      );
    }

    const { data, error } = await query;

    if (error) {
      console.error("Error fetching poster boards:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      break;
    }

    allBoards = [...allBoards, ...data];

    if (data.length < pageSize) {
      break;
    }

    page++;
  }

  return allBoards;
}

// 全データ取得 - 区割り対応版
export async function getPosterBoardsByDistrict(district: string) {
  const supabase = await createAdminClient();

  // Fetch all boards with pagination to bypass Supabase's default limit
  let allBoards: PosterBoard[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from("poster_boards")
      .select("*")
      .eq("district", district)
      .eq("archived", false)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      console.error("Error fetching poster boards by district:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      break;
    }

    allBoards = [...allBoards, ...data];

    if (data.length < pageSize) {
      break;
    }

    page++;
  }

  return allBoards;
}

// 個別の掲示板の詳細を取得
export async function getPosterBoardDetail(
  boardId: string,
): Promise<PosterBoard | null> {
  const supabase = await createAdminClient();

  const { data, error } = await supabase
    .from("poster_boards")
    .select("*")
    .eq("id", boardId)
    .single();

  if (error) {
    console.error("Error fetching poster board detail:", error);
    return null;
  }

  // 対象外の区割り・アーカイブ済みの掲示板は詳細も返さない
  if (data.archived || !(await isTargetDistrict(data.district))) {
    return null;
  }

  return data;
}

// Get unique prefectures that have poster boards (legacy)
export async function getPrefecturesWithBoards() {
  const supabase = await createAdminClient();

  // Fetch all records with pagination to get all prefectures
  let allPrefectures: string[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from("poster_boards")
      .select("prefecture")
      .not("prefecture", "is", null)
      .eq("archived", false)
      .order("prefecture")
      .order("id", { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      console.error("Error fetching prefectures:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      break;
    }

    allPrefectures = [
      ...allPrefectures,
      ...data.map((item) => item.prefecture).filter(Boolean),
    ];

    if (data.length < pageSize) {
      break;
    }

    page++;
  }

  // Get unique prefectures
  return extractUniqueValues(allPrefectures, (p) => p);
}

// Get unique districts that have poster boards (区割り対応版)
// 対象外の区割りは存在しないものとして扱う（URL直打ちでも開けない）
export async function getDistrictsWithBoards(): Promise<string[]> {
  const [all, settings] = await Promise.all([
    getAllDistrictsWithBoards(),
    getSiteSettings(),
  ]);
  return all.filter((d) => isTargetDistrictIn(settings, d));
}

// 対象設定にかかわらず、掲示板がある全区割り（管理画面の選択肢用）
export async function getAllDistrictsWithBoards(): Promise<string[]> {
  const supabase = await createAdminClient();

  // Fetch all records with pagination to get all districts
  let allDistricts: string[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from("poster_boards")
      .select("district")
      .not("district", "is", null)
      .not("lat", "is", null) // 座標なしを除外
      .not("long", "is", null) // 座標なしを除外
      .eq("archived", false)
      .order("district")
      .order("id", { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      console.error("Error fetching districts:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      break;
    }

    allDistricts = [
      ...allDistricts,
      ...data
        .map((item) => item.district)
        .filter((d): d is string => d !== null),
    ];

    if (data.length < pageSize) {
      break;
    }

    page++;
  }

  // Get unique districts
  return extractUniqueValues(allDistricts, (d) => d);
}

/**
 * 対象区割りのポスター掲示板が収まる範囲 [minLng, minLat, maxLng, maxLat]。
 * ポスティングマップの初期表示に使う。地図の範囲（地域）が設定されていれば、その範囲の中の掲示板だけを数える。
 * 掲示板がなければ null。
 */
export async function getTargetPosterBoardsBBox(): Promise<BBox | null> {
  const [settings, supabase] = await Promise.all([
    getSiteSettings(),
    createAdminClient(),
  ]);

  const query = () => {
    let q = supabase
      .from("poster_boards")
      .select("lat, long")
      .eq("archived", false)
      .not("lat", "is", null)
      .not("long", "is", null);
    if (settings.targetDistricts.length > 0) {
      q = q.in("district", settings.targetDistricts);
    }
    if (settings.region) {
      const [west, south, east, north] = settings.region.bbox;
      q = q
        .gte("lat", south)
        .lte("lat", north)
        .gte("long", west)
        .lte("long", east);
    }
    return q;
  };

  // 端の 1 件ずつを取る（全件を読まずに済む）
  const edge = (column: "lat" | "long", ascending: boolean) =>
    query().order(column, { ascending }).limit(1).maybeSingle();
  const results = await Promise.all([
    edge("long", true),
    edge("lat", true),
    edge("long", false),
    edge("lat", false),
  ]);

  const error = results.find((r) => r.error)?.error;
  if (error) {
    console.error("Error fetching poster boards bbox:", error);
    return null;
  }
  const [west, south, east, north] = results.map((r) => r.data);
  if (!west || !south || !east || !north) return null;
  return [
    Number(west.long),
    Number(south.lat),
    Number(east.long),
    Number(north.lat),
  ];
}

// 統計情報を取得（RPC関数を使用して最適化）
export async function getPosterBoardStats(prefecture: string): Promise<{
  totalCount: number;
  statusCounts: Record<BoardStatus, number>;
}> {
  const supabase = await createAdminClient();
  const result = await getPosterBoardStatsUseCase(
    supabase,
    prefecture as Database["public"]["Enums"]["poster_prefecture_enum"],
  );

  if (!result.success) {
    return {
      totalCount: 0,
      statusCounts: createEmptyStatusCounts(),
    };
  }

  return {
    totalCount: result.totalCount,
    statusCounts: result.statusCounts,
  };
}

// 都道府県別の統計情報のみを取得（集計済みデータ）
export async function getPosterBoardSummaryByPrefecture(): Promise<
  Record<string, { total: number; statuses: Record<BoardStatus, number> }>
> {
  const supabase = await createAdminClient();

  // RPC関数を使用してデータベース側で集計
  const { data: aggregatedData, error: rpcError } = await supabase.rpc(
    "get_poster_board_stats",
  );

  if (rpcError) {
    console.error("Error calling RPC function:", rpcError);
    throw rpcError;
  }

  if (!aggregatedData) {
    return {};
  }

  // RPC関数から返されたデータを整形
  return buildSummaryFromAggregatedRows(
    aggregatedData,
    (row) => row.prefecture,
  );
}

// 特定の都道府県の掲示板総数を取得
export async function getPosterBoardTotalByPrefecture(
  prefecture: string,
): Promise<PosterBoardTotal | null> {
  const supabase = await createAdminClient();

  const { data, error } = await supabase
    .from("poster_board_totals")
    .select("*")
    .eq(
      "prefecture",
      prefecture as Database["public"]["Enums"]["poster_prefecture_enum"],
    )
    .is("city", null) // 都道府県レベルのデータのみ
    .single();

  if (error) {
    console.error("Error fetching poster board total for prefecture:", error);
    return null;
  }

  return data;
}

// 区割りのまとめ方（選挙区など）を取得。未設定・取得失敗なら空（一覧は区割りをそのまま並べる）
export async function getDistrictGroups(): Promise<DistrictGroupEntry[]> {
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("poster_district_groups")
    .select("district, group_name, group_order, district_order")
    .order("group_order", { ascending: true })
    .order("district_order", { ascending: true });

  if (error) {
    console.error("Error fetching district groups:", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    district: row.district,
    groupName: row.group_name,
    groupOrder: row.group_order,
    districtOrder: row.district_order,
  }));
}

// 区割り別の統計情報を取得（集計済みデータ）
export async function getPosterBoardSummaryByDistrict(): Promise<
  Record<string, { total: number; statuses: Record<BoardStatus, number> }>
> {
  const supabase = await createAdminClient();

  // 区割りでグループ化して集計
  // archived=false のデータのみを対象
  // PostgRESTは1リクエストあたり最大1000行しか返さないため、ページングで全件取得する
  const rows: { district: string | null; status: BoardStatus }[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("poster_boards")
      .select("district, status")
      .not("district", "is", null)
      .not("lat", "is", null) // 座標なしを除外
      .not("long", "is", null) // 座標なしを除外
      .eq("archived", false)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      console.error("Error fetching district summary:", error);
      throw error;
    }

    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }

  // データを整形
  // 対象外の区割り（他の選挙区など）は一覧に出さない
  const settings = await getSiteSettings();
  return buildSummaryFromIndividualRows(
    rows.filter((row) => isTargetDistrictIn(settings, row.district)),
    (row) => row.district,
  );
}

// 区割り別の統計情報を取得（特定の区割り）
export async function getPosterBoardStatsByDistrict(district: string): Promise<{
  totalCount: number;
  statusCounts: Record<BoardStatus, number>;
}> {
  if (!(await isTargetDistrict(district))) {
    return { totalCount: 0, statusCounts: createEmptyStatusCounts() };
  }

  const supabase = await createAdminClient();

  // 1000行上限を超える区割りでも正しく集計できるようページングする
  const rows: { status: BoardStatus }[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("poster_boards")
      .select("status")
      .eq("district", district)
      .not("lat", "is", null) // 座標なしを除外
      .not("long", "is", null) // 座標なしを除外
      .eq("archived", false)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      console.error("Error fetching district stats:", error);
      throw error;
    }

    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }

  return { totalCount: rows.length, statusCounts: countBoardsByStatus(rows) };
}

// ===== Archive Functions =====

// Get available archived election terms
export async function getArchivedElectionTerms(): Promise<string[]> {
  const supabase = await createAdminClient();

  const { data, error } = await supabase
    .from("poster_boards")
    .select("election_term")
    .eq("archived", true)
    .not("election_term", "is", null);

  if (error) {
    console.error("Error fetching archived election terms:", error);
    throw error;
  }

  // Get unique election terms
  return extractUniqueValues(data || [], (item) => item.election_term);
}

// Get archived data summary by prefecture for a specific election term
export async function getArchivedPosterBoardSummary(
  electionTerm: string,
): Promise<
  Record<string, { total: number; statuses: Record<BoardStatus, number> }>
> {
  const supabase = await createAdminClient();

  // Use RPC function to avoid 10,000 row limit by doing server-side aggregation
  const { data, error } = await supabase.rpc(
    "get_archived_poster_board_stats",
    {
      p_election_term: electionTerm,
    },
  );

  if (error) {
    console.error("Error fetching archived summary:", error);
    throw error;
  }

  // データを整形
  if (!data || !Array.isArray(data)) {
    return {};
  }

  return buildSummaryFromAggregatedRows(data, (row) => row.prefecture);
}

// Get archived poster boards minimal data for a specific election term and prefecture
export async function getArchivedPosterBoardsMinimal(
  electionTerm: string,
  prefecture: string,
) {
  const supabase = await createAdminClient();

  const allBoards: Pick<
    PosterBoard,
    "id" | "lat" | "long" | "status" | "name" | "address" | "city" | "number"
  >[] = [];
  let hasMore = true;
  let rangeStart = 0;
  const pageSize = 5000;

  while (hasMore) {
    const { data, error } = await supabase
      .from("poster_boards")
      .select("id,lat,long,status,name,address,city,number")
      .eq("election_term", electionTerm)
      .eq(
        "prefecture",
        prefecture as Database["public"]["Enums"]["poster_prefecture_enum"],
      )
      .eq("archived", true)
      .range(rangeStart, rangeStart + pageSize - 1)
      .order("id", { ascending: true });

    if (error) {
      console.error("Error fetching archived poster boards:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      hasMore = false;
    } else {
      allBoards.push(...data);
      if (data.length < pageSize) {
        hasMore = false;
      } else {
        rangeStart += pageSize;
      }
    }
  }

  return allBoards;
}

// Get archived poster board stats for a specific election term and prefecture
export async function getArchivedPosterBoardStats(
  electionTerm: string,
  prefecture: string,
): Promise<{
  totalCount: number;
  statusCounts: Record<BoardStatus, number>;
}> {
  const supabase = await createAdminClient();

  const { data, error } = await supabase
    .from("poster_boards")
    .select("status")
    .eq("election_term", electionTerm)
    .eq(
      "prefecture",
      prefecture as Database["public"]["Enums"]["poster_prefecture_enum"],
    )
    .eq("archived", true);

  if (error) {
    console.error("Error fetching archived stats:", error);
    throw error;
  }

  const statusCounts = countBoardsByStatus(data || []);
  const totalCount = data?.length || 0;

  return { totalCount, statusCounts };
}
