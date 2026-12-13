import { LOGIN_ID_DOMAIN, toLoginEmail } from "./login-id";

describe("toLoginEmail", () => {
  it("ID を内部用のメールアドレスに置き換える", () => {
    expect(toLoginEmail("taro")).toBe(`taro@${LOGIN_ID_DOMAIN}`);
    expect(toLoginEmail("chuo-01")).toBe(`chuo-01@${LOGIN_ID_DOMAIN}`);
    expect(toLoginEmail("a.b_c")).toBe(`a.b_c@${LOGIN_ID_DOMAIN}`);
  });

  it("前後の空白を除き、大文字は小文字にそろえる", () => {
    expect(toLoginEmail("  Taro ")).toBe(`taro@${LOGIN_ID_DOMAIN}`);
  });

  it("メールアドレスはそのまま使う", () => {
    expect(toLoginEmail("Taro@Example.com")).toBe("taro@example.com");
  });

  it("ID の形でないものは null", () => {
    expect(toLoginEmail("")).toBeNull();
    expect(toLoginEmail("ab")).toBeNull();
    expect(toLoginEmail("-taro")).toBeNull();
    expect(toLoginEmail("山田")).toBeNull();
    expect(toLoginEmail("taro yamada")).toBeNull();
    expect(toLoginEmail("a".repeat(33))).toBeNull();
  });
});
