// プレビューの変換（ネットに置いたエディタ）。手元のエディタ（render.mjs）は Astro の変換をそのまま借りているが、
// あれは astro.config.mjs と、色を付ける部品（shiki。全部の言語を抱えていて重い）を読むので、Worker には載せない。
// ここでは、Astro が中でやっているのと同じ順に、同じ部品を並べる。astro.config.mjs の markdown を変えたら、ここも合わせる。
// 同じ HTML が出ることは、worker/test/render-same.test.mjs が、今ある日報を全部通して確かめる。
//
// 違うのは一つだけ：コードの囲み（```）に色が付かない。箱と字は、サイトと同じ形で出す。
//
// 部品（unified など）は render.mjs と同じく、astro が中で使っているものをそのまま借りる（package.json には足していない）。
// このファイルを worker/ の外に置いているのはそのため：ここからなら、サイトのビルドと同じ版が読まれる。
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeStringify from "rehype-stringify";
import Slugger from "github-slugger";
import { remarkBreaks } from "../src/plugins/remark-breaks.mjs";
import { createRemarkYoutube, fetchYoutubeMeta } from "../src/plugins/remark-youtube-core.mjs";
import { createRemarkLinkcard } from "../src/plugins/remark-linkcard-core.mjs";
import { remarkTerms, rehypeLocalImages } from "./render-parts.mjs";
import youtube from "../src/data/youtube.json" with { type: "json" };
import linkcards from "../src/data/linkcards.json" with { type: "json" };

// 動画の題は、置いたときの src/data/youtube.json を同梱する。そこにない動画は YouTube に聞いて、
// この Worker が生きている間だけ覚えておく（サイトの控えは、次にサイトをビルドしたときに増える）
const titles = { ...youtube };
const failed = new Map(); // 聞けなかった動画。打つたびに聞き直して待たされないよう、一分は聞かない
const remarkYoutube = createRemarkYoutube({
  load: () => titles,
  async fetchMeta(id) {
    if (Date.now() - (failed.get(id) ?? 0) < 60_000) return undefined;
    const meta = await fetchYoutubeMeta(id);
    if (meta === undefined) failed.set(id, Date.now());
    return meta;
  },
});

// リンクの札も同じ。置いたときの src/data/linkcards.json を同梱し、そこにない URL はその頁を取りに行って、
// この Worker が生きている間だけ覚えておく（取れなかった URL をしばらく取り直さないのは、本体の側でやっている）
const cards = { ...linkcards };
const remarkLinkcard = createRemarkLinkcard({ load: () => cards });

const textOf = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(textOf).join(""));

// コードの囲みを、サイト（shiki の github-dark、wrap: true）が色なしの字を出すときと同じ形にする
function rehypePlainCode() {
  const walk = (node) => {
    node.children?.forEach((pre, i) => {
      const code = pre.children?.[0];
      if (pre.type !== "element" || pre.tagName !== "pre" || pre.children.length !== 1 || code.tagName !== "code") return walk(pre);
      const lang = [code.properties?.className ?? []].flat().join(" ").match(/\blanguage-(\S+)\b/)?.[1] || "plaintext";
      if (lang === "math") return;
      const lines = textOf(code).replace(/(?:\r\n|\r|\n)$/, "").split(/\r\n|\r|\n/);
      const span = (properties, children) => ({ type: "element", tagName: "span", properties, children });
      node.children[i] = {
        type: "element",
        tagName: "pre",
        properties: {
          class: "astro-code github-dark",
          style: "background-color:#24292e;color:#e1e4e8; overflow-x: auto; white-space: pre-wrap; word-wrap: break-word;",
          tabindex: "0",
          dataLanguage: lang,
        },
        children: [
          {
            type: "element",
            tagName: "code",
            properties: {},
            children: lines.flatMap((line, n) => [
              ...(n ? [{ type: "text", value: "\n" }] : []),
              span({ class: "line" }, [span({}, line ? [{ type: "text", value: line }] : [])]),
            ]),
          },
        ],
      };
    });
  };
  return (tree) => walk(tree);
}

// 見出しに id を付ける（Astro の rehypeHeadingIds と同じ決まり）
function rehypeHeadingIds() {
  return (tree) => {
    const slugger = new Slugger();
    const text = (node, parent) => {
      if (node.type === "element" || !parent) return (node.children ?? []).map((c) => text(c, node)).join("");
      if (node.type === "raw" && /^\n?<.*>\n?$/.test(node.value)) return "";
      if (node.type !== "text" && node.type !== "raw") return "";
      return parent.tagName === "code" || parent.tagName === "pre" ? node.value : node.value.replace(/\{/g, "${");
    };
    const walk = (node) => {
      if (node.type === "element" && /^h[0-6]/.test(node.tagName)) {
        node.properties ??= {};
        if (typeof node.properties.id !== "string") node.properties.id = slugger.slug(text(node, null));
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

let processor;
export async function renderMarkdown(body) {
  processor ??= unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkBreaks)
    .use(remarkYoutube)
    .use(remarkLinkcard)
    .use(remarkTerms)
    .use(remarkRehype, { allowDangerousHtml: true, passThrough: [] })
    .use(rehypePlainCode)
    .use(rehypeLocalImages)
    .use(rehypeHeadingIds)
    .use(rehypeRaw)
    .use(rehypeStringify, { allowDangerousHtml: true });
  return String((await processor.process(body)).value);
}
