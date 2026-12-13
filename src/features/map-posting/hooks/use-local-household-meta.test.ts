import { formatHouseholdAsOf } from "../utils/household-density";
import { parseLocalHouseholdMeta } from "./use-local-household-meta";

describe("parseLocalHouseholdMeta", () => {
  it("名前と出典があれば使う", () => {
    expect(
      parseLocalHouseholdMeta({
        label: "福岡市 登録人口",
        asOf: "2026-10-31",
        attribution: "出典: 福岡市",
        note: "日本人のみ",
      }),
    ).toEqual({
      label: "福岡市 登録人口",
      asOf: "2026-10-31",
      attribution: "出典: 福岡市",
      note: "日本人のみ",
    });
  });

  it("名前か出典がなければ使わない", () => {
    expect(parseLocalHouseholdMeta({ label: "x" })).toBeNull();
    expect(parseLocalHouseholdMeta({ attribution: "x" })).toBeNull();
    expect(parseLocalHouseholdMeta(null)).toBeNull();
    expect(parseLocalHouseholdMeta("<html>")).toBeNull();
  });

  it("時点がなければ null にする", () => {
    expect(
      parseLocalHouseholdMeta({ label: "a", attribution: "b", asOf: 1 })?.asOf,
    ).toBeNull();
  });
});

describe("formatHouseholdAsOf", () => {
  it("年月日を日本語にする", () => {
    expect(formatHouseholdAsOf("2026-10-31")).toBe("2026年10月31日時点");
    expect(formatHouseholdAsOf(null)).toBeNull();
    expect(formatHouseholdAsOf("10月末")).toBeNull();
  });
});
