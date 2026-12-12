import {
  HOUSEHOLD_DENSITY_COLORS,
  HOUSEHOLD_NO_DATA_COLOR,
} from "../constants/households";
import {
  formatHouseholdTooltip,
  getDensityClass,
  getDensityColor,
  getDensityLegend,
  getHouseholdCategory,
  getHouseholdStyle,
  type HouseholdAreaProperties,
} from "./household-density";

describe("getHouseholdCategory", () => {
  const props = (
    households: number | null,
    density: number | null,
  ): HouseholdAreaProperties => ({
    code: "x",
    name: "x",
    households,
    areaM2: 1,
    density,
  });

  it("世帯のある区画は密度の段階", () => {
    expect(getHouseholdCategory(props(10, 500))).toBe(0);
    expect(getHouseholdCategory(props(10, 12000))).toBe(4);
  });

  it("世帯なしは empty、秘匿・対応なしや密度不明は nodata", () => {
    expect(getHouseholdCategory(props(0, 0))).toBe("empty");
    expect(getHouseholdCategory(props(null, null))).toBe("nodata");
    expect(getHouseholdCategory(props(5, null))).toBe("nodata");
    expect(getHouseholdCategory(undefined)).toBe("nodata");
  });
});

const area = (
  households: number | null,
  density: number | null,
): HouseholdAreaProperties => ({
  code: "c",
  name: "n",
  households,
  areaM2: 1000,
  density,
});

describe("getHouseholdStyle", () => {
  it("世帯のある区画は密度の色で塗る", () => {
    const style = getHouseholdStyle(area(100, 12000));
    expect(style.fillColor).toBe(HOUSEHOLD_DENSITY_COLORS[4]);
    expect(style.fillOpacity).toBeGreaterThan(0);
  });

  it("世帯のない区画は塗らない", () => {
    expect(getHouseholdStyle(area(0, 0)).fillOpacity).toBe(0);
  });

  it("秘匿・対応なしは灰色を薄く塗る", () => {
    const style = getHouseholdStyle(area(null, null));
    expect(style.fillColor).toBe(HOUSEHOLD_NO_DATA_COLOR);
    expect(style.fillOpacity).toBeGreaterThan(0);
    expect(style.fillOpacity).toBeLessThan(
      getHouseholdStyle(area(100, 500)).fillOpacity,
    );
  });
});

describe("getDensityClass", () => {
  it("区切りの値はひとつ上の段階に入る", () => {
    expect(getDensityClass(0)).toBe(0);
    expect(getDensityClass(999)).toBe(0);
    expect(getDensityClass(1000)).toBe(1);
    expect(getDensityClass(9999)).toBe(3);
    expect(getDensityClass(10000)).toBe(4);
    expect(getDensityClass(50000)).toBe(4);
  });

  it("データなしは null", () => {
    expect(getDensityClass(null)).toBeNull();
    expect(getDensityClass(Number.NaN)).toBeNull();
  });
});

describe("getDensityColor", () => {
  it("段階の色を返し、データなしは灰色", () => {
    expect(getDensityColor(500)).toBe(HOUSEHOLD_DENSITY_COLORS[0]);
    expect(getDensityColor(12000)).toBe(HOUSEHOLD_DENSITY_COLORS[4]);
    expect(getDensityColor(null)).toBe(HOUSEHOLD_NO_DATA_COLOR);
  });
});

describe("getDensityLegend", () => {
  it("色の数だけ段階があり、両端は未満・以上で表す", () => {
    const legend = getDensityLegend();
    expect(legend.map((l) => l.label)).toEqual([
      "1,000未満",
      "1,000〜3,000",
      "3,000〜6,000",
      "6,000〜10,000",
      "10,000以上",
    ]);
    expect(legend.map((l) => l.color)).toEqual([...HOUSEHOLD_DENSITY_COLORS]);
  });
});

describe("formatHouseholdTooltip", () => {
  it("町丁名・世帯数・密度を表示する", () => {
    expect(
      formatHouseholdTooltip({
        code: "40131001001",
        name: "福岡市東区箱崎一丁目",
        households: 3859,
        areaM2: 284127,
        density: 13581,
      }),
    ).toBe(
      "<strong>福岡市東区箱崎一丁目</strong><br>世帯数: 3,859世帯<br>密度: 13,581世帯/km²",
    );
  });

  it("世帯のない区画は「世帯なし」と表示する", () => {
    expect(formatHouseholdTooltip({ ...area(0, 0), name: "大濠公園" })).toBe(
      "<strong>大濠公園</strong><br>世帯なし",
    );
  });

  it("データなしの町丁はその旨を表示し、名前はエスケープする", () => {
    expect(
      formatHouseholdTooltip({
        code: "x",
        name: "<b>大字田尻</b>",
        households: null,
        areaM2: 1,
        density: null,
      }),
    ).toBe(
      "<strong>&lt;b&gt;大字田尻&lt;/b&gt;</strong><br>世帯数: データなし",
    );
  });
});
