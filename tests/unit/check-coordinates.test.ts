import { describe, expect, test } from "@jest/globals";
import {
  distanceMeters,
  geocodeLevel,
  judgeCoordinate,
  normalizeAddress,
} from "../../poster_data/check-coordinates-lib";

describe("distanceMeters", () => {
  test("緯度0.01度はおよそ1.1km", () => {
    const d = distanceMeters(33.5, 130.4, 33.51, 130.4);
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
  });
});

describe("normalizeAddress", () => {
  test("全角数字を半角にし、末尾の「先」「付近」を除く", () => {
    expect(normalizeAddress("城南区鳥飼四丁目１０番")).toBe(
      "城南区鳥飼四丁目10番",
    );
    expect(normalizeAddress("西区今宿東一丁目2番地先")).toBe(
      "西区今宿東一丁目2番",
    );
    expect(normalizeAddress("西区元浜一丁目8番15号付近")).toBe(
      "西区元浜一丁目8番15号",
    );
  });
});

describe("geocodeLevel", () => {
  const area = "福岡県福岡市城南区";
  test("区までしか一致しなければ area", () => {
    expect(geocodeLevel("福岡県福岡市城南区", area)).toBe("area");
  });
  test("町名・丁目までなら town", () => {
    expect(geocodeLevel("福岡県福岡市城南区七隈二丁目", area)).toBe("town");
  });
  test("番地まで一致すれば block", () => {
    expect(geocodeLevel("福岡県福岡市城南区七隈二丁目13", area)).toBe("block");
  });
});

describe("judgeCoordinate", () => {
  test("番地まで一致した住所との距離で判定する", () => {
    expect(judgeCoordinate(50, "block", 0)).toBe("ok");
    expect(judgeCoordinate(200, "block", 0)).toBe("check");
    expect(judgeCoordinate(800, "block", 0)).toBe("far");
  });
  test("町名までの一致なら許容距離を広げる", () => {
    expect(judgeCoordinate(500, "town", 0)).toBe("ok");
    expect(judgeCoordinate(800, "town", 0)).toBe("check");
    expect(judgeCoordinate(2000, "town", 0)).toBe("far");
  });
  test("住所で判定できないときは、座標の重なりの有無で分ける", () => {
    expect(judgeCoordinate(null, null, 0)).toBe("unverifiable");
    expect(judgeCoordinate(3000, "area", 2)).toBe("duplicate_only");
  });
});
