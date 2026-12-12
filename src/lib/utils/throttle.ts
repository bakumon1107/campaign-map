/**
 * 呼び出しの間隔を intervalMs 以上空ける待機関数を作る。
 * 同時に呼ばれても、呼ばれた順に間隔を空けて1つずつ通す（待つ時刻をその場で予約するため）。
 * 同じサーバープロセスの中でだけ効く（複数のインスタンス間では共有されない）。
 *
 * 返す関数は、通ってよくなるまで待って true を返す。maxWaitMs より長く待つことになるときは、
 * 順番を取らずにすぐ false を返す（混んでいるときに呼び出し元が諦められるようにする）。
 */
export function createThrottle(
  intervalMs: number,
): (maxWaitMs?: number) => Promise<boolean> {
  let nextAvailableAt = 0;
  return async (maxWaitMs = Number.POSITIVE_INFINITY) => {
    const now = Date.now();
    const slot = Math.max(now, nextAvailableAt);
    const wait = slot - now;
    if (wait > maxWaitMs) return false;
    nextAvailableAt = slot + intervalMs;
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    return true;
  };
}
