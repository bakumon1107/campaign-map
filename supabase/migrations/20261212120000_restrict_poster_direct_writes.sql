-- ログイン済みユーザーが公開キー（anon key）で poster_boards / poster_board_status_history に
-- 直接書き込める状態を解消する。
--
-- 掲示板ステータスの更新と履歴の追記は、Server Action から service_role 経由で行う
-- （src/features/map-poster/use-cases/update-board-status.ts）。
-- 以下のポリシーが残っていると、ログインした利用者がアプリを経由せずに
-- ステータスを書き換えたり（履歴が残らない）、偽の履歴を追加したりできてしまう。
-- service_role は RLS をバイパスするため、アプリの動作には影響しない。

DROP POLICY IF EXISTS "poster_boards_update_policy" ON public.poster_boards;

DROP POLICY IF EXISTS "poster_board_status_history_insert_policy" ON public.poster_board_status_history;
