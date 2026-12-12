/**
 * 呼び出しの間隔を intervalMs 以上空ける待機関数を作る。
 * 同時に呼ばれても、呼ばれた順に間隔を空けて1つずつ通す（待つ時刻をその場で予約するため）。
 * 同じサーバープロセスの中でだけ効く（複数のインスタンス間では共有されない）。
 */
export function createThrottle(intervalMs: number): () => Promise<void> {
  let nextAvailableAt = 0;
  return async () => {
    const now = Date.now();
    const slot = Math.max(now, nextAvailableAt);
    nextAvailableAt = slot + intervalMs;
    const wait = slot - now;
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  };
}
