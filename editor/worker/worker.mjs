// 日報のエディタを、ネットに置くときの受け口（Cloudflare Worker）。手元の受け口は ../server.mjs。
// 画面（../public/）と API（../api.mjs）は手元と同じもの。違うのは三つ：
//   入口の鍵       Cloudflare Access の札を確かめる（access.mjs）
//   保存と公開     KV と GitHub の API（../store-github.mjs）
//   プレビュー     Worker に載る組み立て（../render-web.mjs）
// 置き方は README の「エディタをネットに置くとき」。
import { createApi } from "../api.mjs";
import { createGithubStore } from "../store-github.mjs";
import { siteVars } from "../site-css.mjs";
import { allowed } from "./access.mjs";
import { renderMarkdown } from "../render-web.mjs";
// サイトの見た目は、置いたときのものを同梱する（wrangler.jsonc の rules で、.css を字として読む）
import siteCss from "../../src/styles/site.css";
import portfolioCss from "../../src/styles/portfolio.css";
import diaryCss from "../../src/styles/diary.css";

// 画面にないもの（favicon、本文に埋めた動画）は、公開してあるサイトのものを出す
const SITE = "https://tolpaz.com";

const text = (body, status, type = "text/plain; charset=utf-8") =>
  new Response(body, { status, headers: { "content-type": type, "cache-control": "no-store" } });

export default {
  async fetch(request, env) {
    if (!(await allowed(request, env))) return text("forbidden", 403);
    const url = new URL(request.url);
    const reading = request.method === "GET" || request.method === "HEAD";
    // よその頁から、勝手に保存や公開を叩かれないようにする
    const origin = request.headers.get("origin");
    if (!reading && origin && origin !== url.origin) return text("forbidden", 403);

    const api = createApi({
      store: createGithubStore({
        kv: env.DIARY,
        token: env.GITHUB_TOKEN,
        repo: env.GITHUB_REPO,
        branch: env.GITHUB_BRANCH || "main",
        api: env.GITHUB_API || "https://api.github.com",
      }),
      render: renderMarkdown,
      maxImage: 20e6, // KV に置けるのは一つ 25MB まで
      imageCache: "private, max-age=3600",
    });
    const res = await api(request);
    if (res) return res;
    if (!reading) return text("not found", 404);

    if (url.pathname === "/site/vars.css") return text(siteVars(siteCss, portfolioCss), 200, "text/css; charset=utf-8");
    if (url.pathname === "/site/diary.css") return text(diaryCss, 200, "text/css; charset=utf-8");
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
    // サイトは、ない頁にも HTML を返す。絵や動画として返ってきたものだけを出す
    if (/\.(svg|ico|png|jpe?g|webp|gif|mp4|webm)$/i.test(url.pathname)) {
      const res = await fetch(new URL(url.pathname, SITE));
      if (res.ok && !res.headers.get("content-type")?.startsWith("text/html")) return res;
    }
    return text("not found", 404);
  },
};
