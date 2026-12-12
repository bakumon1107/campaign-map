import { validatePosterSettings } from "./validate-poster-settings";

function form(entries: [string, string][]): FormData {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

const districts = ["A区", "B区"];

describe("validatePosterSettings", () => {
  it("選んだ区割りを重複なしで返す", () => {
    const r = validatePosterSettings(
      form([
        ["targetDistricts", "A区"],
        ["targetDistricts", " A区 "],
        ["targetDistricts", "B区"],
      ]),
      districts,
    );
    expect(r).toEqual({ ok: true, value: { targetDistricts: ["A区", "B区"] } });
  });

  it("存在しない区割りは受け付けない", () => {
    const r = validatePosterSettings(
      form([["targetDistricts", "Z区"]]),
      districts,
    );
    expect(r).toEqual({
      ok: false,
      error: "存在しない区割りが含まれています: Z区",
    });
  });

  it("区割りが未選択なら空配列（全区割りが対象）", () => {
    const r = validatePosterSettings(form([]), districts);
    expect(r).toEqual({ ok: true, value: { targetDistricts: [] } });
  });
});
