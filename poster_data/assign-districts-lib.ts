/**
 * 掲示場CSV（district 列のない旧形式）に区割り（district）を付けるための純粋関数。
 * CLI は assign-districts.ts。
 *
 * 区割りの単位は「市区町村。ただし政令指定都市は区」とする。
 * 例: 久留米市 → "久留米市"、福岡市の東区の掲示場 → "福岡市東区"
 * 都道府県議会議員選挙・市区町村議会議員選挙の選挙区は、この単位を組み合わせて作れる。
 */
import { designatedCityWards } from "./designated-cities";

export interface RawBoard {
  prefecture: string;
  city: string;
  number: string;
  address: string;
  name: string;
  lat: string;
  long: string;
  note: string;
}

export interface DistrictedBoard extends RawBoard {
  district: string;
}

export type WardResult =
  | { ok: true; ward: string | null }
  | { ok: false; reason: "ward_not_found" | "mixed_ward_prefix" };

function wardsOf(prefecture: string, city: string): string[] {
  return (
    designatedCityWards
      .filter((w) => w.prefecture === prefecture && w.city === city)
      .map((w) => w.ward)
      // 「南区」が「城南区」より先に当たらないよう、長い区名から試す
      .sort((a, b) => b.length - a.length)
  );
}

/**
 * 住所の先頭から政令指定都市の区を判定する。
 * 政令指定都市でなければ ward: null を返す。
 * 「城南区早良区…」のように区名が2つ続く住所は、元データの取り違えとして弾く。
 */
export function detectWard(
  prefecture: string,
  city: string,
  address: string,
): WardResult {
  const wards = wardsOf(prefecture, city);
  if (wards.length === 0) return { ok: true, ward: null };

  const body = address.startsWith(city) ? address.slice(city.length) : address;
  const ward = wards.find((w) => body.startsWith(w));
  if (!ward) return { ok: false, reason: "ward_not_found" };

  const rest = body.slice(ward.length);
  if (wards.some((w) => rest.startsWith(w))) {
    return { ok: false, reason: "mixed_ward_prefix" };
  }
  return { ok: true, ward };
}

export function districtOf(city: string, ward: string | null): string {
  return ward ? `${city}${ward}` : city;
}

/** 追記ファイルの「削除」指定の行か */
export function isDeletionRow(board: RawBoard): boolean {
  return board.note.trim() === "削除";
}

function boardKey(b: RawBoard): string {
  return [b.city, b.number, b.address, b.name].join("\u0000");
}

/** 名称を除いたキー。削除指定の名称が欠けている（"nan" など）ときの照合用 */
function looseKey(b: RawBoard): string {
  return [b.city, b.number, b.address].join("\u0000");
}

export interface CorrectionResult {
  boards: RawBoard[];
  /** 本体から取り除いた行 */
  deleted: RawBoard[];
  /** 削除指定されたが本体に見つからなかった行 */
  unmatchedDeletions: RawBoard[];
  /** 追記ファイルから加えた行 */
  added: RawBoard[];
  /** 完全に同じ内容の重複として取り除いた行 */
  duplicates: RawBoard[];
}

/**
 * 本体の行に追記ファイルの行を順に適用する。
 * - 備考が「削除」の行: 市区町村・番号・住所・名称が一致する行を本体から取り除く
 * - それ以外の行: 追加する
 * 最後に、すべての列が同じ重複行を1つにまとめる。
 */
