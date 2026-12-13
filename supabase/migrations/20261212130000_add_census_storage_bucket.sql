-- 国勢調査の町丁ごとの世帯数（ポスティングマップの世帯密度レイヤー）を置くバケット。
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
