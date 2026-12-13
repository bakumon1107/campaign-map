/** 同じサイトの中かどうかを確かめるための仮のオリジン（実際にはアクセスしない） */
const CHECK_ORIGIN = "http://return-url.invalid";

/**
 * ログイン後に戻る先として安全なパスを返す。外部サイトに飛ぶおそれがあるものは "/" にする。
 *
 * "/" で始まっていても、"//evil.example" や "/\evil.example"、タブや改行を挟んだ "/\t/evil.example"
 * （ブラウザは URL を解釈するときにタブ・改行を取り除く）は外部サイトになるため受け付けない。
 */
export function getSafeReturnPath(
  returnUrl: string | null | undefined,
): string {
  if (!returnUrl || !returnUrl.startsWith("/")) return "/";
  for (let i = 0; i < returnUrl.length; i++) {
    const code = returnUrl.charCodeAt(i);
    // 制御文字（タブ・改行など）とバックスラッシュは使わせない
    if (code < 0x20 || code === 0x7f || returnUrl[i] === "\\") return "/";
  }
  try {
    const url = new URL(returnUrl, CHECK_ORIGIN);
    if (url.origin !== CHECK_ORIGIN) return "/";
    // "/.//evil.example" などは正規化すると "//evil.example" になり、
    // 返した先でブラウザが外部サイトとして解釈するので受け付けない
    if (url.pathname.startsWith("//")) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
