-- メンバーのプロフィール（表示名）を、公開キー（anon key）で直接書き換えられる状態を解消する。
--
-- このアプリには利用者が自分のプロフィールを編集する画面がなく、メンバーは管理者が
-- scripts/create-member.ts（service_role）で登録する。表示名は掲示板の更新履歴や
-- ポスティングの図形の作成者として表示されるため、本人が API から直接名前を変えられると、
-- 履歴上で別のメンバーになりすますことができてしまう。
-- service_role は RLS をバイパスするため、メンバー登録には影響しない。
-- 読み取りのポリシー（public_user_profiles は全員、private_users は本人のみ）は残す。

DROP POLICY IF EXISTS "insert_own_profile" ON public.public_user_profiles;
DROP POLICY IF EXISTS "update_own_profile" ON public.public_user_profiles;

DROP POLICY IF EXISTS "insert_own_user" ON public.private_users;
DROP POLICY IF EXISTS "update_own_user" ON public.private_users;
