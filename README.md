# 地域ポスターマップ

選挙ポスター掲示場（公営掲示板）の位置を地図に表示し、陣営のメンバーで「どこに貼ったか」を共有するWebアプリケーションです。
地方選挙の候補者・陣営が、**環境変数とCSVを用意するだけで自分たち用のポスターマップを立ち上げられる**ことを目指しています。

## できること

- 掲示場の位置を地図に表示（区割りを開くと、掲示場がすべて収まる範囲へ自動でズームします）
- メンバーがマーカーをタップして「完了」「破損」などの状況を報告し、更新履歴（誰が・いつ・メモ）を残す
- 「自分が更新した掲示板」だけを絞り込んで表示する
- 全体と区割りごとの進捗率を表示する
- **対象の区割りだけを扱う**: 他の選挙区の掲示場に誤って貼らないよう、対象外の区割りは表示も更新もできません

閲覧はログインなしでできます。状況の報告はログインしたメンバーだけができます。
一般向けの新規登録画面はなく、陣営の管理者がメンバーを登録します。

## 自分たちの選挙用に立ち上げる

### 1. 準備するもの

- [Supabase](https://supabase.com/) のプロジェクト（データベースとログイン）
- [Vercel](https://vercel.com/) などの Next.js ホスティング
- 掲示場一覧のCSV（下記「CSVの形式」を参照）

### 2. 環境変数を設定する

`.env.example` を `.env` にコピーし、冒頭の「陣営・選挙ごとの設定」を書き換えます。

| 変数 | 内容 | 例 |
|------|------|----|
| `NEXT_PUBLIC_SITE_NAME` | サイト名 | `○○市議選 ポスターマップ` |
| `NEXT_PUBLIC_SITE_DESCRIPTION` | サイトの説明文 | |
| `NEXT_PUBLIC_ELECTION_NAME` | 選挙名（地図の見出しと報告画面に表示） | `2027年 ○○市議会議員選挙` |
| `NEXT_PUBLIC_TARGET_DISTRICTS` | 対象の区割り（CSVの `district` 列の値、カンマ区切り） | `○○市` |

`NEXT_PUBLIC_TARGET_DISTRICTS` に区割りを1つだけ指定すると、トップページから直接その地図が開きます。
`NEXT_PUBLIC_*` の値はビルド時に埋め込まれるので、変更したら再デプロイ（ローカルでは dev サーバーの再起動）が必要です。

Supabase の接続情報（`NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`）も設定してください。
ローカルの値は `npx supabase status` で確認できます。

### 3. データベースを作る

```bash
pnpm install
npx supabase start      # ローカルの場合
npx supabase db reset   # マイグレーションを適用（ローカルDBのデータは消えます）
```

本番の Supabase には `npx supabase db push` でマイグレーションを適用します。

### 4. 掲示場データを取り込む

```bash
pnpm run poster:load-csv path/to/○○市_normalized.csv
```

詳しい手順は [poster_data/README.md](./poster_data/README.md) を参照してください。

### 5. メンバーを登録する

```bash
pnpm run member:create -- --email taro@example.com --password '初期パスワード' --name 山田太郎
```

`--name` は更新履歴に表示されます。初期パスワードは安全な方法でメンバー本人に伝えてください。

### 6. 起動する

```bash
pnpm run dev   # http://localhost:3000
```

## CSVの形式

1行が1つの掲示場です。ヘッダー行が必要です。

```csv
prefecture,city,district,number,address,name,lat,long,note
東京都,中央区,東京2区,1-1,京橋1丁目19番13号先,楓川久安橋公園,35.677349,139.7740739,
```

| 列 | 内容 |
|----|------|
| `prefecture` | 都道府県名（47都道府県すべて対応） |
| `city` | 市区町村名 |
| `district` | 区割り名。地図はこの単位で分かれます（市議選なら市名、地区ごとに担当を分けるなら地区名など） |
| `number` | 選挙管理委員会が付けた掲示場番号 |
| `address` / `name` | 設置場所の住所・名称 |
| `lat` / `long` | 緯度・経度 |
| `note` | 備考（任意。取り込み時には使いません） |

掲示場一覧は、選挙ごとに各自治体の選挙管理委員会が公表します。座標が付いていない場合はジオコーディングが必要です。

## 開発

```bash
pnpm run biome:check:write   # フォーマット + リント
pnpm run typecheck           # 型チェック
pnpm run test:unit           # ユニットテスト
```

## ライセンス

このプロジェクトは GNU Affero General Public License v3.0（AGPL-3.0）です。
元のソースコード: https://github.com/bakumon1107/action-board
派生元の上流リポジトリ: https://github.com/team-mirai/action-board

ネットワーク越しに変更版を提供する場合は、利用者が対応するソースコードを入手できるようにしてください。
ライセンス全文は [LICENSE](./LICENSE) を参照してください。

このフォークは新たなコントリビューターライセンス契約（CLA）を要求しません。
ただし、元リポジトリへ変更を戻す場合は、元リポジトリのCLAポリシーに従う必要があります。
