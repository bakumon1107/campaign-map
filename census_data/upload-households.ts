/**
 * census:build で作った世帯数の GeoJSON を Supabase Storage（census バケット）にアップロードする。
 *
 * 使い方:
 *   pnpm census:upload -- --level town    # 町丁単位（地図を引いて見るとき）
 *   pnpm census:upload -- --level block   # 基本単位区単位（寄せて見るとき）
 *   [--file <アップロードするファイル>]   # 省略時は census:build の既定の出力先
 *
 * NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を .env / .env.local から読む。
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import {
  HOUSEHOLDS_BLOCKS_OBJECT_PATH,
  HOUSEHOLDS_BUCKET,
  HOUSEHOLDS_OBJECT_PATH,
} from "../src/features/map-posting/constants/households";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  dotenv.config({ path: ".env" });
  dotenv.config({ path: ".env.local", override: true });
}

const LEVELS = {
  town: {
    defaultFile: "census_data/output/households.geojson",
    objectPath: HOUSEHOLDS_OBJECT_PATH,
  },
  block: {
    defaultFile: "census_data/output/households-blocks.geojson",
    objectPath: HOUSEHOLDS_BLOCKS_OBJECT_PATH,
  },
} as const;

async function main() {
  const argv = process.argv.slice(2);
  const { values } = parseArgs({
    args: argv[0] === "--" ? argv.slice(1) : argv,
    options: {
      level: { type: "string", default: "town" },
      file: { type: "string" },
    },
  });

  const level = values.level as keyof typeof LEVELS;
  if (!(level in LEVELS)) {
    console.error("--level は town か block を指定してください");
    process.exit(1);
  }
  const { defaultFile, objectPath } = LEVELS[level];

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    console.error(
      "NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を設定してください",
    );
    process.exit(1);
  }

  const filePath = values.file ?? defaultFile;
  const body = readFileSync(filePath);
  // 壊れたファイルを上げないよう、最低限の形だけ確認する
  const parsed = JSON.parse(body.toString("utf-8")) as {
    type?: string;
    features?: unknown[];
  };
  if (parsed.type !== "FeatureCollection" || !parsed.features?.length) {
    console.error(`${filePath} は世帯数の GeoJSON ではないようです`);
    process.exit(1);
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const { error } = await supabase.storage
    .from(HOUSEHOLDS_BUCKET)
    .upload(objectPath, body, {
      // application/json にしておくと、配信時に圧縮されやすい
      contentType: "application/json",
      upsert: true,
      cacheControl: "3600",
    });
  if (error) {
    console.error(`アップロードに失敗しました: ${error.message}`);
    process.exit(1);
  }

  const { data } = supabase.storage
    .from(HOUSEHOLDS_BUCKET)
    .getPublicUrl(objectPath);
  console.log(
    `アップロードしました（${parsed.features.length}件）: ${data.publicUrl}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
