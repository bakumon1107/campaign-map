/**
 * 国勢調査の世帯数と境界データを結びつけ、ポスティングマップ用の GeoJSON を作る。
 * 町丁単位（地図を引いて見るとき）と基本単位区単位（寄せて見るとき）の2種類を作れる。
 *
 * 使い方（詳細は census_data/README.md）:
 *   pnpm census:build -- --level town \
 *     --csv <男女別人口及び世帯数－町丁・字等 のCSV> \
 *     --shp <小地域（町丁・字等）境界の .shp> \
 *     --cities 40131,40132,...
 *
 *   pnpm census:build -- --level block \
 *     --csv <男女別人口及び世帯数－基本単位区 のCSV> \
 *     --shp <基本単位区境界の .shp>（市区町村ごとに配布されるので複数指定可） \
 *     --cities 40131,40132,...
 *
 *   [--out <出力先>] [--simplify 30%]
 *
 * 町丁は1つの GeoJSON に、基本単位区は出力先フォルダに市区町村ごとの GeoJSON と目次（index.json）を書く。
 */
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { applyCommands } from "mapshaper";
import { HOUSEHOLDS_BLOCKS_INDEX_FILE } from "../src/features/map-posting/constants/households";
import { isPolygonLike } from "../src/features/site-settings/utils/region-geometry";
import {
  type HouseholdRow,
  parseBlockHouseholdCsv,
  parseHouseholdCsv,
} from "./households-csv";
import { type BoundaryFeature, joinHouseholds } from "./join-households";
import { type BlockFeature, splitBlocksByCity } from "./split-blocks";

type Level = "town" | "block";

const LEVELS: Record<
  Level,
  {
    label: string;
    defaultOut: string;
    parse: (text: string) => HouseholdRow[];
    /** 境界データから、世帯数の key と同じ形のコードを作る mapshaper の式 */
    keyExpression: string;
  }
> = {
  town: {
    label: "町丁",
    defaultOut: "census_data/output/households.geojson",
    parse: parseHouseholdCsv,
    keyExpression: "KEY_CODE",
  },
  block: {
    label: "基本単位区",
    // フォルダ。市区町村ごとのファイルと目次を書く
    defaultOut: "census_data/output/households-blocks",
    parse: parseBlockHouseholdCsv,
    keyExpression: "PREF + CITY + K_AREA",
  },
};

/** 境界データ（HCODE）で水面を表す値。地図に塗っても意味がないので除く */
const HCODE_WATER = 8154;
/** 対応しなかった区画を一覧で出す最大件数（基本単位区は数が多いため） */
const MAX_LISTED = 30;

