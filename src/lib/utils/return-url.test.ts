import { getSafeReturnPath } from "./return-url";

describe("getSafeReturnPath", () => {
  it("サイト内のパスはそのまま返す", () => {
    expect(getSafeReturnPath("/map/posting")).toBe("/map/posting");
    expect(getSafeReturnPath("/map/poster/40?x=1#a")).toBe(
      "/map/poster/40?x=1#a",
    );
    expect(getSafeReturnPath("/map/posting/%E7%A6%8F")).toBe(
      "/map/posting/%E7%A6%8F",
    );
  });

  it("未指定や相対パス、絶対URLは / にする", () => {
    expect(getSafeReturnPath(undefined)).toBe("/");
    expect(getSafeReturnPath("")).toBe("/");
    expect(getSafeReturnPath("map")).toBe("/");
    expect(getSafeReturnPath("https://evil.example/")).toBe("/");
  });

  it("外部サイトになるパスは / にする", () => {
    expect(getSafeReturnPath("//evil.example")).toBe("/");
    expect(getSafeReturnPath("/\\evil.example")).toBe("/");
    expect(getSafeReturnPath("/\t/evil.example")).toBe("/");
    expect(getSafeReturnPath("/\n/evil.example")).toBe("/");
    expect(getSafeReturnPath("/\r\n/evil.example")).toBe("/");
  });

  it("正規化すると // で始まるパスは / にする", () => {
    expect(getSafeReturnPath("/.//evil.example")).toBe("/");
    expect(getSafeReturnPath("/a/..//evil.example")).toBe("/");
    expect(getSafeReturnPath("/%2e//evil.example")).toBe("/");
    expect(getSafeReturnPath("/./map/posting")).toBe("/map/posting");
  });
});
