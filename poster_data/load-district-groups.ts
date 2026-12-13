#!/usr/bin/env tsx
/**
 * 区割りのまとめ方（選挙区など）を CSV から poster_district_groups に入れ替える。
 *
 * 使い方:
 *   pnpm run poster:load-district-groups <CSVファイル>
 *   例: pnpm run poster:load-district-groups poster_data/district-groups/福岡県議会議員選挙.csv
 *   まとめ表示をやめる: pnpm run poster:load-district-groups --clear
 *
 * 既存の行はすべて削除してから入れる（1サイトで使うまとめ方は1つ）。
 * 掲示板データにない区割りが CSV にあっても入れる（警告を出す）。
 */
import { existsSync, readFileSync } from "node:fs";
import dotenv from "dotenv";
import { Client } from "pg";
import { parseDistrictGroupsCsv } from "./district-groups-lib";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  dotenv.config({ path: ".env" });
  dotenv.config({ path: ".env.local", override: true });
}

function databaseUrl(): string {
  // 本番の接続文字列（Supabase の Connect → Session pooler）。地域でホスト名が変わるのでそのまま使う
  if (process.env.SUPABASE_DB_URL) {
    return process.env.SUPABASE_DB_URL;
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL が設定されていません");
  }
  const url = new URL(supabaseUrl);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    return "postgresql://postgres:postgres@localhost:54322/postgres";
  }
  const password = process.env.SUPABASE_DB_PASSWORD;
  if (!password) {
    throw new Error(
      "本番DBに入れるには SUPABASE_DB_PASSWORD を設定してください",
    );
  }
  const projectId = url.hostname.split(".")[0];
  return `postgresql://postgres.${projectId}:${password}@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres`;
}

async function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error(
      "Usage: pnpm run poster:load-district-groups <CSVファイル> | --clear",
    );
    process.exit(1);
  }
  const clear = arg === "--clear";
  if (!clear && !existsSync(arg)) {
    console.error(`ファイルが見つかりません: ${arg}`);
    process.exit(1);
  }
  const rows = clear ? [] : parseDistrictGroupsCsv(readFileSync(arg, "utf8"));

  const db = new Client({ connectionString: databaseUrl() });
  await db.connect();
  try {
    await db.query("BEGIN");
    await db.query("DELETE FROM public.poster_district_groups");
    for (const r of rows) {
      await db.query(
        "INSERT INTO public.poster_district_groups (district, group_name, group_order, district_order) VALUES ($1, $2, $3, $4)",
        [r.district, r.group_name, r.group_order, r.district_order],
      );
    }
    await db.query("COMMIT");

    if (clear) {
      console.log("✓ まとめ方を削除しました（一覧は区割りをそのまま並べます）");
      return;
    }

    const groups = new Set(rows.map((r) => r.group_name)).size;
    console.log(`✓ ${groups} グループ・${rows.length} 区割りを入れました`);

    const { rows: missing } = await db.query<{ district: string }>(
      `SELECT g.district FROM public.poster_district_groups g
       WHERE NOT EXISTS (
         SELECT 1 FROM public.poster_boards b
         WHERE b.district = g.district AND b.archived = false
       )
       ORDER BY g.district`,
    );
    if (missing.length > 0) {
      console.warn(
        `⚠ 掲示板データにない区割り: ${missing.map((m) => m.district).join("、")}`,
      );
    }
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