async function main() {
  // `pnpm census:build -- --csv ...` では先頭に "--" がそのまま渡ってくる
  const argv = process.argv.slice(2);
  const { values } = parseArgs({
    args: argv[0] === "--" ? argv.slice(1) : argv,
    options: {
      level: { type: "string", default: "town" },
      csv: { type: "string" },
      shp: { type: "string", multiple: true },
      cities: { type: "string" },
      out: { type: "string" },
      simplify: { type: "string", default: "30%" },
    },
  });

  const level = values.level as Level;
  if (!(level in LEVELS)) {
    console.error("--level は town か block を指定してください");
    process.exit(1);
  }
  const config = LEVELS[level];

  if (!values.csv || !values.shp?.length || !values.cities) {
    console.error(
      "使い方: pnpm census:build -- --level town|block --csv <CSV> --shp <.shp> [--shp <.shp> ...] --cities 40131,40132",
    );
    process.exit(1);
  }

  const cityCodes = values.cities
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  const invalid = cityCodes.filter((c) => !/^\d{5}$/.test(c));
  if (cityCodes.length === 0 || invalid.length > 0) {
    console.error(`市区町村コードは5桁の数字で指定してください: ${invalid}`);
    process.exit(1);
  }

  // e-Stat のCSVは Shift_JIS（CP932）
  const csvText = new TextDecoder("shift_jis").decode(readFileSync(values.csv));
  const rows = config.parse(csvText);

  const outName = "boundaries.json";
  const output = await applyCommands([
    "-i",
    ...values.shp,
    "combine-files",
    "encoding=shift_jis",
    "-merge-layers",
    "force",
    "-filter",
    `${JSON.stringify(cityCodes)}.includes(PREF + CITY) && HCODE != ${HCODE_WATER}`,
    "-each",
    `KEY_CODE = ${config.keyExpression}`,
    // 同じ区画が複数の図形（飛び地・調査区ごとの重複など）に分かれているので1件にまとめる
    "-dissolve",
    "KEY_CODE",
    "copy-fields=CITY_NAME,S_NAME",
    "sum-fields=AREA",
    "-simplify",
    values.simplify ?? "30%",
    "keep-shapes",
    "-o",
    outName,
    "format=geojson",
    "precision=0.00001",
  ]);
  const raw = output[outName];
  const text =
    typeof raw === "string" ? raw : new TextDecoder().decode(raw as Uint8Array);
  const boundaries = (JSON.parse(text) as { features: BoundaryFeature[] })
    .features;

  if (boundaries.length === 0) {
    console.error(
      "指定した市区町村の境界が見つかりません。--cities と --shp を確認してください",
    );
    process.exit(1);
  }

  const result = joinHouseholds(boundaries, rows, cityCodes);

  const outPath = values.out ?? config.defaultOut;
  if (level === "block") {
    const blockFeatures = result.features.filter((f) =>
      isPolygonLike(f.geometry),
    ) as BlockFeature[];
    const { index, files } = splitBlocksByCity(blockFeatures);
    mkdirSync(outPath, { recursive: true });
    // 前回の出力（対象から外した市区町村のファイル）が残らないよう、このスクリプトが書く名前のファイルだけ消す
    for (const name of readdirSync(outPath)) {
      if (
        /^\d{5}\.geojson$/.test(name) ||
        name === HOUSEHOLDS_BLOCKS_INDEX_FILE
      ) {
        rmSync(join(outPath, name));
      }
    }
    for (const [file, collection] of Array.from(files)) {
      writeFileSync(join(outPath, file), JSON.stringify(collection));
    }
    writeFileSync(
      join(outPath, HOUSEHOLDS_BLOCKS_INDEX_FILE),
      JSON.stringify(index),
    );
    for (const chunk of index.chunks) {
      console.log(`  ${chunk.file}: ${chunk.count}件`);
    }
  } else {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(
      outPath,
      JSON.stringify({ type: "FeatureCollection", features: result.features }),
    );
  }

  const sum = (list: Array<{ households: number | null }>) =>
    list.reduce((s, r) => s + (r.households ?? 0), 0);
  const withHouseholds = result.features.filter(
    (f) => f.properties.households !== null,
  );
  const placed = sum(withHouseholds.map((f) => f.properties));
  // 丁目を持つ町の行（level 3）は下の丁目の合計なので、二重に数えないよう末端だけ足す
  const total = sum(
    rows.filter(
      (r) => cityCodes.includes(r.cityCode) && (r.level === 2 || r.level === 4),
    ),
  );

  console.log(`出力: ${outPath}`);
  console.log(
    `${config.label}: ${result.features.length}件（世帯数あり ${withHouseholds.length}件）`,
  );
  if (total > 0) {
    console.log(
      `地図に載った世帯: ${placed.toLocaleString()}世帯 / 集計上 ${total.toLocaleString()}世帯（${((placed / total) * 100).toFixed(1)}%）`,
    );
  }
  console.log(
    `境界はあるが世帯数と対応しない${config.label}: ${result.unmatchedBoundaries.length}件`,
  );
  for (const b of result.unmatchedBoundaries.slice(0, MAX_LISTED)) {
    console.log(`  - ${b.code} ${b.name}`);
  }
  console.log(
    `世帯数はあるが境界がない${config.label}: ${result.unmatchedRows.length}件（${sum(result.unmatchedRows).toLocaleString()}世帯）`,
  );
  for (const r of result.unmatchedRows.slice(0, MAX_LISTED)) {
    console.log(`  - ${r.code} ${r.name}（${r.households ?? "秘匿"}世帯）`);
  }
  if (
    result.unmatchedBoundaries.length > MAX_LISTED ||
    result.unmatchedRows.length > MAX_LISTED
  ) {
    console.log(`  （一覧は先頭${MAX_LISTED}件まで）`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
