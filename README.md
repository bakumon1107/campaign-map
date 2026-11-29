# Campaign Map（ポスター・ポスティングマップ）

陣営・団体のメンバーで、**ポスター貼り**と**チラシのポスティング**の進み具合を地図で共有するWebアプリケーションです。
**環境変数とデータを用意するだけで、自分たち用の地図ツールを立ち上げられる**ことを目指しています。

トップページから2つの機能を選べます（片方だけ使うこともできます）。

## ポスター掲示板マップ

- 公営ポスター掲示場の位置を地図に表示（区割りを開くと、掲示場がすべて収まる範囲へ自動でズームします）
- メンバーがマーカーをタップして「完了」「破損」などの状況を報告し、更新履歴（誰が・いつ・メモ）を残す
- 「自分が更新した掲示板」だけを絞り込んで表示する
- 全体と区割りごとの進捗率を表示する
- **対象の区割りだけを扱う**: 他の選挙区の掲示場に誤って貼らないよう、対象外の区割りは表示も更新もできません

閲覧はログインなしでできます。状況の報告はログインしたメンバーだけができます。

## ポスティングマップ

- チラシを配るエリアを地図上に多角形で描き、「配布予定」「配布完了」などのステータスとメモを付ける
- 配布完了時に配布枚数を記録し、合計枚数を表示する
- 図形の住所は自動で取得します（OpenStreetMap の Nominatim を利用）

ポスティングマップはメンバーのログインが必要です。自分が描いた図形だけ編集できます
（`app_metadata.roles` に `admin` か `posting-admin` を持つユーザーはすべて編集できます）。

一般向けの新規登録画面はなく、陣営の管理者がメンバーを登録します。

## 自分たち用に立ち上げる

### 1. 準備するもの

- [Supabase](https://supabase.com/) のプロジェクト（データベースとログイン）
- [Vercel](https://vercel.com/) などの Next.js ホスティング
- 掲示場一覧のCSV（下記「CSVの形式」を参照）

### 2. 環境変数を設定する

`.env.example` を `.env` にコピーし、冒頭の「利用する陣営・団体ごとの設定」を書き換えます。

| 変数 | 内容 | 例 |
|------|------|----|
| `NEXT_PUBLIC_FEATURES` | 使う機能（`poster` / `posting`、カンマ区切り。空なら両方） | `poster,posting` |
| `NEXT_PUBLIC_SITE_NAME` | サイト名 | `○○後援会 ポスターマップ` |
| `NEXT_PUBLIC_SITE_DESCRIPTION` | サイトの説明文 | |
| `NEXT_PUBLIC_ELECTION_NAME` | 選挙名（地図の見出しと報告画面に表示） | `2027年 ○○市議会議員選挙` |
| `NEXT_PUBLIC_TARGET_DISTRICTS` | 対象の区割り（CSVの `district` 列の値、カンマ区切り） | `○○市` |
| `NEXT_PUBLIC_SOURCE_CODE_URL` | このサイトのソースコードのURL（フッターに表示。下記「ライセンス」参照） | `https://github.com/あなた/campaign-map` |

有効な機能が1つだけなら、トップページを挟まずその機能が開きます。
`NEXT_PUBLIC_TARGET_DISTRICTS` に区割りを1つだけ指定すると、ポスター掲示板マップは一覧を挟まず直接その地図が開きます。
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

マイグレーションで、ポスティングマップ用のイベント（`slug: default`）が1つ作られます。
1回の選挙で1イベントとして使えば、追加の設定は要りません。

### 4. 掲示場データを取り込む（ポスター掲示板マップを使う場合）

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

このプロジェクトは GNU Affero General Public License v3.0（AGPL-3.0）です。ライセンス全文は [LICENSE](./LICENSE) を参照してください。

- 派生元（上流）: [team-mirai-volunteer/action-board](https://github.com/team-mirai-volunteer/action-board)
- 経由したフォーク: [bakumon1107/action-board](https://github.com/bakumon1107/action-board)
- 帰属と主な改変内容: [NOTICE.md](./NOTICE.md)

このリポジトリは派生元の git 履歴を引き継いでいます。

**フォークして自分たちのサイトとして公開する場合**は、AGPL-3.0 により、サイトの利用者が対応するソースコードを入手できるようにする必要があります。
フォークしたリポジトリを公開し、`NEXT_PUBLIC_SOURCE_CODE_URL` にそのURLを設定してください（フッターにリンクが表示されます）。
`LICENSE`・`NOTICE.md`・フッターの帰属表示は削除しないでください。

このリポジトリは新たなコントリビューターライセンス契約（CLA）を要求しません。
ただし、派生元へ変更を戻す場合は、派生元のCLAポリシーに従う必要があります。
