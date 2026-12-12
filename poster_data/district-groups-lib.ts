/**
 * 区割りのまとめ方（poster_district_groups）の CSV を読むための純粋関数。
 *
 * CSV の形式（ヘッダー行が必要）:
 *   group_name,district
 *   糟屋郡,宇美町
 *   糟屋郡,篠栗町
 *
 * グループの並び順は CSV で最初に出てきた順、グループ内の区割りは CSV の行順にする。
 */
import { parse } from "csv-parse/sync";

export interface DistrictGroupRow {
  district: string;
  group_name: string;
  group_order: number;
  /** グループ内での並び順（CSV の行順） */
  district_order: number;
}

export function parseDistrictGroupsCsv(text: string): DistrictGroupRow[] {
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  }) as Record<string, string | undefined>[];

  const order = new Map<string, number>();
  const seen = new Set<string>();
  const rows: DistrictGroupRow[] = [];

  records.forEach((r, i) => {
    const line = i + 2; // ヘッダー行の次から
    const group = r.group_name ?? "";
    const district = r.district ?? "";
    if (!group || !district) {
      throw new Error(`${line}行目: group_name と district は必須です`);
    }
    if (group.length > 100) {
      throw new Error(`${line}行目: group_name は100文字以内にしてください`);
    }
    if (seen.has(district)) {
      throw new Error(
        `${line}行目: 区割り「${district}」が複数のグループに入っています`,
      );
    }
    seen.add(district);
    if (!order.has(group)) order.set(group, order.size);
    rows.push({
      district,
      group_name: group,
      group_order: order.get(group) ?? 0,
      district_order: i,
    });
  });

  return rows;
}
