/**
 * サイト（利用する陣営・団体）ごとの設定。
 *
 * 地域版として使うときは、コードを書き換えずに環境変数（.env / Vercel の Environment Variables）
 * だけで自分たち用のポスターマップにできるようにしている。
 *
 * NEXT_PUBLIC_ で始まる値はブラウザにも埋め込まれるため、秘密情報は入れないこと。
 */

function parseList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

export type FeatureKey = "poster" | "posting";

const ALL_FEATURES: readonly FeatureKey[] = ["poster", "posting"];

function parseFeatures(value: string | undefined): FeatureKey[] {
  const list = parseList(value).filter((v): v is FeatureKey =>
    (ALL_FEATURES as readonly string[]).includes(v),
  );
  return list.length > 0 ? list : [...ALL_FEATURES];
}

export const siteConfig = {
  /** サイト名（ヘッダー・タイトルに表示） 例: "○○市議選 ポスターマップ" */
  name: process.env.NEXT_PUBLIC_SITE_NAME || "ポスター・ポスティングマップ",
  /** サイトの説明文（検索結果・SNSシェアに表示） */
  description:
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION ||
    "ポスター貼りやポスティングの状況を、陣営のメンバーで地図上に共有できます。",
  /** 選挙名 例: "2027年 ○○市議会議員選挙"。空なら表示しない */
  electionName: process.env.NEXT_PUBLIC_ELECTION_NAME || "",
  /**
   * 対象の区割り（poster_boards.district）をカンマ区切りで指定する。
   * 指定すると、それ以外の区割りの掲示板は一覧・地図・更新のすべてで扱わない
   * （他の選挙区の掲示板に誤って貼るのを防ぐため）。空なら全区割りを対象にする。
   * 例: "○○市" / "○○市第1区,○○市第2区"
   */
  targetDistricts: parseList(process.env.NEXT_PUBLIC_TARGET_DISTRICTS),
  /**
   * 使う機能をカンマ区切りで指定する（"poster" / "posting"）。空なら両方。
   * 有効な機能が1つだけなら、トップページを挟まずその機能を直接開く。
   */
  features: parseFeatures(process.env.NEXT_PUBLIC_FEATURES),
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

/** 指定した機能がこのサイトで有効かどうか */
export function isFeatureEnabled(feature: FeatureKey): boolean {
  return siteConfig.features.includes(feature);
}

/** 指定した区割りがこのサイトの対象かどうか */
export function isTargetDistrict(district: string | null | undefined): boolean {
  if (!district) return false;
  if (siteConfig.targetDistricts.length === 0) return true;
  return siteConfig.targetDistricts.includes(district);
}
