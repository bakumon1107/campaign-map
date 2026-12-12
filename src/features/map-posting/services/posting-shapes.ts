import "server-only";

import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/adminClient";
import type { Tables } from "@/lib/types/supabase";
import { isAdmin, isPostingAdmin } from "@/lib/utils/admin";
import { chunk } from "@/lib/utils/array-utils";
import type { PostingShapeStatus } from "../config/status-config";
import type { MapShape } from "../types/posting-types";
import { UserFacingError } from "../utils/action-result";
import {
  calculatePolygonArea,
  calculatePolygonCentroid,
} from "../utils/polygon-utils";
import { reverseGeocode } from "./reverse-geocoding";

/**
 * 図形の座標から住所情報と中心座標を取得
 * ポリゴンの場合は中心座標を使用
 */
async function getAddressForShape(shape: MapShape): Promise<{
  prefecture: string | null;
  city: string | null;
  address: string | null;
  postcode: string | null;
  lat: number | null;
  lng: number | null;
}> {
  // テキストタイプは住所取得不要
  if (shape.type === "text") {
    return {
      prefecture: null,
      city: null,
      address: null,
      postcode: null,
      lat: null,
      lng: null,
    };
  }

  const centroid = calculatePolygonCentroid(shape.coordinates);

  if (!centroid) {
    console.warn("Could not calculate centroid for shape");
    return {
      prefecture: null,
      city: null,
      address: null,
      postcode: null,
      lat: null,
      lng: null,
    };
  }

  // 住所を引けなかったときは住所なしで保存する（図形の保存を優先する）
  const geocodeResult = await reverseGeocode(centroid.lat, centroid.lng);

  return {
    prefecture: geocodeResult?.prefecture ?? null,
    city: geocodeResult?.city ?? null,
    address: geocodeResult?.address ?? null,
    postcode: geocodeResult?.postcode ?? null,
    lat: centroid.lat,
    lng: centroid.lng,
  };
}

/** 図形を新しく作るときに受け付ける項目（ステータスは既定の「配布予定」から始まる） */
export interface NewShapeInput {
  type: MapShape["type"];
  coordinates: MapShape["coordinates"];
  properties: NonNullable<MapShape["properties"]>;
  event_id: string;
  user_id: string;
}

/** 図形の形を変えるときに受け付ける項目 */
export interface ShapeGeometryInput {
  coordinates?: MapShape["coordinates"];
  properties?: MapShape["properties"];
}

export async function saveShape(shape: NewShapeInput) {
  const supabase = await createAdminClient();

  // ポリゴンの場合、住所情報を取得
  const addressInfo = await getAddressForShape(shape);

  // ポリゴンの場合、面積を計算
  const areaM2 =
    shape.type === "polygon" ? calculatePolygonArea(shape.coordinates) : null;

  const { data, error } = await supabase
    .from("posting_shapes")
    .insert({
      ...shape,
      ...addressInfo, // prefecture, city, address, postcode, lat, lng を追加
      area_m2: areaM2,
    })
    .select()
    .single();

  if (error) {
    console.error("Error saving shape:", error);
    throw error;
  }

  return data;
}

/**
 * 図形の所有者または管理者であることを確認する認可チェック。
 * 続く処理で使うため、図形の種類と属するイベントを返す。
 */
export async function authorizeShapeOwnerOrAdmin(
  id: string,
  user: User,
): Promise<{ type: MapShape["type"]; event_id: string }> {
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("posting_shapes")
    .select("user_id, type, event_id")
    .eq("id", id)
    .single();

  if (error || !data) {
    throw new UserFacingError(
      "図形が見つかりません（削除された可能性があります）",
    );
  }
  if (data.user_id !== user.id && !isAdmin(user) && !isPostingAdmin(user)) {
    throw new UserFacingError(
      "この図形を操作する権限がありません（作成した人か管理者だけが変更できます）",
    );
  }
  return { type: data.type as MapShape["type"], event_id: data.event_id };
}

/** 終了したイベントの図形は変更させない（画面で操作を隠すだけでなくサーバーでも確かめる） */
export async function assertEventActive(eventId: string): Promise<void> {
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("posting_events")
    .select("is_active")
    .eq("id", eventId)
    .maybeSingle();

  if (error) {
    console.error("Error loading posting event:", error);
    throw error;
  }
  if (!data) {
    throw new UserFacingError("イベントが見つかりません");
  }
  if (!data.is_active) {
    throw new UserFacingError("このイベントは終了しているため、変更できません");
  }
}

