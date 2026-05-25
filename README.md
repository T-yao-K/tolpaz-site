# tolpaz-site

Toya Okabe (T-yao-K / ToLpaz) の個人サイト。
ポートフォリオ（実績 / works）と日報（diary）を蓄積する場所。

公開URL: <https://tolpaz-site.pages.dev/>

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
├── components/   # Astro コンポーネント
├── layouts/      # BaseLayout
├── pages/        # ルーティング
└── styles/       # Tailwind + テーマ変数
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
