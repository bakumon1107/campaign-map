#!/usr/bin/env tsx
/**
 * district 列のない旧形式の掲示場CSV（1都道府県分のフォルダ）に区割りを付け、
 * poster:load-csv で取り込める形式（district 列あり）で書き出す。
 *
 * 使い方:
 *   pnpm run poster:assign-districts <入力フォルダ> <出力フォルダ> [--corrections <修正フォルダ>]
 *   例: pnpm run poster:assign-districts poster_data/data/sangin-2025/福岡県 poster_data/data/touitsu-2027/福岡県 \
 *         --corrections poster_data/corrections/福岡県
 *
 * - 区割りは「市区町村。ただし政令指定都市は区」（assign-districts-lib.ts）
 * - "<市区町村>_normalized*append*.csv" は追記ファイルとして本体に適用する（備考「削除」の行は削除）
 * - 修正フォルダの "<市区町村>.csv" は個別の修正指示（列: number,new_number,address,name,lat,long,reason）。
 *   number（修正前の番号）で掲示場を特定し、空でない列だけ置き換える
 * - --sources <差し替えフォルダ> の "<市区町村>_normalized.csv" は、その市区町村の元データ（本体・追記とも）の
 *   代わりに使う（選管の最新の一覧から作り直した市区町村など。作り方はフォルダの README.md）
 * - 区を判定できない行は書き出さず、レポートに残す
 * - 座標のない行も書き出す（地図・集計には出ない）。件数はレポートに残す
 * - 出力フォルダに conversion-report.md を書く
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import {
  applyCorrections,
  applyOverrides,
  assignDistricts,
  type BoardOverride,
  type DistrictedBoard,
  hasCoordinates,
  parseSourceFileName,
  type RawBoard,
  type RejectedBoard,
} from "./assign-districts-lib";

const OUTPUT_COLUMNS = [
  "prefecture",
  "city",
  "district",
  "number",
  "address",
  "name",
  "lat",
  "long",
  "note",
] as const;

function readBoards(file: string): RawBoard[] {
  const records = parse(readFileSync(file, "utf8"), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as Record<string, string | undefined>[];
  return records.map((r) => ({
    prefecture: r.prefecture ?? "",
    city: r.city ?? "",
    number: r.number ?? "",
    address: r.address ?? "",
    name: r.name ?? "",
    lat: r.lat ?? "",
    long: r.long ?? "",
    note: r.note ?? "",
  }));
}

function readOverrides(file: string): BoardOverride[] {
  const records = parse(readFileSync(file, "utf8"), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  }) as Record<string, string | undefined>[];
  return records.map((r) => ({
    number: r.number ?? "",
    new_number: r.new_number ?? "",
    address: r.address ?? "",
    name: r.name ?? "",
    lat: r.lat ?? "",
    long: r.long ?? "",
    reason: r.reason ?? "",
  }));
}

function mdTable(rows: RawBoard[], extra?: (b: RawBoard) => string): string {
  if (rows.length === 0) return "なし\n";
  const head = extra
    ? "| 市区町村 | 番号 | 住所 | 名称 | 理由 |\n|---|---|---|---|---|\n"
    : "| 市区町村 | 番号 | 住所 | 名称 |\n|---|---|---|---|\n";
  return (
    head +
    rows
      .map(
        (b) =>
          `| ${b.city} | ${b.number} | ${b.address} | ${b.name} |${extra ? ` ${extra(b)} |` : ""}`,
      )
      .join("\n") +
    "\n"
  );
}

function main() {
  const args = process.argv.slice(2);
  const optionValue = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const correctionsDir = optionValue("--corrections");
  const sourcesDir = optionValue("--sources");
  const [inputDir, outputDir] = args.filter(
    (a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"),
  );
  if (!inputDir || !outputDir) {
    console.error(
      "Usage: pnpm run poster:assign-districts <入力フォルダ> <出力フォルダ> [--corrections <修正フォルダ>] [--sources <差し替えフォルダ>]",
    );
    process.exit(1);
  }

  const byCity = new Map<string, { base: string[]; append: string[] }>();
  for (const file of readdirSync(inputDir).sort()) {
    const parsed = parseSourceFileName(file);
    if (!parsed) continue;
    const entry = byCity.get(parsed.city) ?? { base: [], append: [] };
    entry[parsed.kind].push(path.join(inputDir, file));
    byCity.set(parsed.city, entry);
  }

  // 差し替えフォルダの "<市区町村>_normalized.csv" は、元データ（本体・追記とも）の代わりに使う
  const replacedCities: string[] = [];
  if (sourcesDir) {
    for (const file of readdirSync(sourcesDir).sort()) {
      const parsed = parseSourceFileName(file);
      if (!parsed || parsed.kind !== "base") continue;
      byCity.set(parsed.city, {
        base: [path.join(sourcesDir, file)],
        append: [],
      });
      replacedCities.push(parsed.city);
    }
  }

  mkdirSync(outputDir, { recursive: true });

  const districtCounts = new Map<string, { total: number; noCoords: number }>();
  const allRejected: RejectedBoard[] = [];
  const allDeleted: RawBoard[] = [];
  const allUnmatched: RawBoard[] = [];
  const addedCounts: string[] = [];
  const overrideLines: string[] = [];
  const unmatchedOverrides: string[] = [];
  let duplicateCount = 0;
  let written = 0;

  for (const [city, files] of Array.from(byCity.entries()).sort(([a], [b]) =>
    a.localeCompare(b, "ja"),
  )) {
    if (files.base.length !== 1) {
      throw new Error(
        `${city}: 本体のファイルが ${files.base.length} 個あります（1個にしてください）`,
      );
    }
    const correction = applyCorrections(
      readBoards(files.base[0]),
      files.append.map(readBoards),
    );
    const districted = assignDistricts(correction.boards);
    const rejected = districted.rejected;
    let assigned = districted.assigned;

    const overrideFile = correctionsDir
      ? path.join(correctionsDir, `${city}.csv`)
      : undefined;
    if (overrideFile && existsSync(overrideFile)) {
      const result = applyOverrides(assigned, readOverrides(overrideFile));
      assigned = result.boards;
      for (const { board, override } of result.applied) {
        overrideLines.push(
          `| ${city} | ${override.number} | ${board.number} | ${override.reason} |`,
        );
      }
      for (const { override, matches } of result.unmatched) {
        unmatchedOverrides.push(
          `| ${city} | ${override.number} | ${matches === 0 ? "該当なし" : `${matches}件が該当`} |`,
        );
      }
    }

    allRejected.push(...rejected);
    allDeleted.push(...correction.deleted);
    allUnmatched.push(...correction.unmatchedDeletions);
    duplicateCount += correction.duplicates.length;
    if (correction.added.length > 0) {
      addedCounts.push(`${city}: ${correction.added.length}件`);
    }

    for (const b of assigned) {
      const c = districtCounts.get(b.district) ?? { total: 0, noCoords: 0 };
      c.total += 1;
      if (!hasCoordinates(b)) c.noCoords += 1;
      districtCounts.set(b.district, c);
    }

    const rows = assigned.map((b: DistrictedBoard) => ({
      ...b,
      // 「削除」などの備考は取り込みに使わないので空にする
      note: "",
    }));
    writeFileSync(
      path.join(outputDir, `${city}_normalized.csv`),
      stringify(rows, { header: true, columns: [...OUTPUT_COLUMNS] }),
    );
    written += rows.length;
  }

  const districtLines = Array.from(districtCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b, "ja"))
    .map(
      ([d, c]) => `| ${d} | ${c.total} | ${c.noCoords > 0 ? c.noCoords : ""} |`,
    )
    .join("\n");
  const noCoordsTotal = Array.from(districtCounts.values()).reduce(
    (s, c) => s + c.noCoords,
    0,
  );

  const report = `# 区割り付けの変換レポート

- 入力: \`${inputDir}\`
- 出力: \`${outputDir}\`
- 生成: \`pnpm run poster:assign-districts\`（poster_data/assign-districts.ts）

## 概要

| 項目 | 件数 |
|---|---:|
| 書き出した掲示場 | ${written} |
| うち座標なし（地図・集計に出ない） | ${noCoordsTotal} |
| 区割りの数 | ${districtCounts.size} |
| 追記ファイルの「削除」で除いた行 | ${allDeleted.length} |
| 「削除」指定が本体に見つからなかった行 | ${allUnmatched.length} |
| 完全一致の重複で除いた行 | ${duplicateCount} |
| 区を判定できず除いた行 | ${allRejected.length} |
| 修正指示を当てた掲示場 | ${overrideLines.length} |
| 当てられなかった修正指示 | ${unmatchedOverrides.length} |

追記ファイルから加えた行: ${addedCounts.length > 0 ? addedCounts.join("、") : "なし"}

修正指示: ${correctionsDir ? `\`${correctionsDir}\`` : "なし"}

元データを差し替えた市区町村: ${replacedCities.length > 0 ? `${replacedCities.join("、")}（\`${sourcesDir}\`）` : "なし"}

## 修正指示を当てた掲示場

${overrideLines.length > 0 ? `| 市区町村 | 元の番号 | 番号 | 理由 |\n|---|---|---|---|\n${overrideLines.join("\n")}\n` : "なし\n"}
## 当てられなかった修正指示

${unmatchedOverrides.length > 0 ? `| 市区町村 | 番号 | 状況 |\n|---|---|---|\n${unmatchedOverrides.join("\n")}\n` : "なし\n"}

## 区割りごとの件数

| 区割り | 掲示場 | うち座標なし |
|---|---:|---:|
${districtLines}

## 区を判定できず除いた行

理由: \`mixed_ward_prefix\` は住所に区名が2つ続くもの（元データの取り違え）、\`ward_not_found\` は住所から区が分からないもの。

${mdTable(
  allRejected.map((r) => r.board),
  (b) => allRejected.find((r) => r.board === b)?.reason ?? "",
)}
## 「削除」指定が本体に見つからなかった行

${mdTable(allUnmatched)}`;

  writeFileSync(path.join(outputDir, "conversion-report.md"), report);

  console.log(
    `✓ ${written}件を ${districtCounts.size} 区割りで書き出しました（座標なし ${noCoordsTotal}件、除外 ${allRejected.length}件、削除 ${allDeleted.length}件、修正 ${overrideLines.length}件）`,
  );
  if (unmatchedOverrides.length > 0) {
    console.warn(
      `⚠ 当てられなかった修正指示が ${unmatchedOverrides.length} 件あります（レポート参照）`,
    );
  }
  console.log(`  レポート: ${path.join(outputDir, "conversion-report.md")}`);
}

main();
