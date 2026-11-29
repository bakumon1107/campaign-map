-- 管理画面から変更できるサイト設定（1行だけのテーブル）
-- 値が NULL の項目は、アプリ側で環境変数 → 既定値の順にフォールバックする。
CREATE TABLE IF NOT EXISTS public.site_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  site_name text,
  site_description text,
  subtitle text,
  features text[],
  target_districts text[],
  -- 地域（第2段階で使用）
  region_name text,
  region_geojson jsonb,
  region_bbox jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT site_settings_features_check
    CHECK (features IS NULL OR features <@ ARRAY['poster', 'posting']::text[]),
  CONSTRAINT site_settings_site_name_length
    CHECK (site_name IS NULL OR char_length(site_name) <= 100),
  CONSTRAINT site_settings_site_description_length
    CHECK (site_description IS NULL OR char_length(site_description) <= 300),
  CONSTRAINT site_settings_subtitle_length
    CHECK (subtitle IS NULL OR char_length(subtitle) <= 100)
);

COMMENT ON TABLE public.site_settings IS 'サイト設定（1行のみ）。読み書きはサーバー側の service_role 経由のみ';

CREATE TRIGGER update_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS を有効化し、ポリシーは作らない（anon / authenticated からは読み書き不可）
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
