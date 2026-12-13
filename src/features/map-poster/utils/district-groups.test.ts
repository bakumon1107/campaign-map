import type { BoardStatus } from "../types/poster-types";
import {
  type DistrictGroupEntry,
  type DistrictSummary,
  groupDistrictSummary,
  UNGROUPED_LABEL,
} from "./district-groups";
import { createEmptyStatusCounts } from "./poster-stats";

function data(done: number, notYet: number) {
  const statuses: Record<BoardStatus, number> = {
    ...createEmptyStatusCounts(),
    done,
    not_yet: notYet,
  };
  return { total: done + notYet, statuses };
}

const groups: DistrictGroupEntry[] = [
  {
    district: "北九州市門司区",
    groupName: "北九州市門司区",
    groupOrder: 0,
    districtOrder: 0,
  },
  {
    district: "久留米市",
    groupName: "久留米市・うきは市",
    groupOrder: 1,
    districtOrder: 1,
  },
  {
    district: "うきは市",
    groupName: "久留米市・うきは市",
    groupOrder: 1,
    districtOrder: 2,
  },
  { district: "宇美町", groupName: "糟屋郡", groupOrder: 2, districtOrder: 3 },
];

describe("groupDistrictSummary", () => {
  test("グループの定義がなければ null", () => {
    expect(groupDistrictSummary({ 宇美町: data(1, 1) }, [])).toBeNull();
  });

  test("グループごとに件数とステータスを合計し、定義順に並べる", () => {
    const summary: DistrictSummary = {
      久留米市: data(2, 8),
      うきは市: data(1, 4),
      北九州市門司区: data(0, 3),
    };
    const result = groupDistrictSummary(summary, groups);
    expect(result?.map((g) => g.name)).toEqual([
      "北九州市門司区",
      "久留米市・うきは市",
    ]);
    const kurume = result?.[1];
    // グループ内は名前順ではなく定義順
    expect(kurume?.districts).toEqual(["久留米市", "うきは市"]);
    expect(kurume?.total).toBe(15);
    expect(kurume?.statuses.done).toBe(3);
    expect(kurume?.statuses.not_yet).toBe(12);
  });

  test("掲示板データのないグループは出さない", () => {
    const result = groupDistrictSummary({ 久留米市: data(1, 1) }, groups);
    expect(result?.map((g) => g.name)).toEqual(["久留米市・うきは市"]);
  });

  test("どのグループにも入っていない区割りは最後に「その他」へ", () => {
    const result = groupDistrictSummary(
      { 東京2区: data(0, 1), 宇美町: data(0, 2) },
      groups,
    );
    expect(result?.map((g) => g.name)).toEqual(["糟屋郡", UNGROUPED_LABEL]);
    expect(result?.[1].districts).toEqual(["東京2区"]);
  });
});