export async function deleteShape(id: string) {
  const supabase = await createAdminClient();
  const { count, error } = await supabase
    .from("posting_shapes")
    .delete({ count: "exact" })
    .eq("id", id);

  // エラー時は count が null になるので、先にエラーを確かめて原因を残す
  if (error) {
    console.error("Error deleting shape:", error);
    throw error;
  }
  if (count == null || count === 0) {
    throw new UserFacingError(
      "図形が見つかりません（削除された可能性があります）",
    );
  }
}

// URLパラメータ長制限を回避するためのバッチサイズ
const BATCH_SIZE = 200;

export async function loadShapes(eventId: string) {
  const supabase = await createAdminClient();

  // PostgRESTは1リクエスト最大1000行のため、ページングで全件取得する
  const data: Tables<"posting_shapes">[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data: page, error } = await supabase
      .from("posting_shapes")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      console.error("Error loading shapes:", error);
      throw error;
    }

    data.push(...(page ?? []));
    if (!page || page.length < pageSize) break;
  }

  if (data.length === 0) {
    return [];
  }

  // Get unique user IDs
  const userIds = Array.from(
    new Set(data.map((s) => s.user_id).filter((id): id is string => !!id)),
  );

  // Fetch display names for all users (in batches to avoid URL length limit)
  const userDisplayNames: Record<string, string> = {};
  if (userIds.length > 0) {
    const userIdBatches = chunk(userIds, BATCH_SIZE);
    const profileResults = await Promise.all(
      userIdBatches.map((batch) =>
        supabase
          .from("public_user_profiles")
          .select("id, name")
          .in("id", batch),
      ),
    );

    for (const result of profileResults) {
      if (result.data) {
        for (const p of result.data) {
          if (p.id && p.name) {
            userDisplayNames[p.id] = p.name;
          }
        }
      }
    }
  }

  // Merge display names into shapes（配布枚数は posting_shapes.posting_count を使う）
  return data.map((shape) => ({
    ...shape,
    user_display_name: shape.user_id
      ? userDisplayNames[shape.user_id]
      : undefined,
  }));
}

/**
 * 図形の形（座標・プロパティ）だけを更新する。
 * 作成者・イベント・ステータス・配布枚数はここでは変えない（ステータスは updateShapeStatus で変える）。
 */
export async function updateShape(
  id: string,
  type: MapShape["type"],
  data: ShapeGeometryInput,
) {
  const supabase = await createAdminClient();
  const allowedFields: ShapeGeometryInput = {
    ...(data.coordinates !== undefined && { coordinates: data.coordinates }),
    ...(data.properties !== undefined && { properties: data.properties }),
  };

  // coordinates が更新される場合は住所と中心座標、面積も再取得
  let addressInfo: {
    prefecture?: string | null;
    city?: string | null;
    address?: string | null;
    postcode?: string | null;
    lat?: number | null;
    lng?: number | null;
    area_m2?: number | null;
  } = {};
  if (allowedFields.coordinates && type !== "text") {
    const centroid = calculatePolygonCentroid(allowedFields.coordinates);
    if (centroid) {
      const geocodeResult = await reverseGeocode(centroid.lat, centroid.lng);
      addressInfo = {
        // 住所を引けなかった（null）ときは住所の項目を含めず、保存済みの住所を残す
        ...geocodeResult,
        lat: centroid.lat,
        lng: centroid.lng,
        area_m2: calculatePolygonArea(allowedFields.coordinates),
      };
    }
  }

  const updateData = {
    ...allowedFields,
    ...addressInfo,
    updated_at: new Date().toISOString(),
  };

  const { data: rows, error } = await supabase
    .from("posting_shapes")
    .update(updateData)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    console.error("Error updating shape:", error);
    throw error;
  }

  return rows;
}

export async function updateShapeStatus(
  id: string,
  status: PostingShapeStatus,
  memo?: string | null,
  postingCount?: number | null,
) {
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("posting_shapes")
    .update({
      status,
      memo,
      // 配布枚数は「配布完了」のときだけ保持する。
      // 完了のまま枚数未指定（メモだけ更新など）の場合は既存の枚数を残す
      ...(status === "completed"
        ? postingCount != null
          ? { posting_count: postingCount }
          : {}
        : { posting_count: null }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    console.error("Error updating shape status:", error);
    throw error;
  }

  return data;
}
