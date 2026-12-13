import type { Layer } from "leaflet";
import { HOUSEHOLD_BLOCK_MIN_ZOOM } from "../constants/households";
import type { HouseholdBlockChunk } from "../types/posting-types";
import type { HouseholdCategory } from "../utils/household-density";
import {
  applyHouseholdFilter,
  getHouseholdLevel,
  isFeatureInRegion,
  selectBlockChunks,
} from "./use-household-layer";

describe("applyHouseholdFilter", () => {
  it("非表示の区分を外し、表示に戻した区分を戻す", () => {
    const a = {} as Layer;
    const b = {} as Layer;
    const c = {} as Layer;
    const present = new Set<Layer>([a, b, c]);
    const group = {
      hasLayer: (l: Layer) => present.has(l),
      addLayer: (l: Layer) => {
        present.add(l);
        return group as never;
      },
      removeLayer: (l: Layer | number) => {
        present.delete(l as Layer);
        return group as never;
      },
    };
    const entries = [
      { layer: a, category: 0, group },
      { layer: b, category: "empty" as const, group },
      { layer: c, category: 3, group },
    ];

    applyHouseholdFilter(entries, new Set<HouseholdCategory>([0, "empty"]));
    expect(Array.from(present)).toEqual([c]);

    applyHouseholdFilter(entries, new Set<HouseholdCategory>(["empty"]));
    expect(present.has(a)).toBe(true);
    expect(present.has(b)).toBe(false);
  });
});

describe("selectBlockChunks", () => {
  const chunk = (
    city: string,
    bbox: HouseholdBlockChunk["bbox"],
  ): HouseholdBlockChunk => ({ city, file: `${city}.geojson`, bbox, count: 1 });
  const east = chunk("40131", [130.4, 33.6, 130.5, 33.7]);
  const west = chunk("40135", [130.2, 33.5, 130.3, 33.6]);

  it("対象地域と今見ている範囲の両方にかかる市区町村だけ", () => {
    const view: [number, number, number, number] = [130.1, 33.4, 130.6, 33.8];
    expect(selectBlockChunks([east, west], null, view)).toEqual([east, west]);
    expect(
      selectBlockChunks([east, west], [130.45, 33.65, 130.46, 33.66], view),
    ).toEqual([east]);
    expect(
      selectBlockChunks([east, west], null, [130.25, 33.55, 130.26, 33.56]),
    ).toEqual([west]);
  });
});

describe("isFeatureInRegion", () => {
  const polygon = {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
    ],
  };

  it("対象地域がなければ常に表示し、あれば範囲にかかる区画だけ", () => {
    expect(isFeatureInRegion(polygon, null)).toBe(true);
    expect(isFeatureInRegion(polygon, [0.5, 0.5, 2, 2])).toBe(true);
    expect(isFeatureInRegion(polygon, [2, 2, 3, 3])).toBe(false);
    expect(isFeatureInRegion(null, [0, 0, 1, 1])).toBe(false);
  });
});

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
