import { validateBasicSettings } from "./validate-basic-settings";

function form(entries: [string, string][]): FormData {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

const districts = ["A区", "B区"];

describe("validateBasicSettings", () => {
  it("正しい入力を整形して返す", () => {
    const result = validateBasicSettings(
      form([
        ["siteName", "  ○○後援会マップ "],
        ["siteDescription", "説明"],
        ["subtitle", ""],
        ["features", "posting"],
        ["features", "poster"],
        ["targetDistricts", "A区"],
        ["targetDistricts", "A区"],
        ["completedColor", "sakura"],
      ]),
      districts,
    );
    expect(result).toEqual({
      ok: true,
      value: {
        siteName: "○○後援会マップ",
        siteDescription: "説明",
        subtitle: "",
        features: ["poster", "posting"],
        targetDistricts: ["A区"],
        completedColor: "sakura",
      },
    });
  });

  it("完了の色は未指定なら標準、不明な値はエラー", () => {
    const ok = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "poster"],
      ]),
      districts,
    );
    expect(ok.ok && ok.value.completedColor).toBe("green");

    const ng = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "poster"],
        ["completedColor", "rainbow"],
      ]),
      districts,
    );
    expect(ng).toEqual({ ok: false, error: "完了の色が正しくありません" });
  });

  it("サイト名は必須", () => {
    const r = validateBasicSettings(form([["features", "poster"]]), districts);
    expect(r).toEqual({ ok: false, error: "サイト名を入力してください" });
  });

  it("文字数の上限を超えたらエラー", () => {
    const r = validateBasicSettings(
      form([
        ["siteName", "あ".repeat(101)],
        ["features", "poster"],
      ]),
      districts,
    );
    expect(r.ok).toBe(false);
  });

  it("機能が1つも選ばれていなければエラー（不明な値は数えない）", () => {
    const r = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "unknown"],
      ]),
      districts,
    );
    expect(r).toEqual({ ok: false, error: "使う機能を1つ以上選んでください" });
  });

  it("存在しない区割りは受け付けない", () => {
    const r = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "poster"],
        ["targetDistricts", "Z区"],
      ]),
      districts,
    );
    expect(r.ok).toBe(false);
  });

  it("区割りが未選択なら空配列（全区割りが対象）", () => {
    const r = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "poster"],
      ]),
      districts,
    );
    expect(r.ok && r.value.targetDistricts).toEqual([]);
  });
});
