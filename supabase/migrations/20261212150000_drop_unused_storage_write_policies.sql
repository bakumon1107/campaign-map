-- 派生元から残っている Storage の書き込み用ポリシーを外す。
--
-- このアプリには、アバター画像やミッションの提出ファイルをアップロードする機能がない
-- （アバターは表示用のURLを作るだけ: src/lib/services/avatar.ts）。
-- ポリシーが残っていると、ログインしたメンバーが公開バケット（avatars）に画像を置いたり、
-- mission_artifact_files に任意のファイルを置いたりできてしまう。
-- avatars の公開読み取り（anyone can view avatars）は表示に使うので残す。

DROP POLICY IF EXISTS "authenticated users can upload avatars" ON storage.objects;
DROP POLICY IF EXISTS "authenticated users can update their own avatars" ON storage.objects;
DROP POLICY IF EXISTS "authenticated users can delete their own avatars" ON storage.objects;

DROP POLICY IF EXISTS "Users can upload their own mission artifact files" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own mission artifact files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own mission artifact files" ON storage.objects;
DROP POLICY IF EXISTS "Users can select their own mission artifact files" ON storage.objects;
