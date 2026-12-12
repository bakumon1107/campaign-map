/**
 * サイト設定の「初期値」（環境変数）。
 *
 * 実際に使う設定は、管理画面で保存した値（site_settings テーブル）を優先し、
 * 未設定の項目だけここの値を使う（src/features/site-settings 参照）。
 * 管理画面を使わずに環境変数だけで運用することもできる。
 *
 * NEXT_PUBLIC_ で始まる値はブラウザにも埋め込まれるため、秘密情報は入れないこと。
 */

export function parseList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

export type FeatureKey = "poster" | "posting";

export const ALL_FEATURES: readonly FeatureKey[] = ["poster", "posting"];

/** 有効な機能だけに絞る。1つもなければ両方有効にする */
export function normalizeFeatures(values: readonly string[]): FeatureKey[] {
  const list = ALL_FEATURES.filter((f) => values.includes(f));
  return list.length > 0 ? list : [...ALL_FEATURES];
}

export const siteConfig = {
  /** サイト名（ヘッダー・タイトルに表示） */
  name: process.env.NEXT_PUBLIC_SITE_NAME || "ポスター・ポスティングマップ",
  /** サイトの説明文（検索結果・SNSシェアに表示） */
  description:
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION ||
    "ポスター貼りやポスティングの状況を、陣営のメンバーで地図上に共有できます。",
  /** 見出しの上に出す一文。空なら表示しない（NEXT_PUBLIC_ELECTION_NAME は旧名） */
  subtitle:
    process.env.NEXT_PUBLIC_SUBTITLE ||
    process.env.NEXT_PUBLIC_ELECTION_NAME ||
    "",
  /**
   * 対象の区割り（poster_boards.district）。空なら全区割りを対象にする。
   * 指定すると、それ以外の区割りの掲示板は一覧・地図・更新のすべてで扱わない。
   */
  targetDistricts: parseList(process.env.NEXT_PUBLIC_TARGET_DISTRICTS),
  /** 使う機能（"poster" / "posting"）。空なら両方 */
  features: normalizeFeatures(parseList(process.env.NEXT_PUBLIC_FEATURES)),
  /**
   * ポスティングマップに国勢調査の世帯密度レイヤーを出すかどうか（"true" で有効）。
   * 有効にする前に census_data/README.md の手順で世帯数データを Storage に置くこと。
   */
  householdLayer: process.env.NEXT_PUBLIC_HOUSEHOLD_LAYER === "true",
  /**
   * このサイトで動いているソースコードのURL（AGPL-3.0 第13条によりフッターで提示する）。
   * フォークして改変・公開する場合は、自分たちのリポジトリのURLに変更すること。
   */
  sourceCodeUrl:
    process.env.NEXT_PUBLIC_SOURCE_CODE_URL ||
    "https://github.com/bakumon1107/campaign-map",
} as const;

/** 派生元（上流）のリポジトリ。AGPL-3.0 の帰属表示として常に表示する */
export const UPSTREAM_REPOSITORY_URL =
  "https://github.com/team-mirai-volunteer/action-board";
