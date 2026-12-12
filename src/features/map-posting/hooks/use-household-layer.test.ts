import { HOUSEHOLD_BLOCK_MIN_ZOOM } from "../constants/households";
import { getHouseholdLevel } from "./use-household-layer";

describe("getHouseholdLevel", () => {
  it("引いているときは町丁、寄せたら基本単位区", () => {
    expect(getHouseholdLevel(HOUSEHOLD_BLOCK_MIN_ZOOM - 1, true)).toBe("town");
    expect(getHouseholdLevel(HOUSEHOLD_BLOCK_MIN_ZOOM, true)).toBe("block");
    expect(getHouseholdLevel(18, true)).toBe("block");
  });

  it("基本単位区のデータがなければどのズームでも町丁", () => {
    expect(getHouseholdLevel(18, false)).toBe("town");
  });
});