export function applyCorrections(
  base: RawBoard[],
  appends: RawBoard[][],
): CorrectionResult {
  let boards = [...base];
  const deleted: RawBoard[] = [];
  const unmatchedDeletions: RawBoard[] = [];
  const added: RawBoard[] = [];

  for (const file of appends) {
    const deletionRows = file.filter(isDeletionRow);
    const exact = new Set(deletionRows.map(boardKey));
    const baseKeys = new Set(boards.map(boardKey));
    // 完全一致する行がない削除指定だけ、名称を除いたキーで照合する
    const loose = new Set(
      deletionRows.filter((r) => !baseKeys.has(boardKey(r))).map(looseKey),
    );
    const found = new Set<string>();
    boards = boards.filter((b) => {
      const key = boardKey(b);
      const lkey = looseKey(b);
      if (exact.has(key)) {
        found.add(key);
      } else if (loose.has(lkey)) {
        found.add(lkey);
      } else {
        return true;
      }
      deleted.push(b);
      return false;
    });
    for (const row of file) {
      if (isDeletionRow(row)) {
        if (!found.has(boardKey(row)) && !found.has(looseKey(row))) {
          unmatchedDeletions.push(row);
        }
      } else {
        boards.push(row);
        added.push(row);
      }
    }
  }

  const seen = new Set<string>();
  const duplicates: RawBoard[] = [];
  const unique = boards.filter((b) => {
    const key = [boardKey(b), b.lat, b.long].join("\u0000");
    if (seen.has(key)) {
      duplicates.push(b);
      return false;
    }
    seen.add(key);
    return true;
  });

  return { boards: unique, deleted, unmatchedDeletions, added, duplicates };
}

/**
 * 個別の修正指示（poster_data/corrections/<都道府県>/<市区町村>.csv の1行）。
 * number で掲示場を特定し、空でない列だけ置き換える。
 */
export interface BoardOverride {
  number: string;
  new_number: string;
  address: string;
  name: string;
  lat: string;
  long: string;
  reason: string;
}

export interface OverrideResult<T extends RawBoard> {
  boards: T[];
  applied: { board: T; override: BoardOverride }[];
  /** 該当する掲示場がない、または番号が重複していて特定できない修正 */
  unmatched: { override: BoardOverride; matches: number }[];
}

/**
 * 修正指示を当てる。number は修正前の番号で指定する。
 * 区割りを付けたあと（重複・取り違えの行を除いたあと）に当てること。
 */
export function applyOverrides<T extends RawBoard>(
  boards: T[],
  overrides: BoardOverride[],
): OverrideResult<T> {
  const result = boards.map((b) => ({ ...b }));
  const applied: OverrideResult<T>["applied"] = [];
  const unmatched: OverrideResult<T>["unmatched"] = [];

  const originalNumbers = boards.map((b) => b.number);
  for (const o of overrides) {
    const targets = result.filter((_, i) => originalNumbers[i] === o.number);
    if (targets.length !== 1) {
      unmatched.push({ override: o, matches: targets.length });
      continue;
    }
    const b = targets[0];
    if (o.new_number) b.number = o.new_number;
    if (o.address) b.address = o.address;
    if (o.name) b.name = o.name;
    if (o.lat && o.long) {
      b.lat = o.lat;
      b.long = o.long;
    }
    applied.push({ board: b, override: o });
  }
  return { boards: result, applied, unmatched };
}

export interface RejectedBoard {
  board: RawBoard;
  reason: "ward_not_found" | "mixed_ward_prefix";
}

export function assignDistricts(boards: RawBoard[]): {
  assigned: DistrictedBoard[];
  rejected: RejectedBoard[];
} {
  const assigned: DistrictedBoard[] = [];
  const rejected: RejectedBoard[] = [];
  for (const board of boards) {
    const result = detectWard(board.prefecture, board.city, board.address);
    if (!result.ok) {
      rejected.push({ board, reason: result.reason });
      continue;
    }
    assigned.push({ ...board, district: districtOf(board.city, result.ward) });
  }
  return { assigned, rejected };
}

export function hasCoordinates(board: RawBoard): boolean {
  const valid = (v: string) =>
    v.trim() !== "" && v !== "None" && Number.isFinite(Number(v));
  return valid(board.lat) && valid(board.long);
}

/**
 * ファイル名から市区町村名と、本体か追記かを読み取る。
 * 例: "福岡市_normalized.csv" → 本体、"福岡市_normalized_20250706append.csv" → 追記
 */
export function parseSourceFileName(
  fileName: string,
): { city: string; kind: "base" | "append" } | null {
  const m = fileName.match(/^(.+?)_normalized(.*)\.csv$/);
  if (!m) return null;
  return { city: m[1], kind: m[2].includes("append") ? "append" : "base" };
}
