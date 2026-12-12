"use server";

import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { PostingShapeStatus } from "../config/status-config";
import { MAX_POSTING_COUNT } from "../constants/posting";
import {
  assertEventActive,
  authorizeShapeOwnerOrAdmin,
  deleteShape as deleteShapeService,
  saveShape as saveShapeService,
  updateShape as updateShapeService,
  updateShapeStatus as updateShapeStatusService,
} from "../services/posting-shapes";
import type { MapShape } from "../types/posting-types";
import {
  type ActionResult,
  toActionResult,
  UserFacingError,
} from "../utils/action-result";

// 本番では Server Action の例外メッセージがクライアントに届かないため、
// どの操作も失敗の理由を戻り値（ActionResult）で返す

async function requireAuth(): Promise<User> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new UserFacingError("ログインが必要です");
  return user;
}

/**
 * 図形を新しく作る。Server Action は画面を通さずにも呼べるので、受け取った値のうち
 * 図形の種類・座標・プロパティ・イベントだけを使う。作成者はセッションから決め、
 * ステータスは「配布予定」から始める（配布枚数などは updateShapeStatus で入れる）。
 */
export async function saveShape(shape: MapShape) {
  return toActionResult(async () => {
    const user = await requireAuth();
    if (shape.type !== "polygon" && shape.type !== "text") {
      throw new UserFacingError("図形の種類が正しくありません");
    }
    if (!shape.event_id) {
      throw new UserFacingError("イベントが指定されていません");
    }
    await assertEventActive(shape.event_id);
    return saveShapeService({
      type: shape.type,
      coordinates: shape.coordinates,
      properties: shape.properties ?? {},
      event_id: shape.event_id,
      user_id: user.id,
    });
  }, "図形を保存できませんでした");
}

export async function deleteShape(id: string): Promise<ActionResult<void>> {
  return toActionResult(async () => {
    const user = await requireAuth();
    const target = await authorizeShapeOwnerOrAdmin(id, user);
    await assertEventActive(target.event_id);
    await deleteShapeService(id);
  }, "図形を削除できませんでした");
}

/** 図形の形（座標・プロパティ）だけを変える。作成者やイベント、ステータスは変えさせない */
export async function updateShape(
  id: string,
  data: Pick<MapShape, "coordinates" | "properties">,
) {
  return toActionResult(async () => {
    const user = await requireAuth();
    const target = await authorizeShapeOwnerOrAdmin(id, user);
    await assertEventActive(target.event_id);
    return updateShapeService(id, target.type, {
      coordinates: data.coordinates,
      properties: data.properties,
    });
  }, "図形の変更を保存できませんでした");
}

export async function updateShapeStatus(
  id: string,
  status: PostingShapeStatus,
  memo?: string | null,
  postingCount?: number | null,
) {
  return toActionResult(async () => {
    const user = await requireAuth();
    const target = await authorizeShapeOwnerOrAdmin(id, user);
    await assertEventActive(target.event_id);

    if (
      postingCount != null &&
      (!Number.isInteger(postingCount) ||
        postingCount <= 0 ||
        postingCount > MAX_POSTING_COUNT)
    ) {
      throw new UserFacingError(
        `配布枚数は1〜${MAX_POSTING_COUNT}枚で入力してください`,
      );
    }

    return updateShapeStatusService(id, status, memo, postingCount);
  }, "ステータスを更新できませんでした");
}
