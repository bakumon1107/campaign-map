import type { SiteSettingsRow } from "../types";
import {
  isFeatureEnabledIn,
  isTargetDistrictIn,
  mergeSiteSettings,
  parseRegion,
  type SiteSettingsDefaults,
} from "./merge-settings";

const defaults: SiteSettingsDefaults = {
  name: "既定のサイト名",
  description: "既定の説明",
  subtitle: "既定のサブタイトル",
  features: ["poster", "posting"],
  targetDistricts: ["A区"],
};

function row(partial: Partial<SiteSettingsRow>): SiteSettingsRow {
  return {
    id: true,
    site_name: null,
    site_description: null,
    subtitle: null,
    features: null,
    target_districts: null,
    region_name: null,
    region_geojson: null,
    region_bbox: null,
    updated_at: "2026-11-29T00:00:00Z",
    updated_by: null,
    completed_color: null,
    ...partial,
  };
}

const square = {
  type: "MultiPolygon" as const,
  coordinates: [
    [
      [
        [139, 35],
        [140, 35],
        [140, 36],
        [139, 36],
        [139, 35],
      ],
    ],
  ],
};

describe("mergeSiteSettings", () => {
  it("DBに行がなければ初期値を使う", () => {
    const s = mergeSiteSettings(null, defaults);
    expect(s).toEqual({
      name: "既定のサイト名",
      description: "既定の説明",
      subtitle: "既定のサブタイトル",
      features: ["poster", "posting"],
      targetDistricts: ["A区"],
      region: null,
      completedColor: "green",
    });
  });

  it("完了の色はプリセットのキーだけ受け付け、不明なら緑", () => {
    expect(
      mergeSiteSettings(row({ completed_color: "sakura" }), defaults)
        .completedColor,
    ).toBe("sakura");
    expect(
      mergeSiteSettings(row({ completed_color: "unknown" }), defaults)
        .completedColor,
    ).toBe("green");
  });

  it("DBの値を優先し、NULL・空白の項目だけ初期値を使う", () => {
    const s = mergeSiteSettings(
      row({ site_name: "○○後援会マップ", site_description: "  " }),
      defaults,
    );
    expect(s.name).toBe("○○後援会マップ");
    expect(s.description).toBe("既定の説明");
  });

  it("サブタイトルは空文字で「表示しない」を設定できる", () => {
    expect(mergeSiteSettings(row({ subtitle: "" }), defaults).subtitle).toBe(
      "",
    );
  });

  it("機能は不明な値を除き、空なら両方有効にする", () => {
    expect(
      mergeSiteSettings(row({ features: ["posting", "foo"] }), defaults)
        .features,
    ).toEqual(["posting"]);
    expect(mergeSiteSettings(row({ features: [] }), defaults).features).toEqual(
      ["poster", "posting"],
    );
  });

  it("対象区割りは空配列で「全区割り」を設定できる", () => {
    expect(
      mergeSiteSettings(row({ target_districts: [] }), defaults)
        .targetDistricts,
    ).toEqual([]);
  });

  it("地域データを取り出す", () => {
    const s = mergeSiteSettings(
      row({
        region_name: "○○市",
        region_geojson: square,
        region_bbox: [139, 35, 140, 36],
      }),
      defaults,
    );
    expect(s.region).toEqual({
      name: "○○市",
      geojson: square,
      bbox: [139, 35, 140, 36],
    });
  });
});

describe("parseRegion", () => {
  it("形式が壊れていれば null", () => {
    expect(
      parseRegion({
        region_name: "x",
        region_geojson: { type: "Polygon", coordinates: [] },
        region_bbox: [139, 35, 140, 36],
      }),
    ).toBeNull();
    expect(
      parseRegion({
        region_name: "x",
        region_geojson: square,
        region_bbox: [139, 35, "140", 36],
      }),
    ).toBeNull();
  });
});

describe("isTargetDistrictIn / isFeatureEnabledIn", () => {
  it("対象が空なら全区割りが対象", () => {
    expect(isTargetDistrictIn({ targetDistricts: [] }, "B区")).toBe(true);
    expect(isTargetDistrictIn({ targetDistricts: [] }, null)).toBe(false);
  });

  it("対象指定時は指定外を弾く", () => {
    expect(isTargetDistrictIn({ targetDistricts: ["A区"] }, "A区")).toBe(true);
    expect(isTargetDistrictIn({ targetDistricts: ["A区"] }, "B区")).toBe(false);
  });

  it("機能の有効判定", () => {
    expect(isFeatureEnabledIn({ features: ["poster"] }, "posting")).toBe(false);
  });
});
