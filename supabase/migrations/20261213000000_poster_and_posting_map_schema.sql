-- ポスター掲示板マップとポスティングマップのためのスキーマ。
--
-- 派生元から引き継いだ154本のマイグレーションを、この2つのマップと管理画面が
-- 使うものだけに作り直したもの（派生元固有のミッション・ランキング・外部連携などは含めない）。
--
-- アクセスの方針:
--   - 書き込みはすべてサーバー側（Server Action など）から service_role で行う。
--     公開キー（anon / authenticated）向けの INSERT / UPDATE / DELETE ポリシーは作らない。
--   - 公開キーで読めるのは、掲示板・ポスティングのイベント・表示名と、
--     ログイン済みのときの掲示板の更新履歴だけ。

-- ============================================================
-- 型
-- ============================================================

CREATE TYPE public.poster_board_status AS ENUM (
  'not_yet',
  'not_yet_dangerous',
  'reserved',
  'done',
  'error_wrong_place',
  'error_damaged',
  'error_wrong_poster',
  'other'
);

CREATE TYPE public.poster_prefecture_enum AS ENUM (
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県',
  '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'
);

CREATE TYPE public.posting_shape_status AS ENUM (
  'planned',
  'completed',
  'unavailable',
  'other'
);

-- ============================================================
-- 共通の関数
-- ============================================================

CREATE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

-- ============================================================
-- メンバーの表示名
-- ============================================================

CREATE TABLE public.public_user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name varchar(50) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.public_user_profiles IS 'メンバーの表示名（更新履歴や範囲の作成者として表示）。書き込みは service_role 経由のみ';

CREATE TRIGGER update_public_user_profiles_updated_at
  BEFORE UPDATE ON public.public_user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.public_user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view display names"
  ON public.public_user_profiles FOR SELECT
  USING (true);

-- ============================================================
-- ポスター掲示板
-- ============================================================

CREATE TABLE public.poster_boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  lat numeric(10, 8),
  long numeric(11, 8),
  status public.poster_board_status NOT NULL DEFAULT 'not_yet',
  number text,
  address text,
  city text NOT NULL,
  prefecture public.poster_prefecture_enum NOT NULL,
  district text,
  election_term text NOT NULL,
  archived boolean DEFAULT false,
  row_number integer,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT chk_lat CHECK (lat >= -90 AND lat <= 90),
  CONSTRAINT chk_long CHECK (long >= -180 AND long <= 180),
  CONSTRAINT poster_boards_row_file_prefecture_election_unique
    UNIQUE (row_number, file_name, prefecture, election_term)
);

COMMENT ON TABLE public.poster_boards IS 'ポスター掲示板。CSV から poster_data/load-csv.ts で取り込む。同じ場所でも選挙（election_term）ごとに別の行になる';
COMMENT ON COLUMN public.poster_boards.lat IS '緯度。元データにない場合は NULL';
COMMENT ON COLUMN public.poster_boards.long IS '経度。元データにない場合は NULL';
COMMENT ON COLUMN public.poster_boards.district IS '区割り（選挙区など）。poster_district_groups でまとめ方を決める';
COMMENT ON COLUMN public.poster_boards.election_term IS 'どの選挙のデータか（取り込み時に指定）';
COMMENT ON COLUMN public.poster_boards.archived IS '過去の選挙のデータなら true（地図には出さない）';
COMMENT ON COLUMN public.poster_boards.row_number IS '元の CSV の行番号';
COMMENT ON COLUMN public.poster_boards.file_name IS '元の CSV のファイル名';

CREATE INDEX idx_poster_boards_prefecture ON public.poster_boards (prefecture);
CREATE INDEX idx_poster_boards_district ON public.poster_boards (district);
CREATE INDEX idx_poster_boards_status ON public.poster_boards (status);
CREATE INDEX idx_poster_boards_lat_long ON public.poster_boards (lat, long);
CREATE INDEX idx_poster_boards_election_term ON public.poster_boards (election_term);
CREATE INDEX idx_poster_boards_archived_election_term
  ON public.poster_boards (archived, election_term) WHERE archived = true;

CREATE TRIGGER update_poster_boards_updated_at
  BEFORE UPDATE ON public.poster_boards
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.poster_boards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view poster boards"
  ON public.poster_boards FOR SELECT
  USING (true);

