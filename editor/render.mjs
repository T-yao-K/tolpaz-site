// プレビューの変換（手元のエディタ）。サイトが頁を作るときと同じ部品（Astro の Markdown の変換）に、
// astro.config.mjs の markdown の設定をそのまま渡すので、出る HTML は本物の頁の本文と同じになる。
// 足しているのは二つだけ：[[語]] をリンクにすること、画像のパスをエディタから見える場所に替えること（render-parts.mjs）。
// ネットに置いたエディタは、同じ HTML を出す別の組み立て（render-web.mjs）を使う。
import path from "node:path";
import { pathToFileURL } from "node:url";
// astro が中で使っているものを、そのまま借りる（package.json には足していない）
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { remarkTerms, rehypeLocalImages } from "./render-parts.mjs";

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
