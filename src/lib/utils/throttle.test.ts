import { createThrottle } from "./throttle";

describe("createThrottle", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: 10_000 });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("同時に呼ばれても間隔を空けて順に通す", async () => {
    const wait = createThrottle(1000);
    const passedAt: number[] = [];
    const calls = [0, 1, 2].map((i) =>
      wait().then(() => {
        passedAt[i] = Date.now();
      }),
    );

    await jest.advanceTimersByTimeAsync(3000);
    await Promise.all(calls);

    expect(passedAt).toEqual([10_000, 11_000, 12_000]);
  });

  it("前の呼び出しから間隔が空いていれば待たない", async () => {
    const wait = createThrottle(1000);
    await wait();
    await jest.advanceTimersByTimeAsync(5000);

    const start = Date.now();
    await wait();
    expect(Date.now()).toBe(start);
  });
});
