import { normalizeFeatures, parseList } from "./site";

describe("siteConfig（環境変数の初期値）", () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = originalEnv;
    jest.resetModules();
  });

  function loadWithEnv(env: Record<string, string>) {
    process.env = { ...originalEnv, ...env };
    let mod: typeof import("./site") | undefined;
    jest.isolateModules(() => {
      mod = require("./site");
    });
    if (!mod) throw new Error("failed to load ./site");
    return mod;
  }

  it("環境変数でサイト名・サブタイトルを差し替えられる", () => {
    const { siteConfig } = loadWithEnv({
      NEXT_PUBLIC_SITE_NAME: "○○後援会マップ",
      NEXT_PUBLIC_SUBTITLE: "2027年 ○○の活動",
    });
    expect(siteConfig.name).toBe("○○後援会マップ");
    expect(siteConfig.subtitle).toBe("2027年 ○○の活動");
  });

  it("旧名の NEXT_PUBLIC_ELECTION_NAME もサブタイトルとして読む", () => {
    const { siteConfig } = loadWithEnv({
      NEXT_PUBLIC_SUBTITLE: "",
      NEXT_PUBLIC_ELECTION_NAME: "旧設定の見出し",
    });
    expect(siteConfig.subtitle).toBe("旧設定の見出し");
  });

  it("FEATURES と TARGET_DISTRICTS をカンマ区切りで読む", () => {
    const { siteConfig } = loadWithEnv({
      NEXT_PUBLIC_FEATURES: "posting, unknown",
      NEXT_PUBLIC_TARGET_DISTRICTS: " ○○市第1区 , ○○市第2区 ,",
    });
    expect(siteConfig.features).toEqual(["posting"]);
    expect(siteConfig.targetDistricts).toEqual(["○○市第1区", "○○市第2区"]);
  });
});

describe("parseList / normalizeFeatures", () => {
  it("空要素と前後の空白を除く", () => {
    expect(parseList(" a , ,b ")).toEqual(["a", "b"]);
    expect(parseList(undefined)).toEqual([]);
  });

  it("不明な値だけなら両方有効にフォールバック", () => {
    expect(normalizeFeatures(["foo"])).toEqual(["poster", "posting"]);
    expect(normalizeFeatures(["posting", "poster"])).toEqual([
      "poster",
      "posting",
    ]);
  });
});
