/**
 * 国勢調査 小地域集計「男女別人口及び世帯数」CSV（e-Stat 配布形式）の読み込み。
 * 町丁・字等の表（parseHouseholdCsv）と基本単位区の表（parseBlockHouseholdCsv）に対応する。
 *
 * 想定する列（見出し行の名前で位置を探すので、列の増減には追従する）:
 *   市区町村コード, 町丁字コード or 基本単位区番号, ..., 市区町村名, 大字・町名, 字・丁目名, ..., 世帯数
 * 「世帯数」は見出し行の1行上（大見出し行）に書かれているため、そこから列を特定する。
 *
 * 世帯数の "-"（該当数値なし）は 0、"X"（秘匿）などは null として扱う。
 */

export interface HouseholdRow {
  /** 境界データの KEY_CODE と同じ形（市区町村コード5桁＋町丁字コード4桁または6桁） */
  key: string;
  cityCode: string;
  /** 1:市区町村 2:町（下位なし） 3:町（丁目あり） 4:丁目 */
  level: number;
  cityName: string;
  name: string;
  households: number | null;
}

/** ダブルクオート対応の1行分CSV分割（e-Stat のCSVは改行を含むセルがない） */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

/**
 * 町丁字コードを検証する。丁目のない町は4桁（例 "0010"）、丁目は6桁（例 "001001"）で、
 * 境界データの KEY_CODE も同じ桁数のまま市区町村コードに続く（例 "401310010"）。
 * 市区町村の合計行（"-"）などは null。
 */
export function normalizeAreaCode(code: string): string | null {
  return /^(\d{4}|\d{6})$/.test(code) ? code : null;
}

/**
 * 世帯数のセルを読む。e-Stat の表記では "-" は「該当数値なし」（0）、
 * "X" は秘匿、"…" は不詳など。0 は世帯のない区画として塗り分けるので、秘匿（null）と区別する。
 */
export function parseCount(value: string | undefined): number | null {
  if (value === undefined) return null;
  const normalized = value.replace(/,/g, "").trim();
  if (normalized === "-") return 0;
  if (!/^\d+$/.test(normalized)) return null;
  return Number(normalized);
}

/** 見出し行（「市区町村コード」を含む行）と、その1行上の大見出し行から列の位置を引けるようにする */
function readTable(text: string) {
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  const headerIndex = lines.findIndex((l) => l.includes("市区町村コード"));
  if (headerIndex < 1) {
    throw new Error("見出し行（市区町村コード）が見つかりません");
  }
  const header = splitCsvLine(lines[headerIndex]);
  const superHeader = splitCsvLine(lines[headerIndex - 1]);
  const col = (name: string) => {
    const idx = header.indexOf(name);
    if (idx < 0) throw new Error(`列「${name}」が見つかりません`);
    return idx;
  };
  const householdsCol = superHeader.indexOf("世帯数");
  if (householdsCol < 0) throw new Error("列「世帯数」が見つかりません");
  return {
    col,
    householdsCol,
    rows: lines.slice(headerIndex + 1).map(splitCsvLine),
  };
}

function joinName(town: string | undefined, chome: string | undefined) {
  const t = town && town !== "-" ? town : "";
  return chome && chome !== "-" ? `${t}${chome}` : t;
}

/** 「男女別人口及び世帯数－町丁・字等」（町丁単位） */
export function parseHouseholdCsv(text: string): HouseholdRow[] {
  const { col, householdsCol, rows: cellRows } = readTable(text);
  const cityCodeCol = col("市区町村コード");
  const areaCodeCol = col("町丁字コード");
  const levelCol = col("地域階層レベル");
  const cityNameCol = col("市区町村名");
  const townCol = col("大字・町名");
  const chomeCol = col("字・丁目名");

  const rows: HouseholdRow[] = [];
  for (const cells of cellRows) {
    const cityCode = cells[cityCodeCol];
    const areaCode = normalizeAreaCode(cells[areaCodeCol] ?? "");
    if (!cityCode || !/^\d{5}$/.test(cityCode) || !areaCode) continue;

    rows.push({
      key: `${cityCode}${areaCode}`,
      cityCode,
      level: Number(cells[levelCol]),
      cityName: cells[cityNameCol] ?? "",
      name: joinName(cells[townCol], cells[chomeCol]),
      households: parseCount(cells[householdsCol]),
    });
  }
  return rows;
}

/**
 * 「男女別人口及び世帯数－基本単位区」（街区に近い単位）。
 * 1つの基本単位区が複数の調査区にまたがると行が分かれるので、基本単位区番号ごとに合算する。
 * key は「市区町村コード5桁＋基本単位区番号9桁」で、境界データでは PREF + CITY + K_AREA に当たる。
 * 行がすべて秘匿・該当なしなら世帯数は null。
 */
export function parseBlockHouseholdCsv(text: string): HouseholdRow[] {
  const { col, householdsCol, rows: cellRows } = readTable(text);
  const cityCodeCol = col("市区町村コード");
  const blockCol = col("基本単位区番号");
  const cityNameCol = col("市区町村名");
  const townCol = col("大字・町名");
  const chomeCol = col("字・丁目名");

  const byKey = new Map<string, HouseholdRow>();
  for (const cells of cellRows) {
    const cityCode = cells[cityCodeCol];
    const block = cells[blockCol] ?? "";
    if (!cityCode || !/^\d{5}$/.test(cityCode) || !/^\d{9}$/.test(block)) {
      continue;
    }
    const key = `${cityCode}${block}`;
    const households = parseCount(cells[householdsCol]);
    const existing = byKey.get(key);
    if (existing) {
      if (households !== null) {
        existing.households = (existing.households ?? 0) + households;
      }
      continue;
    }
    byKey.set(key, {
      key,
      cityCode,
      // 基本単位区はそれ以上分かれない末端なので、対応しないときに報告されるよう 4 扱いにする
      level: 4,
      cityName: cells[cityNameCol] ?? "",
      name: joinName(cells[townCol], cells[chomeCol]),
      households,
    });
  }
  return Array.from(byKey.values());
}
