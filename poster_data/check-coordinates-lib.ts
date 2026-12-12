/**
 * 掲示場の座標を、住所のジオコーディング結果と突き合わせるための純粋関数。
 * CLI は check-coordinates.ts。
 */

/** 2点間の距離（m）。数km程度の比較に使う近似 */
export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * 住所の表記ゆれをそろえる（全角英数字→半角、「付近」「先」などの末尾を除く）。
 * ジオコーディングの問い合わせ用。
 */
export function normalizeAddress(address: string): string {
  return address
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 0xfee0),
    )
    .replace(/[－ー−‐]/g, "-")
    .replace(/\s+/g, "")
    .replace(/(地先|付近|先)$/, "");
}

/**
 * ジオコーディングの結果が、住所のどこまで一致したか。
 * - "block": 番地・号まで（数m〜数十m）
 * - "town": 町名・丁目まで（数百m）
 * - "area": 市区町村まで（km単位。照合には使えない）
 */
export type GeocodeLevel = "block" | "town" | "area";

export function geocodeLevel(
  matchedTitle: string,
  areaPrefix: string,
): GeocodeLevel {
  const rest = matchedTitle.startsWith(areaPrefix)
    ? matchedTitle.slice(areaPrefix.length)
    : matchedTitle;
  if (rest.length === 0) return "area";
  if (/[0-9０-９]/.test(rest.replace(/[一二三四五六七八九十]+丁目/, ""))) {
    return "block";
  }
  return "town";
}

export type CoordinateVerdict =
  | "ok" // 住所の位置と近い
  | "check" // やや離れている（要確認）
  | "far" // 大きく離れている（要調査）
  | "duplicate_only" // 住所では判定できないが、他の掲示場と同じ座標
  | "unverifiable"; // 住所が市区町村までしか一致せず判定できない

/** 住所の一致の粒度ごとの許容距離（m）。[要確認の下限, 要調査の下限] */
const THRESHOLDS: Record<Exclude<GeocodeLevel, "area">, [number, number]> = {
  block: [150, 500],
  town: [600, 1500],
};

export function judgeCoordinate(
  distance: number | null,
  level: GeocodeLevel | null,
  sharedWith: number,
): CoordinateVerdict {
  if (distance === null || level === null || level === "area") {
    return sharedWith > 0 ? "duplicate_only" : "unverifiable";
  }
  const [check, far] = THRESHOLDS[level];
  if (distance >= far) return "far";
  if (distance >= check) return "check";
  return "ok";
}
