import {
  HOUSEHOLD_DENSITY_BREAKS,
  HOUSEHOLD_DENSITY_COLORS,
  HOUSEHOLD_EMPTY_OUTLINE_COLOR,
  HOUSEHOLD_NO_DATA_COLOR,
  HOUSEHOLD_OUTLINE_COLOR,
} from "../constants/households";

/** census_data/join-households.ts が出力する区画（町丁・基本単位区）ごとのプロパティ */
export interface HouseholdAreaProperties {
  code: string;
  name: string;
  /** 世帯数。0 は世帯のない区画、null は対応する集計がない・秘匿されている区画 */
  households: number | null;
  areaM2: number;
  /** 1km² あたりの世帯数（小数点以下切り捨て）。世帯数か面積がなければ null */
  density: number | null;
}

/** 世帯密度がどの段階か（0〜区切りの数）。データなしは null */
export function getDensityClass(density: number | null): number | null {
  if (density === null || !Number.isFinite(density)) return null;
  const index = HOUSEHOLD_DENSITY_BREAKS.findIndex((b) => density < b);
  return index < 0 ? HOUSEHOLD_DENSITY_BREAKS.length : index;
}

/**
 * 表示の絞り込みに使う区画の区分。
 * 数値は世帯密度の段階（getDensityClass）、"empty" は世帯のない区画、"nodata" は秘匿・対応なし。
 */
export type HouseholdCategory = number | "empty" | "nodata";

export function getHouseholdCategory(
  props: HouseholdAreaProperties | undefined,
): HouseholdCategory {
  const households = props?.households ?? null;
  if (households === 0) return "empty";
  if (households === null) return "nodata";
  return getDensityClass(props?.density ?? null) ?? "nodata";
}

export function getDensityColor(density: number | null): string {
  const densityClass = getDensityClass(density);
  return densityClass === null
    ? HOUSEHOLD_NO_DATA_COLOR
    : HOUSEHOLD_DENSITY_COLORS[densityClass];
}

/**
 * 区画の描き方。世帯のない区画は塗らずに枠線だけにして、配る必要がないことが分かるようにする。
 * 秘匿・対応なしは灰色を薄く塗る。
 */
export function getHouseholdStyle(props: HouseholdAreaProperties | undefined): {
  fillColor: string;
  fillOpacity: number;
  color: string;
  weight: number;
  opacity: number;
} {
  const households = props?.households ?? null;
  if (households === 0) {
    return {
      fillColor: HOUSEHOLD_EMPTY_OUTLINE_COLOR,
      fillOpacity: 0,
      color: HOUSEHOLD_EMPTY_OUTLINE_COLOR,
      weight: 0.6,
      opacity: 0.5,
    };
  }
  return {
    fillColor: getDensityColor(props?.density ?? null),
    fillOpacity: households === null ? 0.2 : 0.45,
    color: HOUSEHOLD_OUTLINE_COLOR,
    weight: 0.6,
    opacity: 0.8,
  };
}

/** 凡例の各段階（例: "1,000〜3,000"） */
export function getDensityLegend(): Array<{ label: string; color: string }> {
  const fmt = (n: number) => n.toLocaleString("ja-JP");
  return HOUSEHOLD_DENSITY_COLORS.map((color, i) => {
    const lower = i === 0 ? null : HOUSEHOLD_DENSITY_BREAKS[i - 1];
    const upper = HOUSEHOLD_DENSITY_BREAKS[i] ?? null;
    let label: string;
    if (lower === null && upper !== null) label = `${fmt(upper)}未満`;
    else if (upper === null && lower !== null) label = `${fmt(lower)}以上`;
    else label = `${fmt(lower ?? 0)}〜${fmt(upper ?? 0)}`;
    return { label, color };
  });
}

/** 住民登録データの時点（"2026-10-31"）を「2026年10月31日時点」にする。読めなければ null */
export function formatHouseholdAsOf(asOf: string | null): string | null {
  const m = asOf?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日時点`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 区画にカーソルを合わせたときの表示（Leaflet のツールチップ用HTML） */
export function formatHouseholdTooltip(props: HouseholdAreaProperties): string {
  const name = escapeHtml(props.name);
  if (props.households === null) {
    return `<strong>${name}</strong><br>世帯数: データなし`;
  }
  if (props.households === 0) {
    return `<strong>${name}</strong><br>世帯なし`;
  }
  const lines = [
    `<strong>${name}</strong>`,
    `世帯数: ${props.households.toLocaleString("ja-JP")}世帯`,
  ];
  if (props.density !== null) {
    lines.push(`密度: ${props.density.toLocaleString("ja-JP")}世帯/km²`);
  }
  return lines.join("<br>");
}
