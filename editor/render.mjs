// プレビューの変換。サイトが頁を作るときと同じ部品（Astro の Markdown の変換）に、
// astro.config.mjs の markdown の設定をそのまま渡すので、出る HTML は本物の頁の本文と同じになる。
// 足しているのは二つだけ：[[語]] をリンクにすること、画像のパスをエディタから見える場所に替えること。
import path from "node:path";
import { pathToFileURL } from "node:url";
// astro が中で使っているものを、そのまま借りる（package.json には足していない）
import { createMarkdownProcessor } from "@astrojs/markdown-remark";

export const termHref = (term) => `/diary/t/${encodeURIComponent(term)}/`;

// [[語]] をリンクにする。サイトの側に同じ変換が入ったら、ここは外す
function remarkTerms() {
  const walk = (node) => {
    if (!node.children || node.type === "link") return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== "text" || !child.value.includes("[[")) {
        walk(child);
        return [child];
      }
      const out = [];
      let last = 0;
      for (const m of child.value.matchAll(/\[\[([^\[\]\n]+)\]\]/g)) {
        const term = m[1].trim();
        if (!term) continue;
        if (m.index > last) out.push({ type: "text", value: child.value.slice(last, m.index) });
        out.push({
          type: "link",
          url: termHref(term),
          data: { hProperties: { className: ["d-term"] } },
          children: [{ type: "text", value: term }],
        });
        last = m.index + m[0].length;
      }
      if (last < child.value.length) out.push({ type: "text", value: child.value.slice(last) });
      return out;
    });
  };
  return (tree) => walk(tree);
}

// 本文の画像は ../../assets/diary/… と書いてある。エディタのサーバーは /assets/diary/… で出す
function rehypeLocalImages() {
  const walk = (node) => {
    const src = node.properties?.src;
    if (typeof src === "string" && src.startsWith("../../assets/diary/")) node.properties.src = src.slice("../..".length);
    node.children?.forEach(walk);
  };
  return (tree) => walk(tree);
}

export async function createRenderer(repo) {
  let site = {};
  try {
    site = (await import(pathToFileURL(path.join(repo, "astro.config.mjs")).href)).default?.markdown ?? {};
  } catch (e) {
    console.warn(`astro.config.mjs を読めなかった。プレビューは Astro の既定の変換で出す: ${e.message}`);
  }
  const processor = await createMarkdownProcessor({
    ...site,
    remarkPlugins: [...(site.remarkPlugins ?? []), remarkTerms],
    rehypePlugins: [...(site.rehypePlugins ?? []), rehypeLocalImages],
  });
  return async (body) => (await processor.render(body)).code;
}
