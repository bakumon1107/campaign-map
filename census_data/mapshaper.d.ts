declare module "mapshaper" {
  /**
   * コマンドを実行し、-o の出力をファイル名ごとのオブジェクトで返す（ファイルには書き込まない）。
   * argv は配列で渡すと、パスや式に空白・引用符が含まれても安全に渡せる。
   */
  export function applyCommands(
    argv: string | string[],
    input?: Record<string, unknown>,
  ): Promise<Record<string, string | Uint8Array>>;
}
