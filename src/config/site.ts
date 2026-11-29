/**
 * サイト（陣営・選挙）ごとの設定。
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

export const siteConfig = {
  /** サイト名（ヘッダー・タイトルに表示） 例: "○○市議選 ポスターマップ" */
  name: process.env.NEXT_PUBLIC_SITE_NAME || "ポスター掲示板マップ",
  /** サイトの説明文（検索結果・SNSシェアに表示） */
  description:
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION ||
    "ポスター掲示板の位置と貼り付け状況を確認・共有できます。",
  /** 選挙名 例: "2027年 ○○市議会議員選挙"。空なら表示しない */
  electionName: process.env.NEXT_PUBLIC_ELECTION_NAME || "",
  /**
   * 対象の区割り（poster_boards.district）をカンマ区切りで指定する。
   * 指定すると、それ以外の区割りの掲示板は一覧・地図・更新のすべてで扱わない
   * （他の選挙区の掲示板に誤って貼るのを防ぐため）。空なら全区割りを対象にする。
   * 例: "○○市" / "○○市第1区,○○市第2区"
   */
  targetDistricts: parseList(process.env.NEXT_PUBLIC_TARGET_DISTRICTS),
} as const;

/** 指定した区割りがこのサイトの対象かどうか */
export function isTargetDistrict(district: string | null | undefined): boolean {
  if (!district) return false;
  if (siteConfig.targetDistricts.length === 0) return true;
  return siteConfig.targetDistricts.includes(district);
}
