describe("siteConfig", () => {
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

  it("環境変数でサイト名・選挙名を差し替えられる", () => {
    const { siteConfig } = loadWithEnv({
      NEXT_PUBLIC_SITE_NAME: "○○市議選ポスターマップ",
      NEXT_PUBLIC_ELECTION_NAME: "2027年○○市議会議員選挙",
    });
    expect(siteConfig.name).toBe("○○市議選ポスターマップ");
    expect(siteConfig.electionName).toBe("2027年○○市議会議員選挙");
  });

  it("TARGET_DISTRICTS未設定なら全区割りが対象", () => {
    const { isTargetDistrict } = loadWithEnv({
      NEXT_PUBLIC_TARGET_DISTRICTS: "",
    });
    expect(isTargetDistrict("東京2区")).toBe(true);
    expect(isTargetDistrict(null)).toBe(false);
  });

  it("FEATURES未設定なら両方の機能が有効", () => {
    const { isFeatureEnabled } = loadWithEnv({ NEXT_PUBLIC_FEATURES: "" });
    expect(isFeatureEnabled("poster")).toBe(true);
    expect(isFeatureEnabled("posting")).toBe(true);
  });

  it("FEATURESで機能を絞れる（不明な値は無視）", () => {
    const { isFeatureEnabled, siteConfig } = loadWithEnv({
      NEXT_PUBLIC_FEATURES: "posting, unknown",
    });
    expect(siteConfig.features).toEqual(["posting"]);
    expect(isFeatureEnabled("poster")).toBe(false);
  });

  it("FEATURESが不明な値だけなら両方有効にフォールバック", () => {
    const { siteConfig } = loadWithEnv({ NEXT_PUBLIC_FEATURES: "foo" });
    expect(siteConfig.features).toEqual(["poster", "posting"]);
  });

  it("TARGET_DISTRICTS指定時は指定外の区割りを対象外にする", () => {
    const { isTargetDistrict, siteConfig } = loadWithEnv({
      NEXT_PUBLIC_TARGET_DISTRICTS: " ○○市第1区 , ○○市第2区 ,",
    });
    expect(siteConfig.targetDistricts).toEqual(["○○市第1区", "○○市第2区"]);
    expect(isTargetDistrict("○○市第1区")).toBe(true);
    expect(isTargetDistrict("△△市")).toBe(false);
  });
});
