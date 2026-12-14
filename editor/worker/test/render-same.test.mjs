// ネットのプレビュー（../../render-web.mjs）が、手元のプレビュー（../../render.mjs。サイトと同じ Astro の変換）と
// 同じ HTML を出すことを確かめる。今ある日報を全部と、日報にまだ出てこない書き方の見本を通す。
// リポジトリの直下でも npm install してあること（Astro を使う）。動画の題は src/data/youtube.json、リンクの札は src/data/linkcards.json にあるものだけを使う
// （控えにない URL を見本に書くと、その頁を取りに行って、控えに足してしまう）。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRenderer } from "../../render.mjs";
import { parseEntry } from "../../entry.mjs";
import { renderMarkdown } from "../../render-web.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const local = await createRenderer(repo);

test("今ある日報は、どれも同じ HTML になる", async () => {
  const dir = path.join(repo, "src/content/diary");
  const names = (await fs.readdir(dir)).filter((n) => n.endsWith(".md"));
  assert.ok(names.length > 0);
  for (const name of names) {
    const { body } = parseEntry(await fs.readFile(path.join(dir, name), "utf8"));
    assert.equal(await renderMarkdown(body), await local(body), name);
  }
});

const SAMPLES = {
  "見出しと id": "## いろいろ\n\n### APEXやった\n\n#### 小見出し `code` {a}\n\n## いろいろ\n\n# 題 <b>太</b>",
  "文字と並び": "**太字** と ~~消す~~ と `コード`\n\n- 項目\n  - 入れ子\n- [ ] やること\n- [x] やった\n\n1. 一\n2. 二\n\n> 引用\n> 二行目\n\n---",
  "改行": "一行目\n二行目\n三行目\n\n次の段落",
  "リンク": "[[XR Kaigi]] と [[ 空白つき ]] と [文字](https://example.com/) と <__GONE__> と __GONE__\n\n[[語]]の中の[リンク [[入れ子]]](https://example.com/)",
  "画像": "![](../../assets/diary/2026-12-14/0123456789ab.webp)\n\n![説明](https://example.com/a.png)",
  "表と脚注": "| 左 | 右 |\n|---|---:|\n| 1 | 2 |\n\n脚注つき[^1]\n\n[^1]: 脚注の中身",
  "HTML": '<details><summary>たたむ</summary>\n\n中身 **太字**\n\n</details>\n\n<video src="/media/diary/2026-12-14/a.mp4" controls></video>\n\n文の中の <span class="x">span</span> と <!-- コメント -->',
  "YouTube": "見た\nhttps://www.youtube.com/watch?v=__ID__\n感想\n\n文の途中の https://youtu.be/__ID__ も\n\n[自分の言葉](https://youtu.be/__ID__)",
  "リンクの札": "読んだ\n__URL__\n感想\n<__TEXT__>\n\n文の途中の __URL__ も\n\n[自分の言葉](__URL__)\n\n- __URL__\n- 項目の中の __TEXT__\n\n札にしない\n__GONE__",
  "コードの囲み（種類なし）": "```\nconst a = 1;\n\n  <b>字のまま</b> & {x}\n```\n\n    字下げのコード",
  "引用符など": "\"quote\" 'single' ... -- --- (c)",
};

test("日報にまだ出てこない書き方も、同じ HTML になる", async () => {
  const cached = Object.keys(JSON.parse(await fs.readFile(path.join(repo, "src/data/youtube.json"), "utf8")));
  assert.ok(cached.length > 0);
  // 画像のある札、文字だけの札、札にしない URL（null）を、控えから一つずつ
  const cards = Object.entries(JSON.parse(await fs.readFile(path.join(repo, "src/data/linkcards.json"), "utf8")));
  const withImage = cards.find(([, m]) => m?.image)?.[0];
  const textOnly = cards.find(([, m]) => m && !m.image)?.[0];
  const gone = cards.find(([, m]) => m === null)?.[0];
  assert.ok(withImage && textOnly && gone);
  for (const [name, text] of Object.entries(SAMPLES)) {
    const body = text.replaceAll("__ID__", cached[0]).replaceAll("__URL__", withImage).replaceAll("__TEXT__", textOnly).replaceAll("__GONE__", gone);
    assert.equal(await renderMarkdown(body), await local(body), name);
  }
  const html = await renderMarkdown(SAMPLES["リンクの札"].replaceAll("__URL__", withImage).replaceAll("__TEXT__", textOnly).replaceAll("__GONE__", gone));
  assert.equal(html.match(/<a class="lc"/g)?.length, 3); // 行だけの URL が三つ。文の途中、[文字](URL)、null は札にならない
});

test("コードの囲みは、色が付かないだけで、箱と字は同じ", async () => {
  const body = "```js\nconst a = 1; // <b>\n\nconsole.log(`${a}`);\n```";
  const plain = (html) => html.replace(/<\/?span[^>]*>/g, "");
  const web = await renderMarkdown(body);
  assert.equal(plain(web), plain(await local(body)));
  assert.match(web, /^<pre class="astro-code github-dark" style="[^"]*" tabindex="0" data-language="js"><code><span class="line"><span>const a = 1; \/\/ &#x3C;b><\/span><\/span>\n<span class="line"><span><\/span><\/span>\n/);
});
