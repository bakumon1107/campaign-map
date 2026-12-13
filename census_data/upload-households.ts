/**
 * census:build で作った世帯数の GeoJSON を Supabase Storage（census バケット）にアップロードする。
 *
 * 使い方:
 *   pnpm census:upload -- --level town    # 町丁単位（地図を引いて見るとき）
 *   pnpm census:upload -- --level block   # 基本単位区（市区町村ごとのファイルと目次）
 *   pnpm census:upload -- --level local   # 市区町村の住民登録（census:build-local の出力）
 *   [--file <アップロードするファイル／基本単位区・住民登録はフォルダ>]   # 省略時は既定の出力先
 *
 * NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を .env / .env.local から読む。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import {
  HOUSEHOLDS_BLOCKS_DIR,
  HOUSEHOLDS_BLOCKS_INDEX_FILE,
  HOUSEHOLDS_BUCKET,
  HOUSEHOLDS_LOCAL_META_PATH,
  HOUSEHOLDS_LOCAL_OBJECT_PATH,
  HOUSEHOLDS_OBJECT_PATH,
} from "../src/features/map-posting/constants/households";
import type {
  HouseholdBlockIndex,
  HouseholdLocalMeta,
} from "../src/features/map-posting/types/posting-types";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  dotenv.config({ path: ".env" });
  dotenv.config({ path: ".env.local", override: true });
}

const DEFAULT_FILES = {
  town: "census_data/output/households.geojson",
  block: "census_data/output/households-blocks",
  local: "census_data/output",
} as const;

/** 壊れたファイルを上げないよう、最低限の形だけ確認して件数を返す */
function readFeatureCollection(filePath: string): {
  body: Buffer;
  count: number;
} {
  const body = readFileSync(filePath);
  const parsed = JSON.parse(body.toString("utf-8")) as {
    type?: string;
    features?: unknown[];
  };
  if (parsed.type !== "FeatureCollection" || !parsed.features?.length) {
    throw new Error(`${filePath} は世帯数の GeoJSON ではないようです`);
  }
  return { body, count: parsed.features.length };
}

async function upload(
  supabase: SupabaseClient,
  objectPath: string,
  body: Buffer,
): Promise<string> {
  const { error } = await supabase.storage
    .from(HOUSEHOLDS_BUCKET)
    .upload(objectPath, body, {
      // application/json にしておくと、配信時に圧縮されやすい
      contentType: "application/json",
      upsert: true,
      cacheControl: "3600",
    });
  if (error) {
    throw new Error(
      `${objectPath} のアップロードに失敗しました: ${error.message}`,
    );
  }
  return supabase.storage.from(HOUSEHOLDS_BUCKET).getPublicUrl(objectPath).data
    .publicUrl;
}

async function main() {
  const argv = process.argv.slice(2);
  const { values } = parseArgs({
    args: argv[0] === "--" ? argv.slice(1) : argv,
    options: {
      level: { type: "string", default: "town" },
      file: { type: "string" },
    },
  });

  const level = values.level as keyof typeof DEFAULT_FILES;
  if (!(level in DEFAULT_FILES)) {
    console.error("--level は town・block・local のどれかを指定してください");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    console.error(
      "NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を設定してください",
    );
    process.exit(1);
  }
  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const source = values.file ?? DEFAULT_FILES[level];

  if (level === "town") {
    const { body, count } = readFeatureCollection(source);
    const publicUrl = await upload(supabase, HOUSEHOLDS_OBJECT_PATH, body);
    console.log(`アップロードしました（${count}件）: ${publicUrl}`);
    return;
  }

  if (level === "local") {
    // 説明ファイルがあると画面がデータを読みに行くので、データを先に上げて説明を最後に上げる
    const { body, count } = readFeatureCollection(
      join(source, HOUSEHOLDS_LOCAL_OBJECT_PATH),
    );
    const metaBody = readFileSync(join(source, HOUSEHOLDS_LOCAL_META_PATH));
    const meta = JSON.parse(metaBody.toString("utf-8")) as HouseholdLocalMeta;
    if (!meta.label || !meta.attribution) {
      throw new Error(
        `${HOUSEHOLDS_LOCAL_META_PATH} に label と attribution がありません`,
      );
    }
    await upload(supabase, HOUSEHOLDS_LOCAL_OBJECT_PATH, body);
    const publicUrl = await upload(
      supabase,
      HOUSEHOLDS_LOCAL_META_PATH,
      metaBody,
    );
    console.log(
      `アップロードしました（${meta.label}・${meta.asOf ?? "時点不明"}・${count}件）: ${publicUrl}`,
    );
    return;
  }

  // 基本単位区: 目次に載っているファイルを先に上げ、最後に目次を上げる
  // （目次が先に更新されると、まだないファイルを画面が読みに行くため）
  const indexBody = readFileSync(join(source, HOUSEHOLDS_BLOCKS_INDEX_FILE));
  const index = JSON.parse(indexBody.toString("utf-8")) as HouseholdBlockIndex;
  if (!Array.isArray(index.chunks) || index.chunks.length === 0) {
    throw new Error(`${source} の目次に市区町村のファイルがありません`);
  }
  // 先に全部読んで確かめ、途中で止まって一部だけ更新されることを避ける
  const chunkFiles = index.chunks.map((chunk) => ({
    chunk,
    ...readFeatureCollection(join(source, chunk.file)),
  }));
  for (const { chunk, body, count } of chunkFiles) {
    await upload(supabase, `${HOUSEHOLDS_BLOCKS_DIR}/${chunk.file}`, body);
    console.log(`  ${chunk.file}: ${count}件`);
  }
  const publicUrl = await upload(
    supabase,
    `${HOUSEHOLDS_BLOCKS_DIR}/${HOUSEHOLDS_BLOCKS_INDEX_FILE}`,
    indexBody,
  );
  console.log(
    `アップロードしました（${index.chunks.length}ファイル）: ${publicUrl}`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
