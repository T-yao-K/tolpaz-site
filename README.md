# tolpaz-site

Toya Okabe (T-yao-K / ToLpaz) の個人サイト。
ポートフォリオ（実績 / works）と日報（diary）を蓄積する場所。

公開URL: <https://tolpaz.com/>（旧 <https://tolpaz-site.pages.dev/> も同じサイトが出る）

## いまの状態（2026-12-14）

トップページ（`/`）は、ポートフォリオの整備中に出す形になっている。見た目は試作C第二版（vault の `site/prototype/tolpaz-c-v2.html`）。上から、暦 → ポスター（和時計と名前）→ 號外 → 目次 → 奥付 の順に並ぶ。

- 出している中身は、名前、一行、「現在ポートフォリオサイト整備中です！」、GitHub と X へのリンク、章の目次（「弐 これまで」は `/works/`、「参 日報」は `/diary/` へ行ける。ほかは「準備中」）、一番下の「Toya Okabe」だけ
- 文と事実は [`src/data/entrance.ts`](./src/data/entrance.ts) にまとめてある。トップが使うのは `profile`・`notice`・`pending`・`chapters`・`ticker`・`contacts`。`puppet` と `works`（前の入口の Make with Puppet と実績5つ）は、トップには出さずに残してある
- 部品は `src/components/`：`Dial.astro`（和時計。十二支の文字盤、日輪、飛空船の影絵、すやり霞、中心のアイコン、章の刻）、`Ticker.astro`（號外）。ページは `src/pages/index.astro`
- 見た目は [`src/styles/portfolio.css`](./src/styles/portfolio.css)、動きは [`src/scripts/portfolio.ts`](./src/scripts/portfolio.ts)。色と書体の正は [`src/styles/site.css`](./src/styles/site.css) の `@theme`、枠は [`src/layouts/SiteLayout.astro`](./src/layouts/SiteLayout.astro)
- 動き：オープニング（初回だけ、約2秒。タップ・キー・スクロールで終わる）、針がいまの時刻を指す和時計、組子を流れる光、飛空船、すやり霞、號外。動かすのは transform と opacity だけ。端末の「動きを減らす」設定とページ下のボタンで、流れ続ける動きを止める（號外は止まって全文が読める）
- 隠し要素：丑の刻（午前1時〜3時）か、`#ura`・`#ushimitsu` で開いたときだけ「裏の頁」が開く。中身は準備中
- 地の色は墨だけで組んである。`SiteLayout` の `ground="paper"`（白地）は、いまのトップでは確かめていない
- アイコンは `src/assets/` に置き、ビルドのときに WebP が作られる
- 雛形の about・works・RSS は、サンプルの中身のままなのでビルドから外してある。`src/pages/` で名前の先頭に `_` を付けた（`_about.astro`、`_works/`、`_rss.xml.ts`）。`_` を外すと元の URL に戻る。見た目は雛形のまま（`BaseLayout.astro` と `global.css`）なので、戻すときは `SiteLayout.astro` に載せ替える
- 「これまで」（`/works/`）ができた。所属と年表（2024〜2026）が主で、代表作は見出しと「準備中」だけ。頁は [`src/pages/works.astro`](./src/pages/works.astro)、見た目は [`src/styles/works.css`](./src/styles/works.css)（共通の部品は `portfolio.css` のものを使う）
- 「これまで」の事実は [`src/data/works.ts`](./src/data/works.ts) にまとめてある（`affiliations`・`timeline`・`kinds`）。元は GitHub プロフィールの README と vault の `site/実績一覧.md`。行を足すときはここだけを直す。年表の種類の絞り込みは CSS だけで動き、script がなくても全部読める
- 「日報」（`/diary/`）ができた（仮の見え方）。2024-12-09 〜 2026-10-03 の 265 日分と画像 155 個を vault から写してある
  - 一覧は [`src/pages/diary/index.astro`](./src/pages/diary/index.astro)。章番号「参」と「日報」、「不定期更新」。年と月でまとめた新しい順で、各行は日付と題だけ。上（パソコンでは左）の升目から年と月へ飛べる
  - 一日の頁は [`src/pages/diary/[slug].astro`](./src/pages/diary/[slug].astro)（`/diary/YYYY-MM-DD/`）。題・日付・本文と、前の日・次の日・一覧への行き先、その下に「関連ページ」（同じ言葉でつながる日の札）
  - 言葉の頁は [`src/pages/diary/t/[term].astro`](./src/pages/diary/t/[term].astro)（`/diary/t/<語>/`）。その言葉が出てくる日を、新しい順に札で並べる。仕組みは下の「日報のつながり」
  - 見た目は [`src/styles/diary.css`](./src/styles/diary.css)。頁の頭と上の帯は `works.css`、矢絣と奥付は `portfolio.css` のものを使っている。本文は 17px・行間 2・一行 38 字ほど
  - 日報の中身は `src/content/diary/YYYY-MM-DD.md`、画像は `src/assets/diary/YYYY-MM-DD/`。足し方と、vault から写すスクリプトの回し方は、下の「日報 (Diary)」
  - 要約（frontmatter の `summary`）は頁に出していない。`thumbnail` はサムネ（一覧の札とリンクのプレビュー）。省くと本文の最初の画像、`"icon"` ならアイコン。頁そのものには出さない。`tags` は頁が使っていない（つながりは `[[語]]` と辞書で作る）
  - Markdown の設定（[`astro.config.mjs`](./astro.config.mjs)）：段落の中の改行は改行として出す（[`src/plugins/remark-breaks.mjs`](./src/plugins/remark-breaks.mjs)）。引用符や「...」を別の字に替えない（`smartypants: false`）
  - 動画 13 本と Discord の画像 2 枚は落とせず、本文から外してある。一覧は [`scripts/diary-missing.json`](./scripts/diary-missing.json)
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
├── assets/       # ビルドで最適化する画像（日報の画像は assets/diary/YYYY-MM-DD/）
├── components/   # Astro コンポーネント
├── data/         # 入口に出す文と事実、日報の言葉の辞書（diary-terms.json）
├── layouts/      # SiteLayout（今の見た目）、BaseLayout（雛形）
├── lib/          # 日報のつながりの計算（diary.ts、diary-terms.ts）
├── pages/        # ルーティング（先頭が _ のものはビルドされない）
├── plugins/      # Markdown の出し方を変える部品
└── styles/       # site.css（今の見た目）、global.css（雛形）
scripts/
├── sync-diary.mjs       # vault の日報を src/content/diary/ へ写す
└── diary-missing.json   # 写すときに落とせなかった画像と動画の一覧
editor/                  # 日報を書いて公開するエディタ。手元（npm run write）と、ネット（write.tolpaz.com）
├── public/              # 画面（手元もネットも同じ）。shrink.js が、画像をブラウザの中で縮める
├── api.mjs              # 画面が叩く API（手元もネットも同じ）
├── entry.mjs            # frontmatter の読み書き
├── server.mjs           # 手元の受け口
├── store-local.mjs      # 手元の保存と公開（ファイルに書く・git に入れる）。ここだけがファイルと git に触る
├── render.mjs           # 手元のプレビューの変換（Astro の変換を借りる。サイトと同じ）
├── store-github.mjs     # ネットの保存と公開（Cloudflare KV と GitHub の API）
├── render-web.mjs       # ネットのプレビューの変換（サイトと同じ HTML を出す、Worker に載る組み立て）
└── worker/              # ネットの受け口（Cloudflare Worker）と、その設定・試験。ここだけ別に npm install する
```

スキーマ定義は [`src/content.config.ts`](./src/content.config.ts) を参照。

## 開発コマンド

```bash
npm install           # 初回のみ
npm run dev           # 開発サーバ起動 ( http://localhost:4321 )
npm run build         # 本番ビルド ( dist/ に出力 )
npm run preview       # 本番ビルドのプレビュー
npm run write         # 日報のエディタを立ち上げる ( http://localhost:4400 )
```

`draft: true` を frontmatter に書くと、その記事は本番ビルドから除外される（日報は、頁にも一覧にも出ない）。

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

`src/content/diary/` 配下に `YYYY-MM-DD.md` のファイル名で追加する。ファイル名がそのまま URL（`/diary/YYYY-MM-DD/`）と日付になる。

```markdown
---
date: 2026-12-14
title: "今日のタイトル"
tags: ["メモ"]
thumbnail: ../../assets/diary/2026-12-14/photo.webp
draft: false
---

