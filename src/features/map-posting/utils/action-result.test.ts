import {
  toActionResult,
  UserFacingError,
  unwrapActionResult,
} from "./action-result";

describe("toActionResult / unwrapActionResult", () => {
  it("成功したら値を返す", async () => {
    const result = await toActionResult(async () => 42, "失敗しました");
    expect(result).toEqual({ success: true, data: 42 });
    expect(unwrapActionResult(result)).toBe(42);
  });

  it("利用者向けのエラーは理由をそのまま返す", async () => {
    const result = await toActionResult(async () => {
      throw new UserFacingError(
        "このイベントは終了しているため、変更できません",
      );
    }, "失敗しました");
    expect(result).toEqual({
      success: false,
      error: "このイベントは終了しているため、変更できません",
    });
    expect(() => unwrapActionResult(result)).toThrow(
      "このイベントは終了しているため、変更できません",
    );
  });

  it("それ以外のエラーは中身を見せず、決まった文言にする", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await toActionResult(async () => {
      throw new Error("duplicate key value violates unique constraint");
    }, "保存に失敗しました");
    expect(result).toEqual({ success: false, error: "保存に失敗しました" });
    spy.mockRestore();
  });
});
