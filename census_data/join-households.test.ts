import type { HouseholdRow } from "./households-csv";
import {
  type BoundaryFeature,
  calculateDensity,
  joinHouseholds,
} from "./join-households";

const geometry = { type: "Polygon", coordinates: [] };

function boundary(code: string, name: string, area: number): BoundaryFeature {
  return {
    type: "Feature",
    geometry,
    properties: {
      KEY_CODE: code,
      CITY_NAME: "福岡市西区",
      S_NAME: name,
      AREA: area,
    },
  };
}

function row(
  key: string,
  level: number,
  name: string,
  households: number | null,
  cityCode = "40135",
): HouseholdRow {
  return { key, cityCode, level, cityName: "福岡市西区", name, households };
}

describe("calculateDensity", () => {
  it("1km²あたりの世帯数を切り捨てで返す", () => {
    expect(calculateDensity(3859, 284127)).toBe(13581);
  });

  it("世帯数がない・面積が0なら null", () => {
    expect(calculateDensity(null, 1000)).toBeNull();
    expect(calculateDensity(10, 0)).toBeNull();
  });
});

describe("joinHouseholds", () => {
  const rows = [
    row("40135001001", 4, "姪浜一丁目", 500),
    row("40135001002", 4, "姪浜二丁目", null),
    row("401350490", 3, "田尻", 1335),
    row("40135049001", 4, "田尻一丁目", 953),
    row("401350100", 2, "大字飯氏", 80),
    // 対象外の市区町村は無視する
    row("40131001001", 4, "箱崎一丁目", 3859, "40131"),
  ];

  const result = joinHouseholds(
    [
      boundary("40135001001", "姪浜一丁目", 500_000),
      boundary("40135001002", "姪浜二丁目", 100_000),
      boundary("401350502", "大字田尻", 2_000_000),
      boundary("401350100", "大字飯氏", 4_000_000),
    ],
    rows,
    ["40135"],
  );

  it("KEY_CODE で世帯数を結びつけ、密度を計算する", () => {
    expect(result.features[0].properties).toEqual({
      code: "40135001001",
      name: "福岡市西区姪浜一丁目",
      households: 500,
      areaM2: 500000,
      density: 1000,
    });
    expect(result.features[3].properties.density).toBe(20);
  });

  it("秘匿の町丁は世帯数・密度とも null で残す", () => {
    expect(result.features[1].properties.households).toBeNull();
    expect(result.features[1].properties.density).toBeNull();
  });

  it("対応する集計がない境界を報告し、データなしとして残す", () => {
    expect(result.unmatchedBoundaries).toEqual([
      { code: "401350502", name: "福岡市西区大字田尻" },
    ]);
    expect(result.features[2].properties.households).toBeNull();
  });

  it("境界のない末端の町丁だけを報告する（丁目を持つ町の集計行は除く）", () => {
    expect(result.unmatchedRows).toEqual([
      { code: "40135049001", name: "福岡市西区田尻一丁目", households: 953 },
    ]);
  });
});
