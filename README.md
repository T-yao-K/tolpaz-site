# tolpaz-site

Toya Okabe (T-yao-K / ToLpaz) の個人サイト。
ポートフォリオ（実績 / works）と日報（diary）を蓄積する場所。

公開URL: <https://tolpaz.com/>（旧 <https://tolpaz-site.pages.dev/> も同じサイトが出る）

## いまの状態（2026-11-29）

トップページ（`/`）は、名刺の QR から来た人のための入口になっている。1ページで、入口 → Make with Puppet → これまで → 連絡先 の順に並ぶ。

- 文と事実は [`src/data/entrance.ts`](./src/data/entrance.ts) にまとめてある。一行の文、出す実績、リンクはここを直す
- 見た目は名刺（日輪とすやり霞、朱・墨・生成り、Zen Antique）に合わせた。色と書体は [`src/styles/site.css`](./src/styles/site.css)、枠は [`src/layouts/SiteLayout.astro`](./src/layouts/SiteLayout.astro)
- 地の色は墨（名刺の裏）。`src/pages/index.astro` の `<SiteLayout>` に `ground="paper"` を足すと、名刺の表と同じ白地になる
- アイコンと Make with Puppet の絵は `src/assets/` に置き、ビルドのときに幅ごとの WebP が作られる
- 雛形の about・works・diary・RSS は、サンプルの中身のままなのでビルドから外してある。`src/pages/` で名前の先頭に `_` を付けた（`_about.astro`、`_works/`、`_diary/`、`_rss.xml.ts`）。`_` を外すと元の URL に戻る。見た目は雛形のまま（`BaseLayout.astro` と `global.css`）なので、戻すときは `SiteLayout.astro` に載せ替える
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
