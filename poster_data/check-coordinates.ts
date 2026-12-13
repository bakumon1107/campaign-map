#!/usr/bin/env tsx
/**
 * 掲示場CSVの座標を、国土地理院の住所検索APIで出した住所の位置と突き合わせ、
 * 大きく外れている掲示場を洗い出す。
 *
 * 使い方:
 *   pnpm run poster:check-coordinates <CSVファイル> [出力CSV]
 *   例: pnpm run poster:check-coordinates poster_data/data/touitsu-2027/福岡県/福岡市_normalized.csv
 *
 * - 入力は district 列ありの形式（assign-districts.ts の出力）
 * - 出力（既定: poster_data/temp/<入力名>.coordinate-check.csv）に、住所の位置・距離・判定を書く
 * - 問い合わせ結果は poster_data/.geocode-cache.json にキャッシュする（同じ住所は再度問い合わせない）
 * - 国土地理院のAPIへの負荷を避けるため、問い合わせは間隔を空けて1件ずつ行う
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import {
  distanceMeters,
  geocodeLevel,
  judgeCoordinate,
  normalizeAddress,
} from "./check-coordinates-lib";

const CACHE_FILE = "poster_data/.geocode-cache.json";
const API = "https://msearch.gsi.go.jp/address-search/AddressSearch?q=";
const INTERVAL_MS = 400;

interface CacheEntry {
  lat: number;
  lng: number;
  title: string;
}
type Cache = Record<string, CacheEntry | null>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function geocode(query: string): Promise<CacheEntry | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(API + encodeURIComponent(query));
    if (res.ok) {
      const json = (await res.json()) as {
        geometry: { coordinates: [number, number] };
        properties: { title: string };
      }[];
      const hit = json[0];
      if (!hit) return null;
      const [lng, lat] = hit.geometry.coordinates;
      return { lat, lng, title: hit.properties.title };
    }
    await sleep(2000 * (attempt + 1));
  }
  throw new Error(`住所検索に失敗しました: ${query}`);
}

async function main() {
  const [input, outputArg] = process.argv.slice(2);
  if (!input) {
    console.error(
      "Usage: pnpm run poster:check-coordinates <CSVファイル> [出力CSV]",
    );
    process.exit(1);
  }
  // data/ の下に置くと poster:load-csv が掲示場データとして読んでしまうので、既定は temp/ に出す
  mkdirSync("poster_data/temp", { recursive: true });
  const output =
    outputArg ??
    path.join(
      "poster_data/temp",
      path.basename(input).replace(/\.csv$/, ".coordinate-check.csv"),
    );

  const rows = parse(readFileSync(input, "utf8"), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as Record<string, string>[];

  const cache: Cache = existsSync(CACHE_FILE)
    ? JSON.parse(readFileSync(CACHE_FILE, "utf8"))
    : {};

  // 同じ座標を共有している掲示場の数
  const coordCount = new Map<string, number>();
  for (const r of rows) {
    if (!r.lat || !r.long) continue;
    const key = `${Number(r.lat).toFixed(6)},${Number(r.long).toFixed(6)}`;
    coordCount.set(key, (coordCount.get(key) ?? 0) + 1);
  }

  let fetched = 0;
  const results: Record<string, string | number>[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const areaPrefix = `${r.prefecture}${r.district}`;
    const query = `${r.prefecture}${r.city}${normalizeAddress(r.address).replace(new RegExp(`^${r.city}`), "")}`;
    if (!(query in cache)) {
      cache[query] = await geocode(query);
      fetched++;
      if (fetched % 50 === 0) {
        writeFileSync(CACHE_FILE, JSON.stringify(cache));
        console.log(`  ${i + 1}/${rows.length} 件まで確認`);
      }
      await sleep(INTERVAL_MS);
    }
    const geo = cache[query];
    const hasCoords = r.lat !== "" && r.long !== "";
    const lat = Number(r.lat);
    const lng = Number(r.long);
    const level = geo ? geocodeLevel(geo.title, areaPrefix) : null;
    const distance =
      geo && hasCoords
        ? Math.round(distanceMeters(lat, lng, geo.lat, geo.lng))
        : null;
    const shared = hasCoords
      ? (coordCount.get(`${lat.toFixed(6)},${lng.toFixed(6)}`) ?? 1) - 1
      : 0;
    results.push({
      district: r.district,
      number: r.number,
      address: r.address,
      name: r.name,
      lat: r.lat,
      long: r.long,
      geocode_title: geo?.title ?? "",
      geocode_level: level ?? "",
      geocode_lat: geo?.lat ?? "",
      geocode_long: geo?.lng ?? "",
      distance_m: distance ?? "",
      shared_coordinate_with: shared,
      verdict: hasCoords
        ? judgeCoordinate(distance, level, shared)
        : "no_coordinates",
    });
  }
  writeFileSync(CACHE_FILE, JSON.stringify(cache));

  const order = [
    "far",
    "check",
    "no_coordinates",
    "duplicate_only",
    "unverifiable",
    "ok",
  ];
  results.sort(
    (a, b) =>
      order.indexOf(String(a.verdict)) - order.indexOf(String(b.verdict)) ||
      Number(b.distance_m || 0) - Number(a.distance_m || 0),
  );
  writeFileSync(output, stringify(results, { header: true }));

  const counts = new Map<string, number>();
  for (const r of results) {
    counts.set(String(r.verdict), (counts.get(String(r.verdict)) ?? 0) + 1);
  }
  console.log(`✓ ${results.length}件を確認（新たに問い合わせ ${fetched}件）`);
  for (const v of order) console.log(`  ${v}: ${counts.get(v) ?? 0}`);
  console.log(`  結果: ${output}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
