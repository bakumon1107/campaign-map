# Supabase RLSテスト

公開キー（anon / authenticated）から、DB を直接読み書きできる範囲が想定どおりかを確かめるテストです。
アプリの書き込みはすべてサーバー側から service_role で行うため、公開キーからの書き込みはどのテーブルにもできない前提です。

## テストの実行方法

ローカルの Supabase を起動した状態で、接続先を環境変数で渡して実行します。
DB に負荷がかかり、並列だとテストデータが残ることがあるため、`--runInBand` で1つずつ流してください。

```sh
NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
  pnpm exec jest tests/supabase --testEnvironment=node --coverage=false --runInBand
```

本番の Supabase には向けないでください（テストユーザーやテストデータを作成・削除します）。

## テストの概要

- `poster-boards.test.ts` - 掲示板は誰でも読めるが書き込めないこと、更新履歴はログイン済みのときだけ読めること
- `posting-shapes.test.ts` - ポスティングの範囲は公開キーから読み書きできないこと
- `public-user-profiles.test.ts` - 表示名は誰でも読めるが、本人も含めて直接は変えられないこと

## 公開キーから読めるもの

| テーブル | 匿名 | ログイン済み |
|---|---|---|
| `poster_boards` | 読める | 読める |
| `poster_board_status_history` | 読めない | 読める |
| `posting_events` | 読める | 読める |
| `public_user_profiles` | 読める | 読める |
| それ以外（`posting_shapes`、`site_settings` など） | 読めない | 読めない |
