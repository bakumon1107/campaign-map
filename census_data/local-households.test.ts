import {
  type CensusTownFeature,
  joinLocalHouseholds,
  normalizeTownName,
  parentTownName,
  parseLocalHouseholdCsv,
} from "./local-households";

const CSV = [
  '﻿"全国地方公共団体コード","区コード","町コード","調査年月日","地方公共団体名","区名","町名","世帯数","総人口","男性","女性"',
  '"401307","401331","90010","2026-10-31","福岡県福岡市","中央区","西中洲","302","336","156","180"',
  '"401307","401331","90020","2026-10-31","福岡県福岡市","中央区","春吉１丁目","1107","1307","542","765"',
  '"401307","401331","90030","2026-10-31","福岡県福岡市","中央区","山荘通３丁目","50","90","40","50"',
  '"401307","401331","90040","2026-10-31","福岡県福岡市","中央区","山荘通２丁目","200","300","150","150"',
  '"401307","401323","10010","2026-10-31","福岡県福岡市","博多区","中洲１丁目","120","130","60","70"',
  '"401307","401323","10020","2026-10-31","福岡県福岡市","博多区","どこにもない町","5","6","3","3"',
  '"401307","401323","99999","2026-10-31","福岡県福岡市","博多区","博多区計","125","136","63","73"',
].join("\r\n");

function feature(
  code: string,
  name: string,
  households: number | null,
  areaM2 = 1_000_000,
): CensusTownFeature {
  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [] },
    properties: { code, name, households, areaM2, density: null },
  };
}

describe("normalizeTownName", () => {
  it("全角数字と漢数字の丁目をそろえる", () => {
    expect(normalizeTownName("春吉１丁目")).toBe("春吉1丁目");
    expect(normalizeTownName("春吉一丁目")).toBe("春吉1丁目");
    expect(normalizeTownName("箱崎十二丁目")).toBe("箱崎12丁目");
  });

  it("ヶ・異体字の違いを吸収し、大字は残す", () => {
    expect(normalizeTownName("大字上和白")).toBe("大字上和白");
    expect(normalizeTownName("みどりヶ丘1丁目")).toBe("みどりケ丘1丁目");
    expect(normalizeTownName("桧原1丁目")).toBe(
      normalizeTownName("檜原一丁目"),
    );
  });
});

describe("parentTownName", () => {
  it("丁目を外す", () => {
    expect(parentTownName("山荘通3丁目")).toBe("山荘通");
    expect(parentTownName("西中洲")).toBeNull();
  });
});

describe("parseLocalHouseholdCsv", () => {
  const rows = parseLocalHouseholdCsv(CSV);

  it("区コードの先頭5桁と、都道府県を除いた市区名を使う", () => {
    expect(rows[0]).toEqual({
      cityCode: "40133",
      cityName: "福岡市中央区",
      townName: "西中洲",
      households: 302,
      date: "2026-10-31",
    });
    expect(rows).toHaveLength(6);
  });

  it("必要な列がなければ止める", () => {
    expect(() => parseLocalHouseholdCsv("a,b\n1,2")).toThrow(
      "全国地方公共団体コード",
    );
  });
});

describe("joinLocalHouseholds", () => {
  const census = [
    feature("40133001000", "福岡市中央区西中洲", 280),
    feature("40133002001", "福岡市中央区春吉一丁目", 1000, 500_000),
    feature("40133003000", "福岡市中央区山荘通", 40),
    feature("40133003002", "福岡市中央区山荘通二丁目", 190),
    feature("40133004000", "福岡市中央区南公園", 0),
    feature("40133005001", "福岡市中央区荒津一丁目", 12),
    feature("40132001001", "福岡市博多区中州一丁目", 100),
    feature("40131001001", "福岡市東区箱崎一丁目", 3000),
  ];
  const result = joinLocalHouseholds(census, parseLocalHouseholdCsv(CSV), {
    福岡市博多区中洲1丁目: "中州1丁目",
  });
  const byName = new Map(result.features.map((f) => [f.properties.name, f]));

  it("町名で結びつけ、密度を計算し直す", () => {
    const f = byName.get("福岡市中央区春吉一丁目");
    expect(f?.properties.households).toBe(1107);
    expect(f?.properties.density).toBe(2214);
  });

  it("丁目が国勢調査になければ、丁目を外した町に足す", () => {
    expect(byName.get("福岡市中央区山荘通")?.properties.households).toBe(50);
    expect(byName.get("福岡市中央区山荘通二丁目")?.properties.households).toBe(
      200,
    );
    expect(result.parentMatches.map((m) => m.row.townName)).toEqual([
      "山荘通３丁目",
    ]);
  });

  it("「大字」の有無が違っても結びつけるが、両方あれば同じ名前を優先する", () => {
    const rows = parseLocalHouseholdCsv(
      [
        CSV.split("\r\n")[0],
        '"401307","401374","1","2026-10-31","福岡県福岡市","西区","田尻","10","1","1","0"',
        '"401307","401374","2","2026-10-31","福岡県福岡市","西区","田尻２丁目","20","1","1","0"',
        '"401307","401374","3","2026-10-31","福岡県福岡市","西区","大字上山門","30","1","1","0"',
      ].join("\n"),
    );
    const r = joinLocalHouseholds(
      [
        feature("40137001000", "福岡市西区田尻", 5),
        feature("40137002000", "福岡市西区大字田尻", 5),
        feature("40137003000", "福岡市西区上山門", 5),
      ],
      rows,
    );
    // 田尻・田尻2丁目 → 「田尻」、大字田尻は対応なし、大字上山門 → 「上山門」
    expect(r.features.map((f) => f.properties.households)).toEqual([
      30,
      null,
      30,
    ]);
  });

  it("別名表で読み替える", () => {
    expect(byName.get("福岡市博多区中州一丁目")?.properties.households).toBe(
      120,
    );
  });

  it("対応がない国勢調査の町丁は、国勢調査でも世帯がなければ0、あればデータなし", () => {
    expect(byName.get("福岡市中央区南公園")?.properties.households).toBe(0);
    expect(byName.get("福岡市中央区荒津一丁目")?.properties.households).toBe(
      null,
    );
  });

  it("結びつかなかった住民登録の町を報告する", () => {
    expect(result.unmatchedRows.map((r) => r.townName)).toEqual([
      "どこにもない町",
    ]);
  });

  it("住民登録の表にない市区町村の区画は出さない", () => {
    expect(byName.has("福岡市東区箱崎一丁目")).toBe(false);
  });
});
