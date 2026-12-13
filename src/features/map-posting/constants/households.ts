/** 世帯数データ（census_data/ で作成）を置く Supabase Storage のバケットとパス */
export const HOUSEHOLDS_BUCKET = "census";
/** 町丁単位（地図を引いて見るとき） */
export const HOUSEHOLDS_OBJECT_PATH = "households.geojson";
/**
 * 基本単位区（街区に近い単位）。寄せて見るとき。
 * 量が多いので市区町村ごとのファイルに分け、目次（index.json）に各ファイルの範囲を載せる。
 * 画面では対象地域と今見ている範囲にかかるファイルだけを読み込む。
 */
export const HOUSEHOLDS_BLOCKS_DIR = "households-blocks";
export const HOUSEHOLDS_BLOCKS_INDEX_FILE = "index.json";

/**
 * 市区町村が公開している住民登録の町丁別世帯数（census_data/build-local-households.ts で作成）。
 * 国勢調査の町丁の境界に結びつけたもの。置いてあれば、地図ではこちらを最初に出す。
 * 説明ファイル（名前・時点・出典）は小さいので、レイヤーを出す前に読む。
 */
export const HOUSEHOLDS_LOCAL_OBJECT_PATH = "households-local.geojson";
export const HOUSEHOLDS_LOCAL_META_PATH = "households-local.json";

/** このズーム以上で基本単位区に切り替える（それ未満は町丁） */
export const HOUSEHOLD_BLOCK_MIN_ZOOM = 14;

/**
 * 世帯密度（世帯/km²）の区切り。福岡市の町丁（2025年）でおおむね5段階に分かれる値。
 * 区切りを変えるときは HOUSEHOLD_DENSITY_COLORS の数（区切り＋1）もそろえる。
 */
export const HOUSEHOLD_DENSITY_BREAKS = [1000, 3000, 6000, 10000] as const;

/**
 * 世帯密度の色（薄い→濃い、オレンジ単色）。
 * ポスティング区画の状態色（青・緑・赤・紫）と見分けられるようにオレンジ系にしている。
 */
export const HOUSEHOLD_DENSITY_COLORS = [
  "#f8a35b",
  "#f07b2c",
  "#d95b12",
  "#aa420c",
  "#7c2d12",
] as const;

/** 世帯数が秘匿・対応なしの区画の色 */
export const HOUSEHOLD_NO_DATA_COLOR = "#9ca3af";

/** 区画の枠線の色（世帯のない区画は塗らずに枠線だけ出す） */
export const HOUSEHOLD_OUTLINE_COLOR = "#ffffff";
export const HOUSEHOLD_EMPTY_OUTLINE_COLOR = "#78716c";

/**
 * 地図右下の出典（政府標準利用規約に従い、出典と加工した旨を示す）。
 * スマホ幅でも現在地ボタンと重なりにくいよう短くしている。
 */
export const HOUSEHOLD_LAYER_ATTRIBUTION =
  "出典: 総務省統計局「国勢調査」（令和7年 世帯数・令和2年 境界）を加工して作成";
