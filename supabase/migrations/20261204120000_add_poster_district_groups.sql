-- 区割り（poster_boards.district）のまとめ方。
-- 例: 県議会議員選挙の選挙区「糟屋郡」に、区割り「宇美町」「篠栗町」…を属させる。
-- 行がなければ、掲示板マップの一覧は区割りをそのまま並べる。
-- poster_data/load-district-groups.ts で CSV から入れ替える。
CREATE TABLE IF NOT EXISTS public.poster_district_groups (
  district text PRIMARY KEY,
  group_name text NOT NULL CHECK (char_length(group_name) BETWEEN 1 AND 100),
  -- グループの並び順（小さいほど先）
  group_order integer NOT NULL DEFAULT 0,
  -- グループ内での区割りの並び順（小さいほど先）
  district_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.poster_district_groups IS '区割りのまとめ方（選挙区など）。読み書きはサーバー側の service_role 経由のみ';

-- RLS を有効化し、ポリシーは作らない（anon / authenticated からは読み書き不可）
ALTER TABLE public.poster_district_groups ENABLE ROW LEVEL SECURITY;
