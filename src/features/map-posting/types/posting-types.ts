import type { Layer, Marker } from "leaflet";
import type { BBox, SiteRegion } from "@/features/site-settings/types";
import type { Json } from "@/lib/types/supabase";
import type { PostingShapeStatus } from "../config/status-config";

// === Cluster/Marker Types ===
// マーカーにシェイプデータを紐付けるための拡張型
export interface MarkerWithShape extends Marker {
  shapeData?: {
    id: string;
    status: PostingShapeStatus;
    posting_count?: number | null;
    lat: number;
    lng: number;
  };
}

// ステータス別カウント型
export type StatusCounts = Record<PostingShapeStatus, number>;

// === Database Types ===
export interface MapShape {
  id?: string;
  type: "polygon" | "text";
  coordinates: Json;
  properties?: Json;
  status?: PostingShapeStatus;
  memo?: string | null;
  user_id?: string;
  user_display_name?: string;
  event_id?: string;
  created_at?: string;
  updated_at?: string;
  // 住所情報（逆ジオコーディングで自動取得）
  prefecture?: string | null;
  city?: string | null;
  address?: string | null;
  postcode?: string | null;
  // ポリゴン中心座標
  lat?: number | null;
  lng?: number | null;
  // ポリゴンの面積（平方メートル）
  area_m2?: number | null;
  // 配布枚数（ステータスが completed のときのみ）
  posting_count?: number | null;
}

// === GeoJSON Types ===
export interface TextCoordinates {
  type: "Point";
  coordinates: [number, number]; // [lng, lat]
}

export interface PolygonCoordinates {
  type: "Polygon";
  coordinates: number[][][];
}

export interface TextProperties {
  text?: string;
  [key: string]: unknown;
}

export interface PolygonProperties {
  originalType?: string;
  [key: string]: unknown;
}

export type MapCoordinates = TextCoordinates | PolygonCoordinates;
export type MapProperties = TextProperties | PolygonProperties;

// === Component Types ===
export interface PostingPageClientProps {
  userId: string;
  eventId: string;
  eventTitle: string;
  isAdmin: boolean;
  isEventActive: boolean;
  /** 管理画面で設定した対象地域（あれば地図をその周辺に限定する） */
  region?: SiteRegion | null;
  /** ポスター掲示板（対象区割り）が収まる範囲。あれば開いたときにこの範囲を表示する */
  initialBBox?: BBox | null;
  /** 世帯密度レイヤーのデータURL。null ならレイヤーを出さない */
  householdsDataUrls?: HouseholdsDataUrls | null;
}

/** 世帯密度レイヤーのデータURL */
export interface HouseholdsDataUrls {
  /** 町丁単位の GeoJSON */
  town: string;
  /** 基本単位区の目次（HouseholdBlockIndex）。各ファイルはこのURLからの相対パス */
  blockIndex: string;
  /** 市区町村の住民登録による町丁単位の GeoJSON（置いていなければ取得に失敗し、国勢調査だけを使う） */
  local: string;
  /** local の説明（HouseholdLocalMeta） */
  localMeta: string;
}

/** 世帯密度の元データ。census: 国勢調査 / local: 市区町村の住民登録 */
export type HouseholdSource = "census" | "local";

/** 市区町村の住民登録データの説明（households-local.json） */
export interface HouseholdLocalMeta {
  /** 操作パネルに出す名前（例 "福岡市 登録人口"） */
  label: string;
  /** 時点（例 "2026-10-31"） */
  asOf: string | null;
  /** 地図右下に出す出典 */
  attribution: string;
  /** 注意書き（例 "日本人のみ（外国人を含まない）"） */
  note?: string;
}

/** 基本単位区の市区町村ごとのファイル1つ分 */
export interface HouseholdBlockChunk {
  /** 市区町村コード（5桁） */
  city: string;
  /** 目次からの相対パス */
  file: string;
  /** ファイル内の区画すべてを囲む範囲 */
  bbox: BBox;
  count: number;
}

export interface HouseholdBlockIndex {
  chunks: HouseholdBlockChunk[];
}

// === Leaflet and Geoman Types ===
export type GeomanEvent = {
  layer?: Layer;
  target?: Layer;
};

export type LeafletWindow = Window & { L: typeof import("leaflet") };
