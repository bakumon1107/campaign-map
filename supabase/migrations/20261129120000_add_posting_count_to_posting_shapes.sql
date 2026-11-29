-- 配布枚数を図形（posting_shapes）に直接持たせる。
-- 元プロジェクトではミッション達成時の posting_activities に枚数を記録していたが、
-- この地域版ではミッション/XPの仕組みを持たないため、図形の属性として保存する。
ALTER TABLE public.posting_shapes
  ADD COLUMN IF NOT EXISTS posting_count integer
  CHECK (posting_count IS NULL OR (posting_count > 0 AND posting_count <= 100000));

COMMENT ON COLUMN public.posting_shapes.posting_count IS '配布枚数（ステータスが completed のときのみ設定）';
