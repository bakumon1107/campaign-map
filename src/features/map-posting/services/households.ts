import "server-only";

import { siteConfig } from "@/config/site";
import { getStorage } from "@/lib/supabase/client";
import {
  HOUSEHOLDS_BLOCKS_DIR,
  HOUSEHOLDS_BLOCKS_INDEX_FILE,
  HOUSEHOLDS_BUCKET,
  HOUSEHOLDS_OBJECT_PATH,
} from "../constants/households";
import type { HouseholdsDataUrls } from "../types/posting-types";

/**
 * 世帯密度レイヤーのデータ（Storage の公開URL）。レイヤーが無効なら null。
 * ファイルの有無はここでは確かめない。町丁が取れなければ画面側でレイヤーを出さず、
 * 基本単位区の目次が取れなければ町丁だけで表示する。
 */
export function getHouseholdsDataUrls(): HouseholdsDataUrls | null {
  if (!siteConfig.householdLayer) return null;
  const bucket = getStorage().from(HOUSEHOLDS_BUCKET);
  return {
    town: bucket.getPublicUrl(HOUSEHOLDS_OBJECT_PATH).data.publicUrl,
    blockIndex: bucket.getPublicUrl(
      `${HOUSEHOLDS_BLOCKS_DIR}/${HOUSEHOLDS_BLOCKS_INDEX_FILE}`,
    ).data.publicUrl,
  };
}
