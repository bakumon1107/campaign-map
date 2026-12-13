import { describe, expect, test } from "@jest/globals";
import {
  applyCorrections,
  applyOverrides,
  assignDistricts,
  detectWard,
  hasCoordinates,
  parseSourceFileName,
  type RawBoard,
} from "../../poster_data/assign-districts-lib";

function board(overrides: Partial<RawBoard> = {}): RawBoard {
  return {
    prefecture: "福岡県",
    city: "福岡市",
    number: "1-1",
    address: "中央区天神1丁目",
    name: "天神公園",
    lat: "33.59",
    long: "130.40",
    note: "",
    ...overrides,
  };
}

describe("detectWard", () => {
  test("政令指定都市でなければ区なし", () => {
    expect(detectWard("福岡県", "久留米市", "城南町1")).toEqual({
      ok: true,
      ward: null,
    });
  });

  test("住所の先頭の区を返す", () => {
    expect(detectWard("福岡県", "福岡市", "中央区天神1丁目")).toEqual({
      ok: true,
      ward: "中央区",
    });
  });

  test("市名から始まる住所も扱う", () => {
    expect(detectWard("福岡県", "北九州市", "北九州市小倉北区城内1")).toEqual({
      ok: true,
      ward: "小倉北区",
    });
  });

  test("城南区を南区と取り違えない", () => {
    expect(detectWard("福岡県", "福岡市", "城南区鳥飼4丁目")).toEqual({
      ok: true,
      ward: "城南区",
    });
  });

  test("区名が2つ続く住所は取り違えとして弾く", () => {
    expect(detectWard("福岡県", "福岡市", "城南区早良区重留2丁目")).toEqual({
      ok: false,
      reason: "mixed_ward_prefix",
    });
  });

  test("区が分からない住所は弾く", () => {
    expect(detectWard("福岡県", "福岡市", "天神1丁目")).toEqual({
      ok: false,
      reason: "ward_not_found",
    });
  });
});

describe("assignDistricts", () => {
  test("政令指定都市は市名＋区、それ以外は市区町村名", () => {
    const { assigned, rejected } = assignDistricts([
      board(),
      board({ city: "宇美町", address: "宇美1丁目" }),
      board({ address: "城南区早良区重留" }),
    ]);
    expect(assigned.map((b) => b.district)).toEqual(["福岡市中央区", "宇美町"]);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBe("mixed_ward_prefix");
  });
});

describe("applyCorrections", () => {
  test("削除指定の行を除き、それ以外の追記行を加える", () => {
    const a = board({ number: "1" });
    const b = board({ number: "2" });
    const c = board({ number: "3" });
    const result = applyCorrections(
      [a, b],
      [[{ ...b, lat: "", long: "", note: "削除" }, c]],
    );
    expect(result.boards.map((x) => x.number)).toEqual(["1", "3"]);
    expect(result.deleted.map((x) => x.number)).toEqual(["2"]);
    expect(result.added.map((x) => x.number)).toEqual(["3"]);
    expect(result.unmatchedDeletions).toEqual([]);
  });

  test("削除指定の名称が欠けていても、番号と住所が一致すれば削除する", () => {
    const a = board({ number: "44-3", name: "照葉公園" });
    const result = applyCorrections(
      [a],
      [[{ ...a, name: "nan", note: "削除" }]],
    );
    expect(result.boards).toEqual([]);
    expect(result.unmatchedDeletions).toEqual([]);
  });

  test("見つからない削除指定は報告する", () => {
    const result = applyCorrections(
      [board({ number: "1" })],
      [[board({ number: "9", note: "削除" })]],
    );
    expect(result.boards).toHaveLength(1);
    expect(result.unmatchedDeletions.map((x) => x.number)).toEqual(["9"]);
  });

  test("完全に同じ行は1つにまとめる", () => {
    const result = applyCorrections([board(), board()], []);
    expect(result.boards).toHaveLength(1);
    expect(result.duplicates).toHaveLength(1);
  });
});

describe("applyOverrides", () => {
  const override = {
    number: "",
    new_number: "",
    address: "",
    name: "",
    lat: "",
    long: "",
    reason: "test",
  };

  test("番号で特定し、空でない列だけ置き換える", () => {
    const result = applyOverrides(
      [board({ number: "七隅7", address: "城南区千隈二丁目13番" })],
      [
        {
          ...override,
          number: "七隅7",
          new_number: "七隈7",
          address: "城南区七隈二丁目13番",
          lat: "33.5633",
          long: "130.3585",
        },
      ],
    );
    expect(result.boards[0]).toMatchObject({
      number: "七隈7",
      address: "城南区七隈二丁目13番",
      name: "天神公園",
      lat: "33.5633",
      long: "130.3585",
    });
    expect(result.applied).toHaveLength(1);
  });

  test("緯度・経度は両方そろっているときだけ置き換える", () => {
    const result = applyOverrides(
      [board({ number: "1" })],
      [{ ...override, number: "1", lat: "33.0" }],
    );
    expect(result.boards[0].lat).toBe("33.59");
  });

  test("元の配列は変更しない", () => {
    const original = [board({ number: "1" })];
    applyOverrides(original, [{ ...override, number: "1", name: "変更" }]);
    expect(original[0].name).toBe("天神公園");
  });

  test("該当なし・番号の重複は当てずに報告する", () => {
    const result = applyOverrides(
      [board({ number: "1" }), board({ number: "1" })],
      [
        { ...override, number: "1", name: "x" },
        { ...override, number: "9", name: "y" },
      ],
    );
    expect(result.applied).toEqual([]);
    expect(result.unmatched.map((u) => u.matches)).toEqual([2, 0]);
  });
});

describe("hasCoordinates", () => {
  test("空・None・数値でない座標は座標なし", () => {
    expect(hasCoordinates(board())).toBe(true);
    expect(hasCoordinates(board({ lat: "" }))).toBe(false);
    expect(hasCoordinates(board({ long: "None" }))).toBe(false);
    expect(hasCoordinates(board({ lat: "abc" }))).toBe(false);
  });
});

describe("parseSourceFileName", () => {
  test("本体と追記を見分ける", () => {
    expect(parseSourceFileName("福岡市_normalized.csv")).toEqual({
      city: "福岡市",
      kind: "base",
    });
    expect(parseSourceFileName("福岡市_normalized_20250706append.csv")).toEqual(
      { city: "福岡市", kind: "append" },
    );
    expect(
      parseSourceFileName("加西市_normalized_20250708_append.csv"),
    ).toEqual({ city: "加西市", kind: "append" });
    expect(parseSourceFileName("README.md")).toBeNull();
  });
});
