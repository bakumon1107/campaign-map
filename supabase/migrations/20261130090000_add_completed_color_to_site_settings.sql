-- 「完了」ステータスの色（src/config/status-colors.ts のプリセットのキー）
-- NULL なら標準（緑）。不明な値もアプリ側で標準にフォールバックする。
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS completed_color text
  CHECK (completed_color IS NULL OR completed_color ~ '^[a-z]{1,20}$');
