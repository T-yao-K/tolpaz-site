# tolpaz-site

Toya Okabe (T-yao-K / ToLpaz) の個人サイト。
ポートフォリオ（実績 / works）と日報（diary）を蓄積する場所。

公開URL: <https://tolpaz.com/>（旧 <https://tolpaz-site.pages.dev/> も同じサイトが出る）

## いまの状態（2026-12-14）

トップページ（`/`）は、ポートフォリオの整備中に出す形になっている。見た目は試作C第二版（vault の `site/prototype/tolpaz-c-v2.html`）。上から、暦 → ポスター（和時計と名前）→ 號外 → 目次 → 奥付 の順に並ぶ。

- 出している中身は、名前、一行、「現在ポートフォリオサイト整備中です！」、GitHub と X へのリンク、章の目次（「弐 これまで」だけ `/works/` へ行ける。ほかは「準備中」）、一番下の「Toya Okabe」だけ
- 文と事実は [`src/data/entrance.ts`](./src/data/entrance.ts) にまとめてある。トップが使うのは `profile`・`notice`・`pending`・`chapters`・`ticker`・`contacts`。`puppet` と `works`（前の入口の Make with Puppet と実績5つ）は、トップには出さずに残してある
- 部品は `src/components/`：`Dial.astro`（和時計。十二支の文字盤、日輪、飛空船の影絵、すやり霞、中心のアイコン、章の刻）、`Ticker.astro`（號外）。ページは `src/pages/index.astro`
- 見た目は [`src/styles/portfolio.css`](./src/styles/portfolio.css)、動きは [`src/scripts/portfolio.ts`](./src/scripts/portfolio.ts)。色と書体の正は [`src/styles/site.css`](./src/styles/site.css) の `@theme`、枠は [`src/layouts/SiteLayout.astro`](./src/layouts/SiteLayout.astro)
- 動き：オープニング（初回だけ、約2秒。タップ・キー・スクロールで終わる）、針がいまの時刻を指す和時計、組子を流れる光、飛空船、すやり霞、號外。動かすのは transform と opacity だけ。端末の「動きを減らす」設定とページ下のボタンで、流れ続ける動きを止める（號外は止まって全文が読める）
- 隠し要素：丑の刻（午前1時〜3時）か、`#ura`・`#ushimitsu` で開いたときだけ「裏の頁」が開く。中身は準備中
- 地の色は墨だけで組んである。`SiteLayout` の `ground="paper"`（白地）は、いまのトップでは確かめていない
- アイコンは `src/assets/` に置き、ビルドのときに WebP が作られる
- 雛形の about・works・diary・RSS は、サンプルの中身のままなのでビルドから外してある。`src/pages/` で名前の先頭に `_` を付けた（`_about.astro`、`_works/`、`_diary/`、`_rss.xml.ts`）。`_` を外すと元の URL に戻る。見た目は雛形のまま（`BaseLayout.astro` と `global.css`）なので、戻すときは `SiteLayout.astro` に載せ替える
- 「これまで」（`/works/`）ができた。所属と年表（2024〜2026）が主で、代表作は見出しと「準備中」だけ。頁は [`src/pages/works.astro`](./src/pages/works.astro)、見た目は [`src/styles/works.css`](./src/styles/works.css)（共通の部品は `portfolio.css` のものを使う）
- 「これまで」の事実は [`src/data/works.ts`](./src/data/works.ts) にまとめてある（`affiliations`・`timeline`・`kinds`）。元は GitHub プロフィールの README と vault の `site/実績一覧.md`。行を足すときはここだけを直す。年表の種類の絞り込みは CSS だけで動き、script がなくても全部読める
- 章に頁ができたら、`entrance.ts` の `chapters` のその章に `href` を足す。目次の「準備中」がその頁へのリンクに替わる
- 独自ドメインをつないだら、`astro.config.mjs` の `site` をそのドメインに替える（canonical と OGP の URL に使われる）

## 技術スタック

- [Astro](https://astro.build/) 6 系（SSG / `output: 'static'`）
- [Tailwind CSS v4](https://tailwindcss.com/)（`@tailwindcss/vite` プラグイン方式 / CSS-first）
- Astro Content Collections（Markdown ベース）
- TypeScript (strict)
- `@astrojs/sitemap`, `@astrojs/rss`
- デプロイ: Cloudflare Pages（GitHub 連携の自動デプロイ）

## ディレクトリ

```
src/
├── content/
│   ├── works/    # 実績の Markdown
│   └── diary/    # 日報の Markdown
├── assets/       # ビルドで最適化する画像
├── components/   # Astro コンポーネント
├── data/         # 入口に出す文と事実
├── layouts/      # SiteLayout（今の見た目）、BaseLayout（雛形）
├── pages/        # ルーティング（先頭が _ のものはビルドされない）
└── styles/       # site.css（今の見た目）、global.css（雛形）
```

スキーマ定義は [`src/content.config.ts`](./src/content.config.ts) を参照。

## 開発コマンド

```bash
npm install           # 初回のみ
npm run dev           # 開発サーバ起動 ( http://localhost:4321 )
npm run build         # 本番ビルド ( dist/ に出力 )
npm run preview       # 本番ビルドのプレビュー
```

`draft: true` を frontmatter に書くと、その記事は本番ビルドから除外される。

## コンテンツの追加方法

### 実績 (Works)

`src/content/works/` 配下に Markdown を追加する。

```markdown
---
title: "タイトル"
description: "概要"
pubDate: 2026-05-25
period: "2026/05 〜"
role: ["役割A", "役割B"]
stack: ["Unity", "TypeScript"]
tags: ["VR", "OSS"]
links:
  - label: "公式HP"
    url: "https://example.com"
draft: false
---

本文（Markdown）
```

### 日報 (Diary)

`src/content/diary/` 配下に `YYYY-MM-DD.md` のファイル名で追加する。

```markdown
---
title: "今日のタイトル"
date: 2026-05-25
summary: "1行サマリ"
tags: ["メモ"]
draft: false
---

本文。
```

## デプロイ

`main` ブランチに push すると、Cloudflare Pages が自動でビルドしてデプロイする。

- Framework preset: `Astro`
- Build command: `npm run build`
- Build output directory: `dist`

PR を作るとプレビューURLも自動生成される。

## ライセンス

このリポジトリ内のコードはオーナーの個人サイト向けで、本文（記事）の著作権はオーナーに帰属する。
