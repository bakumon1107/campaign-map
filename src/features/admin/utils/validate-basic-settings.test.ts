import { validateBasicSettings } from "./validate-basic-settings";

function form(entries: [string, string][]): FormData {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

describe("validateBasicSettings", () => {
  it("正しい入力を整形して返す", () => {
    const result = validateBasicSettings(
      form([
        ["siteName", "  ○○後援会マップ "],
        ["siteDescription", "説明"],
        ["subtitle", ""],
        ["features", "posting"],
        ["features", "poster"],
        ["completedColor", "sakura"],
      ]),
    );
    expect(result).toEqual({
      ok: true,
      value: {
        siteName: "○○後援会マップ",
        siteDescription: "説明",
        subtitle: "",
        features: ["poster", "posting"],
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
    );
    expect(ok.ok && ok.value.completedColor).toBe("green");

    const ng = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "poster"],
        ["completedColor", "rainbow"],
      ]),
    );
    expect(ng).toEqual({ ok: false, error: "完了の色が正しくありません" });
  });

  it("サイト名は必須", () => {
    const r = validateBasicSettings(form([["features", "poster"]]));
    expect(r).toEqual({ ok: false, error: "サイト名を入力してください" });
  });

  it("文字数の上限を超えたらエラー", () => {
    const r = validateBasicSettings(
      form([
        ["siteName", "あ".repeat(101)],
        ["features", "poster"],
      ]),
    );
    expect(r.ok).toBe(false);
  });

  it("機能が1つも選ばれていなければエラー（不明な値は数えない）", () => {
    const r = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "unknown"],
      ]),
    );
    expect(r).toEqual({ ok: false, error: "使う機能を1つ以上選んでください" });
  });

  it("対象の区割りは基本設定では扱わない（送られてきても結果に含めない）", () => {
    const r = validateBasicSettings(
      form([
        ["siteName", "x"],
        ["features", "poster"],
        ["targetDistricts", "Z区"],
      ]),
    );
    expect(r.ok).toBe(true);
    expect(r.ok && "targetDistricts" in r.value).toBe(false);
  });
});
