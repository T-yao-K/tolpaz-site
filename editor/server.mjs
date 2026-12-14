#!/usr/bin/env node
// 日報を書いて公開するための、手元のエディタ。AI も外のサービスも使わない。
//
//   npm run write        立ち上げて、ブラウザで開く
//   npm run write:try    同じ。ただし「公開」は commit までで、push しない（試すとき用）
//
//   node editor/server.mjs [--no-push] [--no-open] [--port 4400]
//   環境変数 DIARY_NO_PUSH=1 でも push を止められる
//
// ここは画面と API の受け口だけ。ファイルと git に触るのは store-local.mjs、
// frontmatter の読み書きは entry.mjs、画像を縮めるのは image.mjs、プレビューの変換は render.mjs。

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createLocalStore, UserError } from "./store-local.mjs";
import { isDate } from "./entry.mjs";
import { shrink } from "./image.mjs";
import { createRenderer } from "./render.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const args = process.argv.slice(2);
const noPush = args.includes("--no-push") || process.env.DIARY_NO_PUSH === "1";
const noOpen = args.includes("--no-open");
const portArg = args.includes("--port") ? Number(args[args.indexOf("--port") + 1]) : Number(process.env.PORT);
let port = Number.isInteger(portArg) && portArg > 0 ? portArg : 4400;

// ネットに置くときは、ここを GitHub の API に書く store に替える（README の「エディタをネットに置くとき」）
const store = createLocalStore({ repo, push: !noPush });
const render = await createRenderer(repo);

// ---------- サイトの見た目を借りる ----------
// プレビューは src/styles/diary.css をそのまま使う。色と書体は site.css の @theme と :root、
// portfolio.css の :root から抜き出す（写しを持たないので、サイトの色を変えればここも変わる）。
async function siteVars() {
  const read = (name) => fs.readFile(path.join(repo, "src", "styles", name), "utf8").catch(() => "");
  const [site, portfolio] = await Promise.all([read("site.css"), read("portfolio.css")]);
  const pick = (css, re, wrap = (s) => s) => {
    const m = css.match(re);
    if (!m) console.warn(`サイトの CSS から ${re} を見つけられなかった。エディタの色が抜ける`);
    return m ? wrap(m[0]) : "";
  };
  return [
    pick(site, /@theme\s*\{[^}]*\}/, (s) => s.replace(/@theme/, ":root")),
    pick(site, /^:root\s*\{[^}]*\}/m),
    pick(portfolio, /^:root\s*\{[^}]*\}/m),
    pick(site, /^\.num\s*\{[^}]*\}/m),
    pick(portfolio, /^\.yagasuri\s*\{[^}]*\}/m),
  ].join("\n");
}

// ---------- 受け口 ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const send = (res, status, body, type = "application/json; charset=utf-8") => {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
};
const json = (res, data, status = 200) => send(res, status, JSON.stringify(data));

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new UserError("大きすぎる");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

async function sendFile(res, file) {
  const type = MIME[path.extname(file).toLowerCase()];
  const body = type && (await fs.readFile(file).catch(() => null));
  if (!body) return false;
  send(res, 200, body, type);
  return true;
}

// 手元の別の頁（ブラウザで開いているよそのサイト）から、勝手に保存や公開を叩かれないようにする
function allowed(req) {
  const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
  if (!hosts.includes(req.headers.host)) return false;
  if (req.method === "GET") return true;
  const origin = req.headers.origin;
  return !origin || hosts.some((h) => origin === `http://${h}`);
}

