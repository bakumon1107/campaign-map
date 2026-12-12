/**
 * 「完了」ステータスの色（管理画面で選択）。
 *
 * 注意: 黄・紫・水色は、既存のステータス色（黄=予約、紫=その他、青=ポスティングの配布予定）と
 * 近いため、選ぶと地図上で見分けにくくなることがある。トーンを変えて区別しやすくしている。
 * 赤（エラー）・灰（未貼付）に近い色は候補に入れていない。
 *
 * 選んだ色は CSS 変数 --status-done / --status-done-fill としてページ全体に設定され、
 * マーカー・クラスター・バッジ・ポリゴンがそれを参照する（src/app/layout.tsx）。
 */
export interface CompletedColorPreset {
  label: string;
  /** マーカー・線・バッジの色 */
  color: string;
  /** ポリゴンの塗りなど、淡い色 */
  fill: string;
}

// 色相がはっきり違うものだけに絞っている（似た色を並べると選びにくいため）
export const COMPLETED_COLOR_PRESETS = {
  green: { label: "緑（標準）", color: "#10B981", fill: "#6EE7B7" },
  sakura: { label: "桜", color: "#E8799B", fill: "#F7C6D4" },
  forest: { label: "深緑", color: "#14563A", fill: "#8FC1A6" },
  navy: { label: "紺", color: "#1E3A8A", fill: "#9DB0E0" },
  sky: { label: "水色", color: "#0EA5E9", fill: "#A5DEF7" },
  yellow: { label: "黄", color: "#E2B800", fill: "#F5E38A" },
  purple: { label: "紫", color: "#7E22CE", fill: "#D2B0EE" },
  brown: { label: "茶", color: "#8B5A2B", fill: "#D9B48F" },
} as const satisfies Record<string, CompletedColorPreset>;

export type CompletedColorKey = keyof typeof COMPLETED_COLOR_PRESETS;

export const DEFAULT_COMPLETED_COLOR: CompletedColorKey = "green";

export function isCompletedColorKey(
  value: unknown,
): value is CompletedColorKey {
  return (
    typeof value === "string" && Object.hasOwn(COMPLETED_COLOR_PRESETS, value)
  );
}

/** 不明な値なら標準（緑）を返す */
export function getCompletedColor(key: unknown): CompletedColorPreset {
  return COMPLETED_COLOR_PRESETS[
    isCompletedColorKey(key) ? key : DEFAULT_COMPLETED_COLOR
  ];
}

/** コードから参照するときの CSS 変数（値は layout で設定） */
export const DONE_COLOR_VAR = "var(--status-done)";
export const DONE_FILL_VAR = "var(--status-done-fill)";

/**
 * "var(--x)" を実際の色に解決する。
 * Leaflet のポリゴン（SVG の属性）は CSS 変数を解釈できないため、描画前に変換する。
 */
export function resolveCssColor(value: string): string {
  const match = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (!match || typeof window === "undefined") return value;
  const resolved = getComputedStyle(document.documentElement)
    .getPropertyValue(match[1])
    .trim();
  return resolved || value;
}
