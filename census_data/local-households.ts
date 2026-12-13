/**
 * 市区町村が公開している住民登録の町丁別世帯数（オープンデータの CSV）を、
 * 国勢調査の町丁の境界（census:build の町丁出力）に町名で結びつける。
 *
 * 想定する CSV（自治体のオープンデータでよくある形。見出しの名前で列を探す）:
 *   全国地方公共団体コード, 区コード, ..., 調査年月日, 地方公共団体名, 区名, 町名, 世帯数, ...
 *   - 区コード・区名は政令市のみ（なければ全国地方公共団体コード・地方公共団体名だけを使う）
 *   - コードは6桁（末尾は検査数字）でもよい。先頭5桁を市区町村コードとして使う
 *
 * 結びつけ方:
 *   1. 市区町村コードと町名（表記をそろえたもの）が同じ国勢調査の町丁
 *   2. 別名表（--aliases）で読み替えた町名
 *   3. 「◯◯n丁目」が見つからなければ、丁目を外した「◯◯」（国勢調査の後に丁目に分かれた町）
 * 複数の町が1つの町丁に結びつくときは世帯数を合算する。
 * 国勢調査の町丁で、住民登録に対応する町がないものは、国勢調査でも世帯がなければ 0、
 * そうでなければ null（データなし）とする（住民登録の表は世帯のない町を載せないことが多いが、
 * 町名の変更で対応が取れていない可能性もあるため）。
 */
import type { HouseholdAreaProperties } from "../src/features/map-posting/utils/household-density";
import { parseCount, splitCsvLine } from "./households-csv";
import { calculateDensity } from "./join-households";

export interface LocalHouseholdRow {
  /** 市区町村コード（5桁。政令市は区のコード） */
  cityCode: string;
  /** 市区町村名（都道府県名を除く。政令市は「福岡市中央区」のように区名まで） */
  cityName: string;
  townName: string;
  households: number | null;
  /** 調査年月日（列があれば。例 "2026-10-31"） */
  date: string | null;
}

export interface CensusTownFeature {
  type: "Feature";
  geometry: unknown;
  properties: HouseholdAreaProperties;
}

export interface LocalJoinResult {
  features: CensusTownFeature[];
  /** 国勢調査の町丁に結びつかなかった住民登録の町 */
  unmatchedRows: LocalHouseholdRow[];
  /** 丁目を外して結びつけた町（確認用） */
  parentMatches: Array<{ row: LocalHouseholdRow; censusName: string }>;
  /** 住民登録に対応する町がなかった国勢調査の町丁 */
  unmatchedCensus: Array<{
    name: string;
    censusHouseholds: number | null;
    households: number | null;
  }>;
}

const PREFECTURE_PATTERN = /^(北海道|東京都|京都府|大阪府|.{2,3}県)/;

const KANJI_DIGITS = "〇一二三四五六七八九";

function kanjiToNumber(text: string): number | null {
  if (/^\d+$/.test(text)) return Number(text);
  if (text.includes("十")) {
    const [tens, ones] = text.split("十");
    const t = tens ? KANJI_DIGITS.indexOf(tens) : 1;
    const o = ones ? KANJI_DIGITS.indexOf(ones) : 0;
    return t < 0 || o < 0 ? null : t * 10 + o;
  }
  const n = KANJI_DIGITS.indexOf(text);
  return n < 0 ? null : n;
}

/** 同じ字の別の書き方（異体字）。どちらで書かれていても同じ町として扱う */
const VARIANT_CHARS: Record<string, string> = {
  桧: "檜",
  ヵ: "ケ",
  ヶ: "ケ",
  ﾉ: "ノ",
};

/**
 * 町名の表記をそろえる。全角英数・空白・丁目の漢数字（一丁目 → 1丁目）・
 * ヶ/ケ・異体字の違いを吸収する。
 * 「大字」は残す（国勢調査では「田尻」と「大字田尻」が別の区画のことがある）。
 * 付け外しは結びつけるときに試す。
 */
export function normalizeTownName(name: string): string {
  let s = name.normalize("NFKC").replace(/\s/g, "");
  s = Array.from(s)
    .map((ch) => VARIANT_CHARS[ch] ?? ch)
    .join("");
  return s.replace(/([0-9]+|[〇一二三四五六七八九十]+)丁目$/, (all, num) => {
    const n = kanjiToNumber(num);
    return n === null ? all : `${n}丁目`;
  });
}

/** 「◯◯n丁目」の丁目を外した町名。丁目がなければ null */
export function parentTownName(normalized: string): string | null {
  const m = normalized.match(/^(.+?)[0-9]+丁目$/);
  return m ? m[1] : null;
}

export function stripPrefecture(name: string): string {
  return name.replace(PREFECTURE_PATTERN, "");
}