-- CSV を取り込むときの一時置き場（poster_data/load-csv.ts が service_role で使う）
CREATE TABLE public.staging_poster_boards (
  id uuid DEFAULT gen_random_uuid(),
  name text,
  lat numeric(10, 8),
  long numeric(11, 8),
  prefecture public.poster_prefecture_enum NOT NULL,
  status public.poster_board_status NOT NULL DEFAULT 'not_yet',
  number text,
  address text,
  city text NOT NULL,
  district text,
  election_term text,
  row_number integer,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.staging_poster_boards IS 'CSV 取り込みの一時置き場。service_role 専用（公開キーからは読み書きできない）';

ALTER TABLE public.staging_poster_boards ENABLE ROW LEVEL SECURITY;

-- 掲示板の状態を変えた履歴
CREATE TABLE public.poster_board_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.poster_boards(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  previous_status public.poster_board_status,
  new_status public.poster_board_status NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_poster_board_status_history_board_created
  ON public.poster_board_status_history (board_id, created_at DESC);
CREATE INDEX idx_poster_board_status_history_user_created
  ON public.poster_board_status_history (user_id, created_at DESC);

ALTER TABLE public.poster_board_status_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can view board history"
  ON public.poster_board_status_history FOR SELECT
  TO authenticated
  USING (true);

-- 区割りのまとめ方（選挙区など）
CREATE TABLE public.poster_district_groups (
  district text PRIMARY KEY,
  group_name text NOT NULL CHECK (char_length(group_name) BETWEEN 1 AND 100),
  group_order integer NOT NULL DEFAULT 0,
  district_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.poster_district_groups IS '区割りのまとめ方（選挙区など）。読み書きはサーバー側の service_role 経由のみ';

ALTER TABLE public.poster_district_groups ENABLE ROW LEVEL SECURITY;

-- 掲示板ごとの最後の更新者。サーバー側から service_role で読む。
-- security_invoker にして、公開キーからはテーブルの RLS を超えて読めないようにする。
CREATE VIEW public.poster_board_latest_editors
WITH (security_invoker = true) AS
WITH latest_history AS (
  SELECT DISTINCT ON (h.board_id)
    h.board_id,
    h.user_id,
    h.created_at,
    h.new_status,
    h.previous_status
  FROM public.poster_board_status_history h
  ORDER BY h.board_id, h.created_at DESC
)
SELECT
  pb.id AS board_id,
  pb.prefecture,
  pb.district,
  pb.archived,
  pb.lat,
  pb.long,
  pb.status,
  lh.user_id AS last_editor_id,
  lh.created_at AS last_edited_at,
  lh.new_status,
  lh.previous_status
FROM public.poster_boards pb
LEFT JOIN latest_history lh ON pb.id = lh.board_id;

REVOKE ALL ON public.poster_board_latest_editors FROM anon, authenticated;

-- 掲示板の数の集計（地図の進み具合の表示用）。行数の上限を避けるため DB 側で数える。

-- 都道府県・状態ごと（現在の選挙のみ）
CREATE FUNCTION public.get_poster_board_stats()
RETURNS TABLE (prefecture text, status public.poster_board_status, count bigint)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT
    pb.prefecture::text,
    pb.status,
    COUNT(*)::bigint AS count
  FROM public.poster_boards pb
  WHERE pb.prefecture IS NOT NULL
    AND pb.lat IS NOT NULL
    AND pb.long IS NOT NULL
    AND pb.archived = false
  GROUP BY pb.prefecture, pb.status
  ORDER BY pb.prefecture, pb.status;
$$;

-- 1つの都道府県の合計と状態ごとの数（現在の選挙のみ）
CREATE FUNCTION public.get_poster_board_stats_optimized(
  target_prefecture public.poster_prefecture_enum
)
RETURNS TABLE (total_count bigint, status_counts jsonb)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH status_summary AS (
    SELECT
      COUNT(*) FILTER (WHERE pb.status = 'not_yet') AS not_yet_count,
      COUNT(*) FILTER (WHERE pb.status = 'not_yet_dangerous') AS not_yet_dangerous_count,
      COUNT(*) FILTER (WHERE pb.status = 'reserved') AS reserved_count,
      COUNT(*) FILTER (WHERE pb.status = 'done') AS done_count,
      COUNT(*) FILTER (WHERE pb.status = 'error_wrong_place') AS error_wrong_place_count,
      COUNT(*) FILTER (WHERE pb.status = 'error_damaged') AS error_damaged_count,
      COUNT(*) FILTER (WHERE pb.status = 'error_wrong_poster') AS error_wrong_poster_count,
      COUNT(*) FILTER (WHERE pb.status = 'other') AS other_count,
      COUNT(*) AS total
    FROM public.poster_boards pb
    WHERE pb.prefecture = target_prefecture
      AND pb.lat IS NOT NULL
      AND pb.long IS NOT NULL
      AND pb.archived = false
  )
  SELECT
    total,
    jsonb_build_object(
      'not_yet', not_yet_count,
      'not_yet_dangerous', not_yet_dangerous_count,
      'reserved', reserved_count,
      'done', done_count,
      'error_wrong_place', error_wrong_place_count,
      'error_damaged', error_damaged_count,
      'error_wrong_poster', error_wrong_poster_count,
      'other', other_count
    )
  FROM status_summary;
$$;

-- 過去の選挙（archived）の都道府県・状態ごとの数
CREATE FUNCTION public.get_archived_poster_board_stats(p_election_term text)
RETURNS TABLE (prefecture text, status public.poster_board_status, count bigint)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT
    pb.prefecture::text,
    pb.status,
    COUNT(*)::bigint AS count
  FROM public.poster_boards pb
  WHERE pb.prefecture IS NOT NULL
    AND pb.archived = true
    AND pb.election_term = p_election_term
  GROUP BY pb.prefecture, pb.status
  ORDER BY pb.prefecture, pb.status;
$$;

-- ============================================================
-- ポスティング
-- ============================================================

CREATE TABLE public.posting_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

COMMENT ON TABLE public.posting_events IS 'ポスティングのイベント。実施中（is_active）は常に1つだけ';

CREATE INDEX idx_posting_events_is_active
  ON public.posting_events (is_active) WHERE is_active = true;

-- 実施中のイベントを1つだけにする
CREATE FUNCTION public.ensure_single_active_event()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.is_active = true THEN
    UPDATE public.posting_events
    SET is_active = false
    WHERE id != NEW.id AND is_active = true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_single_active_event
  BEFORE INSERT OR UPDATE ON public.posting_events
  FOR EACH ROW WHEN (NEW.is_active = true)
  EXECUTE FUNCTION public.ensure_single_active_event();

CREATE TRIGGER update_posting_events_updated_at
  BEFORE UPDATE ON public.posting_events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.posting_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view posting events"
  ON public.posting_events FOR SELECT
  USING (true);

INSERT INTO public.posting_events (slug, title, description, is_active)
VALUES ('default', 'デフォルトイベント', '初期イベント', true);

-- ポスティングで描いた範囲・文字
CREATE TABLE public.posting_shapes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.posting_events(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('polygon', 'text')),
  coordinates jsonb NOT NULL,
  properties jsonb DEFAULT '{}'::jsonb,
  status public.posting_shape_status NOT NULL DEFAULT 'planned',
  memo text,
  posting_count integer
    CHECK (posting_count IS NULL OR (posting_count > 0 AND posting_count <= 100000)),
  prefecture text,
  city text,
  address text,
  postcode text,
  lat numeric(10, 8),
  lng numeric(11, 8),
  area_m2 double precision,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

COMMENT ON TABLE public.posting_shapes IS 'ポスティングの範囲と文字。読み書きはサーバー側の service_role 経由のみ';
COMMENT ON COLUMN public.posting_shapes.memo IS 'メモ（任意）';
COMMENT ON COLUMN public.posting_shapes.posting_count IS '配布枚数（ステータスが completed のときのみ設定）';
COMMENT ON COLUMN public.posting_shapes.prefecture IS '都道府県（逆ジオコーディングで自動取得）';
COMMENT ON COLUMN public.posting_shapes.city IS '市区町村（逆ジオコーディングで自動取得）';
COMMENT ON COLUMN public.posting_shapes.address IS '詳細住所（逆ジオコーディングで自動取得）';
COMMENT ON COLUMN public.posting_shapes.postcode IS '郵便番号（逆ジオコーディングで自動取得）';
COMMENT ON COLUMN public.posting_shapes.lat IS 'ポリゴン中心の緯度';
COMMENT ON COLUMN public.posting_shapes.lng IS 'ポリゴン中心の経度';
COMMENT ON COLUMN public.posting_shapes.area_m2 IS 'ポリゴンの面積（平方メートル）';

CREATE INDEX idx_posting_shapes_event_id ON public.posting_shapes (event_id);
CREATE INDEX idx_posting_shapes_user_id ON public.posting_shapes (user_id);
CREATE INDEX idx_posting_shapes_status ON public.posting_shapes (status);
CREATE INDEX idx_posting_shapes_created_at ON public.posting_shapes (created_at DESC);

CREATE TRIGGER update_posting_shapes_updated_at
  BEFORE UPDATE ON public.posting_shapes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.posting_shapes ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- サイトの設定（1行だけ）
-- ============================================================

CREATE TABLE public.site_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  site_name text CHECK (site_name IS NULL OR char_length(site_name) <= 100),
  site_description text
    CHECK (site_description IS NULL OR char_length(site_description) <= 300),
  subtitle text CHECK (subtitle IS NULL OR char_length(subtitle) <= 100),
  features text[]
    CHECK (features IS NULL OR features <@ ARRAY['poster', 'posting']::text[]),
  target_districts text[],
  completed_color text
    CHECK (completed_color IS NULL OR completed_color ~ '^[a-z]{1,20}$'),
  region_name text,
  region_geojson jsonb,
  region_bbox jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.site_settings IS 'サイト設定（1行のみ）。読み書きはサーバー側の service_role 経由のみ';

CREATE TRIGGER update_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 関数の実行権限（サーバー側からだけ呼ぶ）
-- ============================================================

REVOKE EXECUTE ON FUNCTION public.get_poster_board_stats() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_poster_board_stats_optimized(public.poster_prefecture_enum) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_archived_poster_board_stats(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_single_active_event() FROM PUBLIC, anon, authenticated;

-- ============================================================
-- Storage
-- ============================================================

-- 国勢調査の町丁ごとの世帯数（ポスティングマップの世帯密度レイヤー）。
-- 公開されている統計を加工したものなので公開バケットにする。
-- 書き込みは census_data/upload-households.ts から service_role で行うため、
-- 利用者向けの INSERT / UPDATE / DELETE ポリシーは作らない。
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'census',
  'census',
  true,
  20971520, -- 20MB
  ARRAY['application/geo+json', 'application/json']
)
ON CONFLICT (id) DO NOTHING;
