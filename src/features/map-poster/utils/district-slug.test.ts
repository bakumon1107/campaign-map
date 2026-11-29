import { decodeDistrictParam, districtToPath } from "./district-slug";

describe("districtToPath", () => {
  it("日本語の区割り名ごとに異なるパスを生成する", () => {
    expect(districtToPath("東京2区")).not.toBe(districtToPath("京都2区"));
  });

  it("エンコードしたパスから元の区割り名に戻せる", () => {
    const path = districtToPath("千葉5区");
    const segment = path.replace("/map/poster/", "");
    expect(decodeDistrictParam(segment)).toBe("千葉5区");
  });
});

describe("decodeDistrictParam", () => {
  it("デコード済みの値はそのまま返す", () => {
    expect(decodeDistrictParam("東京26区")).toBe("東京26区");
  });

  it("不正なエンコード文字列でも例外を投げない", () => {
    expect(decodeDistrictParam("%E0%A4%A")).toBe("%E0%A4%A");
  });
});