本文。

![](../../assets/diary/2026-12-14/photo.webp)
```

- 要るのは `date` と `title` だけ。`summary`・`tags`・`thumbnail`・`draft` は省ける
- 画像は `src/assets/diary/YYYY-MM-DD/` に置き、本文からは `../../assets/diary/YYYY-MM-DD/名前` で指す。ビルドのときに最適化される
- 段落の中の改行は、そのまま改行として出る
- ほかの日へのリンクは `[2026/12/13 題](/diary/2026-12-13/)`
- URL だけを一行に置くと、その頁の題・説明・画像の札になる（YouTube はサムネと題の札）。文の途中に置いた URL は、URL の代わりに題が出る。`[文字](URL)` と書いたリンクは、そのまま。中身は頁の OGP から読み、[`src/data/linkcards.json`](./src/data/linkcards.json) に控える（YouTube は `youtube.json`）。札が変なときは、控えのその URL を `null` に書き換えると、元のリンクに戻る
- 言葉でつなぐときは `[[語]]`。下の「日報のつながり」

#### 日報のつながり

同じ言葉が出てくる日どうしをつなぐ。ビルドのときに計算する（[`src/lib/diary.ts`](./src/lib/diary.ts)）。

- ある日の「つながる言葉」は二つ。本文に書いた `[[語]]` と、本文と題に出てくる辞書の言葉
- 辞書は [`src/data/diary-terms.json`](./src/data/diary-terms.json)。言葉を並べただけの配列で、足すときは一行足す。辞書の言葉は、`[[ ]]` を付けていない昔の日報でもつながる。入れるのは活動を表す固有の言葉（団体、催し、作品、道具）。どの日にも出てこない言葉は、頁ができないだけで害はない
- 書き方の違いは同じ言葉として扱う：大文字と小文字、空白、「.」「・」（XRkaigi と XR Kaigi、Iwaken Lab と Iwaken Lab.）。略し方が違うものは、別名として [`src/data/diary-term-aliases.json`](./src/data/diary-term-aliases.json) に「辞書の言葉: [別名, …]」と書く（C4Y → Code for Yamaguchi）。`[[C4Y]]` と書いても同じ頁につながる
- 大文字と数字だけの 4 字までの言葉（PNG、LT、MD など）は、大文字で書いたときだけ当たる。英数字の言葉は、英単語の途中には当たらない
- 辞書にない言葉を `[[語]]` と書くと、その言葉の頁ができ、同じ `[[語]]` を書いた日どうしがつながる。昔の日報の同じ言葉も拾いたいときは、辞書に足す
- 本文では、`[[語]]` は書いた数だけリンクになる（実線）。辞書の言葉は、その日の最初の一回だけリンクになる（点線）。見出しの中、リンクの中、コードの中には付けない
- 「## 明日以降」の節では、辞書の言葉を探さない（何日も持ち越すやること一覧なので、入れると同じ予定が並ぶ日が全部つながる）。`[[語]]` と書けばつながる。節の名前は `src/lib/diary.ts` の `QUIET_SECTIONS`
- 関連ページ（一日の頁の下）：その日の言葉を、出てくる日の少ない順に 3 つまで選び、言葉ごとに、日付の近い日を 4 日まで並べる。同じ日は一度しか出さず、前後の日は出さない。残りの言葉は、言葉の札だけを下に並べる。数は `src/lib/diary.ts` の `MAX_GROUPS` と `MAX_CARDS`
- 札のサムネは、frontmatter の `thumbnail`、なければ本文の最初の画像（幅 480px・高さ 360px に切り出す）。どちらもなければ、日付と題の札になる（[`src/components/DiaryCard.astro`](./src/components/DiaryCard.astro)）
- 言葉の頁の URL は、空白を `_` に替え、フォルダ名に使えない字を外したもの（Iwaken Lab. → `/diary/t/Iwaken_Lab/`）

#### エディタで書く

日報を書いて公開するための、手元のエディタがある（[`editor/`](./editor/)）。AI も外のサービスも通さない。

```bash
npm run write        # エディタが立ち上がり、ブラウザで開く（http://localhost:4400/）。止めるときは Ctrl+C
npm run write:try    # 同じ。ただし「公開」は commit までで、push しない（試すとき用）
```

- 開くと今日の日付になっている。日付の欄で別の日に替えられる。既にある日は「一覧」から開いて直せる
- まだ何もない日を開くと、本文に書き出しが入っている。頭に「前回: 」と、その日より前で一番新しい日報へのリンク、続けて [`editor/public/template.md`](./editor/public/template.md) の中身。書き出しのままほかの日へ移っても、未保存にはならない。テンプレを直すと次に開いた日から変わる（ネットのエディタは置き直してから）
- 左に題と本文（Markdown）、右にプレビュー。スマホの幅では「書く」「見る」のタブで切り替える。プレビューは、サイトと同じ変換（`astro.config.mjs` の設定）と同じ `diary.css` で出している
- 画像は、本文に貼り付ける（クリップボード）、落とす（ドラッグ＆ドロップ）、「画像」から選ぶ、のどれでも入る。ブラウザの中で WebP に縮めて（大きさと質は `sync-diary.mjs` と同じ。[`editor/public/shrink.js`](./editor/public/shrink.js)）`src/assets/diary/YYYY-MM-DD/` に置き、本文の今の位置に `![](…)` を挿す
- リンクは `[[語]]` と書く。`[[` を打つと候補（これまでの日報と今の本文にある語、`src/data/diary-terms.json` の語）が出て、Enter で選べる
- 「保存」（Ctrl+S）で `src/content/diary/YYYY-MM-DD.md` に書く。「下書き」に印を付けると `draft: true` になる。エディタが知らない frontmatter（`summary` など）はそのまま残す。何も変えずに保存したときは、ファイルを書き換えない
- 保存する前の書きかけは、ブラウザが日付ごとに控えている。閉じても、ほかの日へ移っても残る。既にある日は、「戻す」で保存してある中身に戻せる
- 本文に画像がある日は、「公開」を押すとサムネを選ぶ画面が出る（アイコンと本文の画像）。押すとそのまま公開する。最初の画像を選んだときと画像のない日は、`thumbnail` を書かない
- 「公開」で、その日の `.md` と、そこから指している画像だけを commit して（「日報 YYYY-MM-DD を書いた」、直したときは「直した」）、今のブランチを push する。`main` にいれば、そのままサイトに出る。下書きのままでは公開できない
- 起動のときに、GitHub の新しい分を取り込む（`git fetch` と `git pull --ff-only`）。ネットのエディタ（下）で公開した日が、手元にも入る。つながらないときや、手元にまだ push していない commit があって早送りできないときは、その旨を端末に出して、そのまま始まる（そのときは、自分で `git pull --rebase` などで揃える）

#### エディタをネットに置くとき

スマホからも書けるように、同じエディタを Cloudflare の Worker に載せて `https://write.tolpaz.com/` で開けるようにする。画面（[`editor/public/`](./editor/public/)）と API（[`editor/api.mjs`](./editor/api.mjs)）は手元のエディタと同じもので、違うのは次の三つ。

| | 手元（`npm run write`） | ネット（`write.tolpaz.com`） |
|---|---|---|
| 「保存」 | `src/content/diary/` のファイル | Cloudflare KV（書きかけ）。スマホで保存した続きを、パソコンで開ける |
| 「公開」「消す」 | git の commit と push | GitHub の API で、`main` に commit を一つ作る。サイトは、手元から push したときと同じように作り直される |
| 入口 | 手元の機械からだけ開ける | Cloudflare Access が、決めたメールアドレスの人だけを通す |

仕組みは [`editor/worker/`](./editor/worker/)（受け口と設定）と [`editor/store-github.mjs`](./editor/store-github.mjs)（保存と公開）にある。

##### 置く手順（最初の一度だけ）

Cloudflare のアカウント（tolpaz.com を入れてあるもの）と、GitHub のアカウント（このリポジトリの持ち主）で進める。コマンドは、どれも `editor/worker/` の中で打つ。画面の言葉は、Cloudflare や GitHub の側で変わることがある。

1. **道具を入れる**

   ```bash
   cd editor/worker
   npm install
   npx wrangler login      # ブラウザが開く。Cloudflare に入って「Allow」を押す
   ```

2. **入口の鍵を作る（Cloudflare Access）**。Cloudflare のダッシュボードで「Zero Trust」を開く。初めてなら、チームの名前を決めて、無料のプラン（Free）を選ぶ（支払い方法の登録を求められることがある。無料のままで足りる）
   1. 「Access」→「Applications」→「Add an application」→「Self-hosted」
   2. 名前は何でもよい（例：`diary editor`）。「Public hostname」（アプリケーションの住所）に、サブドメイン `write`、ドメイン `tolpaz.com` を入れる
   3. ポリシーを一つ足す。Action は「Allow」、Include の Selector は「Emails」、値は自分のメールアドレス。ほかの人は入れない
   4. 保存したら、そのアプリケーションの画面にある **Application Audience (AUD) Tag**（長い英数字）を控える
   5. 「Settings」の中にある **チームの住所**（Team domain。`チームの名前.cloudflareaccess.com`）を控える

3. **書きかけの置き場所を作る（KV）**

   ```bash
   npx wrangler kv namespace create DIARY
   ```

   出てきた `id`（32 字の英数字）を控える。「設定ファイルに足すか」と聞かれたら、No と答える（次の手順で、自分で書く）。

4. **設定に書く**。[`editor/worker/wrangler.jsonc`](./editor/worker/wrangler.jsonc) の「ここに…」と書いてある三か所を、控えた値に替える

   | 場所 | 入れる値 |
   |---|---|
   | `kv_namespaces` の `id` | 手順 3 の id |
   | `vars` の `ACCESS_TEAM_DOMAIN` | 手順 2 のチームの住所（`https://` は付けない） |
   | `vars` の `ACCESS_AUD` | 手順 2 の AUD Tag |

   この三つは、知られても困らない値なので、commit してよい。

5. **置く**

   ```bash
   npx wrangler deploy
   ```

   `write.tolpaz.com` の DNS と証明書は、このときに自動で作られる（設定の `routes` に書いてある）。先に同じ名前の DNS レコードを手で作ってあると止まるので、あれば消しておく。

6. **GitHub のトークンを作って、渡す**。GitHub の「Settings」→「Developer settings」→「Personal access tokens」→「Fine-grained tokens」→「Generate new token」
   - Repository access：「Only select repositories」で `T-yao-K/tolpaz-site` だけ
   - Permissions：「Repository permissions」の **Contents** を「Read and write」に（Metadata は自動で Read-only になる）。ほかは要らない
   - Expiration：期限を決める。切れたら、作り直して、下のコマンドをもう一度打つ

   出てきたトークン（`github_pat_…`）を、Worker に渡す。リポジトリにも、設定ファイルにも書かない。

   ```bash
   npx wrangler secret put GITHUB_TOKEN     # 聞かれたら、トークンを貼って Enter
   ```

7. **開く**。スマホやパソコンで `https://write.tolpaz.com/` を開く。Cloudflare の入口が出るので、メールアドレスを入れ、届いた番号を入れる。エディタが出て、一覧に今までの日報が並べば、できている

##### 使うときに知っておくこと

- 「保存」は KV に置くだけで、サイトには出ない。一覧では、その日に「未公開」と付く。「公開」を押すと、`.md` と貼った画像をまとめて一つの commit にして `main` に入れ、KV の書きかけを消す
- 書きかけの続きをパソコンで書くときも、パソコンのブラウザで `write.tolpaz.com` を開く。手元のエディタ（`npm run write`）からは、KV の書きかけは見えない。手元のエディタは、起動のときに GitHub の新しい分を取り込むので、ネットで**公開**した日は手元にも入る
- 二つの端末で同じ日を開いたまま、片方で保存し、もう片方の古い画面から保存すると、「ほかの端末で書き換わっている」と出て、上書きしない。読み込み直すと、保存してある中身が出て、古い画面で書いていた分は「未保存」として残る（「戻す」で保存してある中身に替わる）
- KV は、保存した中身がほかの場所に届くまで、長いと 1 分ほどかかる。スマホで保存してすぐパソコンで開くと、前の中身が出ることがある。少し待って読み込み直す
- 「消した日」には、ネットのエディタで消した日（KV に控えてある）と、手元のエディタで消して push した日（日報に触った新しい 100 個の commit から拾う）が出る。「戻す」は、消す前の `.md` と画像を、書きかけとして戻す
- プレビューは、サイトと同じ HTML を出す（今ある日報を全部通して確かめてある）。違うのは、コードの囲み（```` ``` ````）に色が付かないことだけ
- 画像は、ブラウザの中で縮めてから送る（手元のエディタも同じ）。WebP を書き出せないブラウザ（iPhone の Safari など）では JPEG になる
- 無料の枠で気にすること：KV に書けるのは一日 1000 回まで（「保存」1 回、画像 1 枚ごとに 1 回）。一度の「公開」で送れる新しい画像は 40 枚ほどまで。画像は 1 枚 20MB まで（GIF は縮めないので、ここに当たることがある）
- 「GitHub に断られた」と出たら、トークンの期限が切れている。手順 6 をやり直す

##### エディタを直したあと

ネットのエディタは、置いたときの中身で動いている。`editor/` を直したとき、サイトの見た目（`src/styles/`）や動画の題とリンクの札の控え（`src/data/youtube.json`、`src/data/linkcards.json`）を変えてエディタにも映したいときは、置き直す。

```bash
cd editor/worker
npx wrangler deploy
```

##### 手元で試す

本物の GitHub にも Cloudflare にも触らずに、ネットのエディタを手元で動かせる。

```bash
cd editor/worker
cp .dev.vars.example .dev.vars              # 入口の鍵を見ない設定と、偽物の GitHub の住所（PowerShell では Copy-Item）
node test/fake-github.mjs --seed ../..      # 偽物の GitHub。今の日報を入れて始まる（別の端末で立てておく）
npx wrangler dev                            # http://127.0.0.1:8787/ で開く。KV は .wrangler/ の中の偽物
npm test                                    # 保存と公開、入口の鍵、プレビューがサイトと同じ HTML か、を確かめる
```

- `npm test` は、リポジトリの直下でも `npm install` してあること（プレビューを Astro の変換と比べる）
- 偽物の GitHub に届いた commit は `http://127.0.0.1:8788/__fake/state` で見られる
- `wrangler.jsonc` は `editor/worker/` に置いてある。リポジトリの直下に置くと、Cloudflare Pages がサイトのビルドに使ってしまう
- [`editor/render-web.mjs`](./editor/render-web.mjs)（ネットのプレビュー）は、`astro.config.mjs` の `markdown` と同じ並びを手で書いてある。`markdown` の設定を変えたら、ここも合わせて、`npm test` で確かめる

#### vault の日報を写す

2026-10-03 までの日報は、vault（`ToLpaz-Life/daily/YYYY/MM/YYYY-MM-DD.md`）から写したもの。写すスクリプトは [`scripts/sync-diary.mjs`](./scripts/sync-diary.mjs)。

```bash
node scripts/sync-diary.mjs                                   # サイトにまだない日だけを足す
node scripts/sync-diary.mjs --force --date 2026-10-02         # その日だけ、vault の中身で上書きする
node scripts/sync-diary.mjs --force                           # vault にある日を全部、vault の中身で上書きする
node scripts/sync-diary.mjs D:/vault/daily --attachments D:/vault/attachments   # vault の場所を変える
```

- vault の場所の既定は、このリポジトリの隣の `../ToLpaz-Life/daily`。vault は読むだけで、書き換えない
- **足すだけで、消さない。** サイトに既にある日は触らない。サイトに直接書いた日報（vault にない日）も、手で直した中身も、そのまま残る
- 既にある日を上書きするのは `--force` を付けたときだけ。上書きすると、その日にサイトの側で直した中身は消えるので、`git diff` で確かめてからコミットする。`--date` は何度でも書ける
- 画像は落として WebP に直し（幅 1600px・高さ 2400px まで）、`src/assets/diary/` に置く。元のままだと全部で 420MB を超えるため。落とし済みの画像は落とし直さない
- 落とせなかった画像と動画は本文から外し、日付と URL を `scripts/diary-missing.json` に残す
- 題のすぐ下の要約は本文に入れず、frontmatter の `summary` に入れる。「前回: 日付 題」など日報どうしの参照は、その日の頁へのリンクにする。中身のない見出し（空の「明日以降」など）は外す
- Scrapbox の記法のまま vault に置かれている日（1行目が `YYYY/M/D 題`）は、機械で見出しと段落に直して写す。vault の側で整形し直したら、`--force --date` でその日を写し直す
- 動画（Scrapbox の `.mp4`）は、Scrapbox が外からの取得を断るので落とせない。ブラウザで保存して `public/media/diary/YYYY-MM-DD/<ファイルの id>.mp4` に置き、`--force --date` でその日を写し直すと、本文に埋め込まれる（Cloudflare Pages に置けるのは1ファイル 25MB まで）

## デプロイ

`main` ブランチに push すると、Cloudflare Pages が自動でビルドしてデプロイする。

- Framework preset: `Astro`
- Build command: `npm run build`
- Build output directory: `dist`

PR を作るとプレビューURLも自動生成される。

## ライセンス

このリポジトリ内のコードはオーナーの個人サイト向けで、本文（記事）の著作権はオーナーに帰属する。
