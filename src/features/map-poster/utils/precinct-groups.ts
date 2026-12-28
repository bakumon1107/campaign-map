/**
 * 投票区へのジャンプ用に、掲示板を番号の「投票区」部分でまとめる。
 *
 * 掲示板番号が「馬出第一-3」のように「<投票区>-<投票区内の番号>」の形なら、
 * 最後の「-」より前を投票区とみなす。地域ごとの名称は持たず、番号の形だけで判断する。
 */
interface PrecinctBoard {
  number: string | number | null;
  lat: number | null;
  long: number | null;
  row_number?: number | null;
}

export interface PrecinctGroup {
  name: string;
  count: number;
  /** [[南端の緯度, 西端の経度], [北端の緯度, 東端の経度]] */
  bounds: [[number, number], [number, number]];
}

/** 番号から投票区名を取り出す。「-」区切りでなければ null */
export function getPrecinctName(
  number: string | number | null | undefined,
): string | null {
  if (number == null) return null;
  const text = String(number).trim();
  const i = text.lastIndexOf("-");
  if (i <= 0 || i === text.length - 1) return null;
  const name = text.slice(0, i).trim();
  return name.length > 0 ? name : null;
}

/**
 * 掲示板を投票区ごとにまとめ、地図を合わせる範囲を求める。
 *
 * - 並び順は各投票区の最小の row_number（取り込んだ CSV の行順）。row_number がなければ入力順
 * - 座標のない掲示板は数えない
 * - 投票区が2つ未満なら、ジャンプする意味がないので空配列を返す
 */
export function groupBoardsByPrecinct(
  boards: readonly PrecinctBoard[],
): PrecinctGroup[] {
  const groups = new Map<
    string,
    {
      order: number;
      count: number;
      minLat: number;
      minLng: number;
      maxLat: number;
      maxLng: number;
    }
  >();

  boards.forEach((board, index) => {
    const name = getPrecinctName(board.number);
    if (name == null || board.lat == null || board.long == null) return;
    const lat = Number(board.lat);
    const lng = Number(board.long);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const order = board.row_number ?? index;

    const group = groups.get(name);
    if (!group) {
      groups.set(name, {
        order,
        count: 1,
        minLat: lat,
        minLng: lng,
        maxLat: lat,
        maxLng: lng,
      });
      return;
    }
    group.order = Math.min(group.order, order);
    group.count += 1;
    group.minLat = Math.min(group.minLat, lat);
    group.minLng = Math.min(group.minLng, lng);
    group.maxLat = Math.max(group.maxLat, lat);
    group.maxLng = Math.max(group.maxLng, lng);
  });

  if (groups.size < 2) return [];

  return Array.from(groups.entries())
    .sort((a, b) => a[1].order - b[1].order)
    .map(([name, g]) => ({
      name,
      count: g.count,
      bounds: [
        [g.minLat, g.minLng],
        [g.maxLat, g.maxLng],
      ],
    }));
}
