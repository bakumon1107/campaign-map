/**
 * Server Action の結果。本番では Server Action で投げた例外のメッセージがクライアントに届かないため、
 * 利用者に見せる失敗の理由は戻り値で返す。
 */
export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

/** 利用者にそのまま見せてよい理由のエラー（権限がない、イベントが終了している など） */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

/**
 * 処理を実行して ActionResult にする。UserFacingError はその理由を、
 * それ以外（DBエラーなど）はログに残して fallbackMessage を返す。
 */
export async function toActionResult<T>(
  fn: () => Promise<T>,
  fallbackMessage: string,
): Promise<ActionResult<T>> {
  try {
    return { success: true, data: await fn() };
  } catch (error) {
    if (error instanceof UserFacingError) {
      return { success: false, error: error.message };
    }
    console.error(fallbackMessage, error);
    return { success: false, error: fallbackMessage };
  }
}

/** クライアント側で ActionResult を受け取り、失敗なら理由をメッセージにした Error を投げる */
export function unwrapActionResult<T>(result: ActionResult<T>): T {
  if (!result.success) throw new Error(result.error);
  return result.data;
}
