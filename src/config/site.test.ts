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

  it("TARGET_DISTRICTS指定時は指定外の区割りを対象外にする", () => {
    const { isTargetDistrict, siteConfig } = loadWithEnv({
      NEXT_PUBLIC_TARGET_DISTRICTS: " ○○市第1区 , ○○市第2区 ,",
    });
    expect(siteConfig.targetDistricts).toEqual(["○○市第1区", "○○市第2区"]);
    expect(isTargetDistrict("○○市第1区")).toBe(true);
    expect(isTargetDistrict("△△市")).toBe(false);
  });
});