/** 住民登録の町丁別世帯数 CSV を読む */
export function parseLocalHouseholdCsv(text: string): LocalHouseholdRow[] {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.length > 0);
  if (lines.length === 0) throw new Error("CSV が空です");
  const header = splitCsvLine(lines[0]);
  const find = (name: string) => header.indexOf(name);
  const need = (name: string) => {
    const idx = find(name);
    if (idx < 0) throw new Error(`列「${name}」が見つかりません`);
    return idx;
  };
  const lgCodeCol = need("全国地方公共団体コード");
  const lgNameCol = need("地方公共団体名");
  const townCol = need("町名");
  const householdsCol = need("世帯数");
  const wardCodeCol = find("区コード");
  const wardNameCol = find("区名");
  const dateCol = find("調査年月日");

  const rows: LocalHouseholdRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const wardCode = wardCodeCol >= 0 ? cells[wardCodeCol] : "";
    const code = (wardCode || cells[lgCodeCol] || "").slice(0, 5);
    const townName = cells[townCol] ?? "";
    // 「中央区計」「総計」などの合計行は町ではないので読まない
    if (!/^\d{5}$/.test(code) || !townName || /計$/.test(townName)) continue;
    const wardName = wardNameCol >= 0 ? (cells[wardNameCol] ?? "") : "";
    rows.push({
      cityCode: code,
      cityName: `${stripPrefecture(cells[lgNameCol] ?? "")}${wardName}`,
      townName,
      households: parseCount(cells[householdsCol]),
      date: dateCol >= 0 ? cells[dateCol] || null : null,
    });
  }
  return rows;
}

/**
 * 別名表: 住民登録の町名（表記をそろえる前でよい）→ 国勢調査での町名。
 * キーは「市区町村名＋町名」（例 "福岡市博多区中洲1丁目"）か町名だけ（例 "中洲1丁目"）。
 */
export type TownAliases = Record<string, string>;

/** 別名表のキーも表記をそろえて引けるようにする */
function normalizeAliases(aliases: TownAliases): Map<string, string> {
  return new Map(
    Object.entries(aliases).map(([from, to]) => [normalizeTownName(from), to]),
  );
}

function resolveAlias(
  aliases: Map<string, string>,
  row: LocalHouseholdRow,
): string | null {
  const town = normalizeTownName(row.townName);
  return (
    aliases.get(`${normalizeTownName(row.cityName)}${town}`) ??
    aliases.get(town) ??
    null
  );
}

export function joinLocalHouseholds(
  censusFeatures: CensusTownFeature[],
  rows: LocalHouseholdRow[],
  aliases: TownAliases = {},
): LocalJoinResult {
  /** "市区町村コード|町名" → 国勢調査の区画の位置 */
  const index = new Map<string, number>();
  const cityPrefixes = new Map<string, string>();
  for (const row of rows) cityPrefixes.set(row.cityCode, row.cityName);

  censusFeatures.forEach((feature, i) => {
    const cityCode = feature.properties.code.slice(0, 5);
    const prefix = cityPrefixes.get(cityCode);
    if (prefix === undefined) return;
    const name = feature.properties.name;
    // 国勢調査の名前は「福岡市中央区大名一丁目」のように市区町村名から始まる
    const town = name.startsWith(prefix) ? name.slice(prefix.length) : name;
    index.set(`${cityCode}|${normalizeTownName(town)}`, i);
  });

  const totals = new Map<number, number | null>();
  const unmatchedRows: LocalHouseholdRow[] = [];
  const parentMatches: LocalJoinResult["parentMatches"] = [];
  const aliasMap = normalizeAliases(aliases);

  /** 同じ名前を探し、なければ「大字」を付け外しして探す */
  const lookup = (cityCode: string, town: string) => {
    const bare = town.replace(/^大字/, "");
    return (
      index.get(`${cityCode}|${town}`) ??
      index.get(`${cityCode}|${bare}`) ??
      index.get(`${cityCode}|大字${bare}`)
    );
  };

  for (const row of rows) {
    const alias = resolveAlias(aliasMap, row);
    const normalized = normalizeTownName(alias ?? row.townName);
    let target = lookup(row.cityCode, normalized);
    if (target === undefined) {
      const parent = parentTownName(normalized);
      if (parent) {
        target = lookup(row.cityCode, parent);
        if (target !== undefined) {
          parentMatches.push({
            row,
            censusName: censusFeatures[target].properties.name,
          });
        }
      }
    }
    if (target === undefined) {
      unmatchedRows.push(row);
      continue;
    }
    const current = totals.get(target);
    if (row.households === null) {
      if (!totals.has(target)) totals.set(target, null);
      continue;
    }
    totals.set(target, (current ?? 0) + row.households);
  }

  const unmatchedCensus: LocalJoinResult["unmatchedCensus"] = [];
  const features: CensusTownFeature[] = [];
  censusFeatures.forEach((feature, i) => {
    const { code, name, areaM2 } = feature.properties;
    // 住民登録の表にない市区町村の区画は出さない
    if (!cityPrefixes.has(code.slice(0, 5))) return;
    let households: number | null;
    if (totals.has(i)) {
      households = totals.get(i) ?? null;
    } else {
      households = feature.properties.households === 0 ? 0 : null;
      unmatchedCensus.push({
        name,
        censusHouseholds: feature.properties.households,
        households,
      });
    }
    features.push({
      type: "Feature",
      geometry: feature.geometry,
      properties: {
        code,
        name,
        households,
        areaM2,
        density: calculateDensity(households, areaM2),
      },
    });
  });

  return { features, unmatchedRows, parentMatches, unmatchedCensus };
}
