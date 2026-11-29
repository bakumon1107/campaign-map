import {
  COMPLETED_COLOR_PRESETS,
  getCompletedColor,
  isCompletedColorKey,
  resolveCssColor,
} from "./status-colors";

describe("completed color presets", () => {
  it("桜と深緑の候補がある", () => {
    expect(COMPLETED_COLOR_PRESETS.sakura.label).toBe("桜");
    expect(COMPLETED_COLOR_PRESETS.forest.color).toBe("#14563A");
  });

  it("候補の色はすべて異なる", () => {
    const colors = Object.values(COMPLETED_COLOR_PRESETS).map((p) => p.color);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it("不明な値は標準の緑にフォールバック", () => {
    expect(getCompletedColor("unknown")).toBe(COMPLETED_COLOR_PRESETS.green);
    expect(getCompletedColor(null)).toBe(COMPLETED_COLOR_PRESETS.green);
    expect(getCompletedColor("sakura")).toBe(COMPLETED_COLOR_PRESETS.sakura);
  });

  it("プロトタイプのプロパティはキーとして扱わない", () => {
    expect(isCompletedColorKey("toString")).toBe(false);
  });
});

describe("resolveCssColor", () => {
  afterEach(() => {
    document.documentElement.style.removeProperty("--status-done");
  });

  it("CSS変数を実際の色に解決する", () => {
    document.documentElement.style.setProperty("--status-done", "#E8799B");
    expect(resolveCssColor("var(--status-done)")).toBe("#E8799B");
  });

  it("変数でなければそのまま返す", () => {
    expect(resolveCssColor("#123456")).toBe("#123456");
  });

  it("未定義の変数は元の値を返す", () => {
    expect(resolveCssColor("var(--undefined-var)")).toBe(
      "var(--undefined-var)",
    );
  });
});
