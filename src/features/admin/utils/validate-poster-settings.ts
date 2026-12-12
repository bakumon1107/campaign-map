import { getStrings } from "./validate-basic-settings";

export interface PosterSettingsInput {
  targetDistricts: string[];
}

export type PosterSettingsValidationResult =
  | { ok: true; value: PosterSettingsInput }
  | { ok: false; error: string };

/**
 * ポスター掲示板マップの設定フォームの値を検証する。
 * - 対象の区割りは、選択肢（実在する区割り）に含まれるものだけ受け付ける。空なら「全区割り」
 */
export function validatePosterSettings(
  formData: FormData,
  knownDistricts: readonly string[],
): PosterSettingsValidationResult {
  const targetDistricts = Array.from(
    new Set(getStrings(formData, "targetDistricts")),
  );

  const unknown = targetDistricts.filter((d) => !knownDistricts.includes(d));
  if (unknown.length > 0) {
    return {
      ok: false,
      error: `存在しない区割りが含まれています: ${unknown.join("、")}`,
    };
  }

  return { ok: true, value: { targetDistricts } };
}
