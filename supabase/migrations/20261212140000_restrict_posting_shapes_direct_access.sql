-- ポスティングの図形（posting_shapes）を、公開キー（anon key）で直接読み書きできる状態を解消する。
--
-- 図形の読み込み・作成・更新・削除は、すべて Server Action から service_role 経由で行う
-- （src/features/map-posting/actions/, loaders/）。Server Action 側では、ログインの確認、
-- 作成者または管理者であることの確認、終了したイベントの変更拒否、配布枚数の範囲チェックなどを行う。
-- 以下のポリシーが残っていると、
--   - ログインしていない人でも、全員の図形（メモ・住所・作成者）を読める
--   - ログインした利用者が、アプリを経由せずに配布枚数やステータス、イベントを書き換えられる
-- service_role は RLS をバイパスするため、アプリの動作には影響しない。

DROP POLICY IF EXISTS "Anyone can view posting shapes" ON public.posting_shapes;
DROP POLICY IF EXISTS "Authenticated users can create posting shapes" ON public.posting_shapes;
DROP POLICY IF EXISTS "Users can update own posting shapes or admin" ON public.posting_shapes;
DROP POLICY IF EXISTS "Users can delete own posting shapes or admin" ON public.posting_shapes;
