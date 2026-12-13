/**
 * ログインID（メールアドレスを持たないメンバー向け）の扱い。
 *
 * Supabase Auth のパスワードログインはメールアドレスが必要なので、
 * 「taro」のような ID は内部で「taro@members.invalid」に置き換えて登録・ログインする。
 * .invalid は届くことのない予約ドメイン（RFC 2606）なので、メールが外へ出ることはない。
 * メールアドレス（@ を含む入力）はそのまま使えるので、メールで登録したメンバーもログインできる。
 */
export const LOGIN_ID_DOMAIN = "members.invalid";

/** 半角英小文字・数字・「.」「_」「-」で3〜32文字（先頭は英数字） */
const LOGIN_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export const LOGIN_ID_RULE =
  "IDは半角英数字と「.」「_」「-」で3〜32文字にしてください（先頭は英数字）";

/**
 * 入力された ID またはメールアドレスを、Supabase Auth に渡すメールアドレスにする。
 * ID の形になっていなければ null を返す。
 */
export function toLoginEmail(input: string): string | null {
  const value = input.trim().toLowerCase();
  if (value.includes("@")) {
    return value;
  }
  if (!LOGIN_ID_PATTERN.test(value)) {
    return null;
  }
  return `${value}@${LOGIN_ID_DOMAIN}`;
}
