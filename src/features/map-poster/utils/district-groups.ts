import type { BoardStatus } from "../types/poster-types";
import { createEmptyStatusCounts } from "./poster-stats";

/** poster_district_groups の1行 */
export interface DistrictGroupEntry {
  district: string;
  groupName: string;
  groupOrder: number;
  /** グループ内での並び順 */
  districtOrder: number;
}

export type DistrictSummary = Record<
  string,
  { total: number; statuses: Record<BoardStatus, number> }
>;

export interface DistrictGroupView {
  name: string;
  /** グループに属し、掲示板データがある区割り（定義順。「その他」は名前順） */
  districts: string[];
  total: number;
  statuses: Record<BoardStatus, number>;
}

/** どのグループにも入っていない区割りをまとめる見出し */
export const UNGROUPED_LABEL = "その他";

/**
 * 区割り別の集計を、グループ（選挙区など）ごとにまとめる。
 * - グループの並びは groupOrder 順、グループ内の区割りは districtOrder 順
 * - 掲示板データのない区割り・グループは出さない
 * - どのグループにも入っていない区割りは最後に「その他」としてまとめる
 * グループの定義がなければ null（呼び出し側は区割りをそのまま並べる）。
 */
export function groupDistrictSummary(
  summary: DistrictSummary,
  groups: DistrictGroupEntry[],
): DistrictGroupView[] | null {
  if (groups.length === 0) return null;

  const groupOf = new Map(groups.map((g) => [g.district, g]));
  const views = new Map<string, DistrictGroupView & { order: number }>();

  const orderOf = (d: string) =>
    groupOf.get(d)?.districtOrder ?? Number.POSITIVE_INFINITY;
  const sortedDistricts = Object.keys(summary).sort(
    (a, b) => orderOf(a) - orderOf(b) || a.localeCompare(b, "ja"),
  );
  for (const district of sortedDistricts) {
    const entry = groupOf.get(district);
    const name = entry?.groupName ?? UNGROUPED_LABEL;
    const order = entry?.groupOrder ?? Number.POSITIVE_INFINITY;
    const view = views.get(name) ?? {
      name,
      order,
      districts: [],
      total: 0,
      statuses: createEmptyStatusCounts(),
    };
    const data = summary[district];
    view.districts.push(district);
    view.total += data.total;
    for (const [status, count] of Object.entries(data.statuses)) {
      view.statuses[status as BoardStatus] += count;
    }
    views.set(name, view);
  }

  return Array.from(views.values())
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "ja"))
    .map(({ order: _order, ...view }) => view);
}
