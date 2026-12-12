import { describe, expect, test } from "@jest/globals";
import { parseDistrictGroupsCsv } from "../../poster_data/district-groups-lib";

describe("parseDistrictGroupsCsv", () => {
  test("グループは最初に出てきた順、区割りは行順に並べる", () => {
    const rows = parseDistrictGroupsCsv(
      "group_name,district\n糟屋郡,宇美町\n久留米市・うきは市,久留米市\n糟屋郡,篠栗町\n",
    );
    expect(rows).toEqual([
      {
        district: "宇美町",
        group_name: "糟屋郡",
        group_order: 0,
        district_order: 0,
      },
      {
        district: "久留米市",
        group_name: "久留米市・うきは市",
        group_order: 1,
        district_order: 1,
      },
      {
        district: "篠栗町",
        group_name: "糟屋郡",
        group_order: 0,
        district_order: 2,
      },
    ]);
  });

  test("同じ区割りが2つのグループに入っていたらエラー", () => {
    expect(() =>
      parseDistrictGroupsCsv("group_name,district\nA,宇美町\nB,宇美町\n"),
    ).toThrow("3行目");
  });

  test("空の値はエラー", () => {
    expect(() => parseDistrictGroupsCsv("group_name,district\nA,\n")).toThrow(
      "必須",
    );
  });
});
