/**
 * 市区町村が公開している住民登録の町丁別世帯数（CSV）を、国勢調査の町丁の境界に結びつけて、
 * 世帯密度レイヤー用の GeoJSON と説明ファイルを作る。
 *
 * 使い方（詳細は census_data/README.md）:
 *   pnpm census:build-local -- \
 *     --csv census_data/raw/<住民登録の町丁別CSV> \
 *     --label "福岡市 登録人口" \
 *     --attribution "出典: …" \
 *     [--note "日本人のみ（外国人を含まない）"] \
 *     [--aliases census_data/raw/<別名表>.json] \
 *     [--town census_data/output/households.geojson] \
 *     [--out census_data/output] \
 *     [--allow-unmatched]
 *
 * --town は census:build --level town の出力（境界と面積をここから使う）。
 * 結びつかない町があると止まる。別名表で読み替えるか、確認のうえ --allow-unmatched を付ける。
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  HOUSEHOLDS_LOCAL_META_PATH,
  HOUSEHOLDS_LOCAL_OBJECT_PATH,
} from "../src/features/map-posting/constants/households";
import type { HouseholdLocalMeta } from "../src/features/map-posting/types/posting-types";
import {
  type CensusTownFeature,
  joinLocalHouseholds,
  parseLocalHouseholdCsv,
  type TownAliases,
} from "./local-households";

function main() {
  const argv = process.argv.slice(2);
  const { values } = parseArgs({
    // `pnpm census:build-local -- --csv ...` では先頭に "--" がそのまま渡ってくる
    args: argv[0] === "--" ? argv.slice(1) : argv,
    options: {
      csv: { type: "string" },
      town: {
        type: "string",
        default: "census_data/output/households.geojson",
      },
      aliases: { type: "string" },
      label: { type: "string" },
      attribution: { type: "string" },
      note: { type: "string" },
      out: { type: "string", default: "census_data/output" },
      "allow-unmatched": { type: "boolean", default: false },
    },
  });

  if (!values.csv || !values.label || !values.attribution) {
    console.error(
      '使い方: pnpm census:build-local -- --csv <CSV> --label "<名前>" --attribution "<出典>" [--note "<注意書き>"] [--aliases <別名表.json>]',
    );
    process.exit(1);
  }

  const rows = parseLocalHouseholdCsv(readFileSync(values.csv, "utf-8"));
  if (rows.length === 0) {
    console.error(`${values.csv} に町の行がありません`);
    process.exit(1);
  }
  const census = JSON.parse(readFileSync(values.town, "utf-8")) as {
    features?: CensusTownFeature[];
  };
  if (!census.features?.length) {
    console.error(
      `${values.town} に町丁の区画がありません（先に census:build --level town を実行してください）`,
    );
    process.exit(1);
  }
  const aliases: TownAliases = values.aliases
    ? JSON.parse(readFileSync(values.aliases, "utf-8"))
    : {};

  const result = joinLocalHouseholds(census.features, rows, aliases);

  const total = rows.reduce((s, r) => s + (r.households ?? 0), 0);
  const unmatchedTotal = result.unmatchedRows.reduce(
    (s, r) => s + (r.households ?? 0),
    0,
  );
  const dates = rows.map((r) => r.date).filter((d): d is string => !!d);
  const asOf = dates.length ? dates.sort()[dates.length - 1] : null;

  console.log(
    `住民登録: ${rows.length}町・${total.toLocaleString()}世帯（時点 ${asOf ?? "不明"}）`,
  );
  console.log(
    `地図に載った世帯: ${(total - unmatchedTotal).toLocaleString()}（${total ? (((total - unmatchedTotal) / total) * 100).toFixed(2) : "0"}%）／区画 ${result.features.length}件`,
  );
  if (result.parentMatches.length > 0) {
    console.log(
      `丁目を外して結びつけた町（国勢調査の後に丁目に分かれたもの）: ${result.parentMatches.length}件`,
    );
    for (const { row, censusName } of result.parentMatches) {
      console.log(`  - ${row.cityName}${row.townName} → ${censusName}`);
    }
  }
  if (result.unmatchedCensus.length > 0) {
    console.log(
      `住民登録に対応する町がなかった国勢調査の町丁: ${result.unmatchedCensus.length}件`,
    );
    for (const c of result.unmatchedCensus) {
      console.log(
        `  - ${c.name}（国勢調査 ${c.censusHouseholds ?? "秘匿"}世帯 → ${c.households === 0 ? "世帯なし" : "データなし"}）`,
      );
    }
  }
  if (result.unmatchedRows.length > 0) {
    console.log(
      `国勢調査の町丁に結びつかなかった町: ${result.unmatchedRows.length}件`,
    );
    for (const r of result.unmatchedRows) {
      console.log(
        `  - ${r.cityName}${r.townName}（${r.households ?? "?"}世帯）`,
      );
    }
    if (!values["allow-unmatched"]) {
      console.error(
        "結びつかない町があります。--aliases の別名表で読み替えるか、確認のうえ --allow-unmatched を付けてください",
      );
      process.exit(1);
    }
  }

  const meta: HouseholdLocalMeta = {
    label: values.label,
    asOf,
    attribution: values.attribution,
    ...(values.note ? { note: values.note } : {}),
  };
  mkdirSync(values.out, { recursive: true });
  const geojsonPath = join(values.out, HOUSEHOLDS_LOCAL_OBJECT_PATH);
  const metaPath = join(values.out, HOUSEHOLDS_LOCAL_META_PATH);
  writeFileSync(
    geojsonPath,
    JSON.stringify({ type: "FeatureCollection", features: result.features }),
  );
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
  console.log(`出力しました: ${geojsonPath} / ${metaPath}`);
}

main();
