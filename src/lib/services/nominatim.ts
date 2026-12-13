import "server-only";

import { createThrottle } from "@/lib/utils/throttle";

/**
 * Nominatim（OpenStreetMap）を呼ぶときの共通設定。
 * 利用規約: https://operations.osmfoundation.org/policies/nominatim/
 */

/** 利用規約上、アプリを識別できる User-Agent が必要 */
export const NOMINATIM_USER_AGENT = "RegionalCampaignMap/1.0";

/** 応答が遅いときに保存などを長く止めないための上限 */
export const NOMINATIM_TIMEOUT_MS = 8000;

/**
 * 図形の保存で、順番待ちをする上限。これより待つほど混んでいるときは住所の取得を諦める
 * （住所は後からでもよいが、保存が遅れたり失敗したりするのは困るため）。
 */
export const NOMINATIM_MAX_QUEUE_MS = 3000;

/**
 * 利用規約の「1秒に1リクエストまで」を守るため、検索と逆ジオコーディングの呼び出しを
 * まとめて間隔を空ける（同じサーバープロセスの中でだけ効く）。
 */
export const waitForNominatim = createThrottle(1100);
