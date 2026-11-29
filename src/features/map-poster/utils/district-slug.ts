/**
 * 区割り名（日本語を含む任意の文字列）とURLセグメントの相互変換。
 *
 * 以前は `name.toLowerCase().replace(/[^a-z0-9]/g, "-")` でスラッグ化していたが、
 * 日本語がすべて "-" に潰れるため「東京2区」と「京都2区」が同じURLになっていた。
 * 区割り名をそのままURLエンコードして一意性を保つ。
 */
export function districtToPath(district: string): string {
  return `/map/poster/${encodeURIComponent(district)}`;
}

/**
 * ルートパラメータから区割り名を復元する。
 * Next.jsのバージョンや経路によってエンコード済み/デコード済みの両方があり得るため、
 * デコードに失敗した場合はそのまま返す。
 */
export function decodeDistrictParam(param: string): string {
  try {
    return decodeURIComponent(param);
  } catch {
    return param;
  }
}
