"use client";

import { useEffect, useState } from "react";
import type { HouseholdLocalMeta } from "../types/posting-types";

export type LocalHouseholdMetaState =
  | { status: "idle" | "loading"; meta: null }
  /** meta が null なら住民登録データは置かれていない（国勢調査だけを使う） */
  | { status: "done"; meta: HouseholdLocalMeta | null };

/** 説明ファイルの中身を確かめる。形が違えば使わない */
export function parseLocalHouseholdMeta(
  value: unknown,
): HouseholdLocalMeta | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.label !== "string" || !v.label) return null;
  if (typeof v.attribution !== "string" || !v.attribution) return null;
  return {
    label: v.label,
    asOf: typeof v.asOf === "string" ? v.asOf : null,
    attribution: v.attribution,
    ...(typeof v.note === "string" && v.note ? { note: v.note } : {}),
  };
}

/**
 * 市区町村の住民登録データの説明（households-local.json）を読む。
 * 世帯密度を初めて表示するときに1回だけ読む（置いていない地域で余計な読み込みをしないため）。
 */
export function useLocalHouseholdMeta(
  url: string | undefined,
  enabled: boolean,
): LocalHouseholdMetaState {
  const [state, setState] = useState<LocalHouseholdMetaState>({
    status: "idle",
    meta: null,
  });
  const started = state.status !== "idle";

  useEffect(() => {
    if (!enabled || started) return;
    if (!url) {
      setState({ status: "done", meta: null });
      return;
    }
    setState({ status: "loading", meta: null });
    fetch(url)
      .then((response) => (response.ok ? response.json() : null))
      .then((json) =>
        setState({ status: "done", meta: parseLocalHouseholdMeta(json) }),
      )
      .catch(() => setState({ status: "done", meta: null }));
  }, [url, enabled, started]);

  return state;
}
