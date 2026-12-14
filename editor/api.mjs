// 画面が叩く API。手元のサーバー（server.mjs）と、ネットに置いた Worker（worker/worker.mjs）の両方が、ここを通す。
// 保存先の違いは store（store-local.mjs / store-github.mjs）が、プレビューの変換の違いは render が持つ。
// Node にも Cloudflare にも寄らない書き方（Request を受けて Response を返す）にしてある。

import { UserError } from "./errors.mjs";
import { isDate } from "./entry.mjs";

const IMAGE_TYPE = { webp: "image/webp", gif: "image/gif", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", svg: "image/svg+xml" };

// 画像は、画面の側（public/shrink.js）で縮めてから届く。名前は「元の中身の sha1 の頭 12 字.種類」。
// 中身の頭を見て、名前の種類と合っているものだけを受け取る
const IMAGE_NAME = /^[0-9a-f]{12}\.(webp|gif|jpg)$/;
function looksLike(ext, bytes) {
  const b = new Uint8Array(bytes.slice(0, 12));
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (ext === "webp") return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
  if (ext === "gif") return ascii(0, 4) === "GIF8";
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

/**
 * store      保存と公開（store-local.mjs の頭に書いてある形）
 * render     本文（Markdown）を HTML にする
 * maxImage   受け取る画像の大きさの上限（バイト）
 * imageCache 画像を返すときの cache-control
 * 返すのは (Request) → Response。ここの受け口でなければ null
 */
export function createApi({ store, render, maxImage = 60e6, imageCache = "no-store" }) {
  const send = (body, status, type, cache = "no-store") => new Response(body, { status, headers: { "content-type": type, "cache-control": cache } });
  const json = (data, status = 200) => send(JSON.stringify(data), status, "application/json; charset=utf-8");
  const bytesOf = async (request, limit) => {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > limit) throw new UserError("大きすぎる");
    return buf;
  };
  const jsonOf = async (request) => JSON.parse(new TextDecoder().decode(await bytesOf(request, 5e6)));

  async function route(request) {
    const p = decodeURIComponent(new URL(request.url).pathname);
    const method = request.method;
    const day = (re) => {
      const m = p.match(re);
      return m && isDate(m[1]) ? m : null;
    };
    let hit;

    if (method === "GET") {
      if (p === "/api/info") return json(await store.info());
      if (p === "/api/list") return json(await store.list());
      if (p === "/api/terms") return json(await store.terms());
      if (p === "/api/removed") return json(await store.removed());
      if ((hit = day(/^\/api\/entry\/([\d-]+)$/))) return json(await store.read(hit[1]));
      if ((hit = day(/^\/assets\/diary\/([\d-]+)\/([A-Za-z0-9_-][A-Za-z0-9_.-]*)$/))) {
        const body = await store.readImage(hit[1], hit[2]);
        const type = IMAGE_TYPE[hit[2].split(".").pop().toLowerCase()] ?? "application/octet-stream";
        return body ? send(body, 200, type, imageCache) : send("", 404, "text/plain");
      }
      return null;
    }

    if (method === "DELETE" && (hit = day(/^\/api\/entry\/([\d-]+)$/))) return json(await store.remove(hit[1]));
    if (method === "PUT" && (hit = day(/^\/api\/entry\/([\d-]+)$/))) return json(await store.save(hit[1], await jsonOf(request)));
    if (method === "PUT" && (hit = day(/^\/api\/image\/([\d-]+)\/([^/]+)$/))) {
      const name = hit[2];
      const bytes = await bytesOf(request, maxImage);
      if (!IMAGE_NAME.test(name) || !looksLike(name.split(".").pop(), bytes)) throw new UserError("画像として読めなかった");
      return json({ markdown: `![](${await store.putImage(hit[1], name, new Uint8Array(bytes))})` });
    }
    if (method === "POST") {
      if (p === "/api/preview") {
        const { body } = await jsonOf(request);
        return json({ html: await render(String(body ?? "")) });
      }
      if ((hit = day(/^\/api\/restore\/([\d-]+)$/))) return json(await store.restore(hit[1]));
      if ((hit = day(/^\/api\/publish\/([\d-]+)$/))) {
        if ((await store.read(hit[1])).draft) throw new UserError("下書きを外すと公開できる");
        return json(await store.publish(hit[1]));
      }
    }
    return null;
  }

  return async (request) => {
    try {
      return await route(request);
    } catch (e) {
      const mine = e instanceof UserError;
      if (!mine) console.error(e);
      return json({ error: mine ? e.message : `うまくいかなかった: ${e.message}` }, mine ? 400 : 500);
    }
  };
}