async function handle(req, res) {
  if (!allowed(req)) return send(res, 403, "forbidden", "text/plain");
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = decodeURIComponent(url.pathname);
  const m = (re) => p.match(re);
  let hit;

  if (req.method === "GET") {
    if (p === "/api/info") return json(res, await store.info());
    if (p === "/api/list") return json(res, await store.list());
    if (p === "/api/terms") return json(res, await store.terms());
    if (p === "/api/removed") return json(res, await store.removed());
    if ((hit = m(/^\/api\/entry\/([\d-]+)$/)) && isDate(hit[1])) return json(res, await store.read(hit[1]));
    if (p === "/site/vars.css") return send(res, 200, await siteVars(), MIME[".css"]);
    if (p === "/site/diary.css") return (await sendFile(res, path.join(repo, "src", "styles", "diary.css"))) || send(res, 404, "");
    if ((hit = m(/^\/assets\/diary\/([\d-]+)\/([A-Za-z0-9_-][A-Za-z0-9_.-]*)$/)) && isDate(hit[1])) {
      const body = await store.readImage(hit[1], hit[2]);
      return body ? send(res, 200, body, MIME[path.extname(hit[2]).toLowerCase()] ?? "application/octet-stream") : send(res, 404, "");
    }
    // 画面の部品。なければサイトの public/（favicon、本文に埋めた動画）を見る
    const rel = path.normalize(p === "/" ? "index.html" : p.slice(1));
    if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
      for (const base of [path.join(here, "public"), path.join(repo, "public")]) {
        if (await sendFile(res, path.join(base, rel))) return;
      }
    }
    return send(res, 404, "not found", "text/plain");
  }

  if (req.method === "DELETE" && (hit = m(/^\/api\/entry\/([\d-]+)$/)) && isDate(hit[1])) {
    return json(res, await store.remove(hit[1]));
  }
  if (req.method === "PUT" && (hit = m(/^\/api\/entry\/([\d-]+)$/)) && isDate(hit[1])) {
    return json(res, await store.save(hit[1], JSON.parse(await readBody(req, 5e6))));
  }
  if (req.method === "POST") {
    if (p === "/api/preview") {
      const { body } = JSON.parse(await readBody(req, 5e6));
      return json(res, { html: await render(String(body ?? "")) });
    }
    if ((hit = m(/^\/api\/image\/([\d-]+)$/)) && isDate(hit[1])) {
      const input = await readBody(req, 60e6);
      const shrunk = await shrink(input).catch(() => {
        throw new UserError("画像として読めなかった");
      });
      // 名前は元の中身から作る。同じ画像をもう一度入れても、ファイルは増えない
      const name = `${crypto.createHash("sha1").update(input).digest("hex").slice(0, 12)}.${shrunk.ext}`;
      return json(res, { markdown: `![](${await store.putImage(hit[1], name, shrunk.bytes)})` });
    }
    if ((hit = m(/^\/api\/restore\/([\d-]+)$/)) && isDate(hit[1])) {
      return json(res, await store.restore(hit[1]));
    }
    if ((hit = m(/^\/api\/publish\/([\d-]+)$/)) && isDate(hit[1])) {
      if ((await store.read(hit[1])).draft) throw new UserError("下書きを外すと公開できる");
      return json(res, await store.publish(hit[1]));
    }
  }
  send(res, 404, "not found", "text/plain");
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    if (!(e instanceof UserError)) console.error(e);
    if (!res.headersSent) json(res, { error: e instanceof UserError ? e.message : `うまくいかなかった: ${e.message}` }, e instanceof UserError ? 400 : 500);
    else res.end();
  });
});

// 手元の機械からだけ開ける
const listen = () => server.listen(port, "127.0.0.1");
let tries = 0;
server.on("error", (e) => {
  if (e.code === "EADDRINUSE" && tries++ < 20) {
    port++;
    listen();
  } else {
    console.error(e.message);
    process.exit(1);
  }
});
server.on("listening", () => {
  const url = `http://localhost:${port}/`;
  console.log(`日報のエディタ: ${url}`);
  console.log(noPush ? "「公開」は commit まで。push はしない" : "「公開」は commit して push する");
  console.log("止めるときは Ctrl+C");
  if (noOpen) return;
  const [cmd, cmdArgs] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(cmd, cmdArgs, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
});
listen();
