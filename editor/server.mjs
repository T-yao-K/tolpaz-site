#!/usr/bin/env node
// 日報を書いて公開するための、手元のエディタ。AI も外のサービスも使わない。
//
//   npm run write        立ち上げて、ブラウザで開く
//   npm run write:try    同じ。ただし「公開」は commit までで、push しない（試すとき用）
//
//   node editor/server.mjs [--no-push] [--no-open] [--port 4400]
//   環境変数 DIARY_NO_PUSH=1 でも push を止められる
//
// ここは手元の受け口だけ。API の中身は api.mjs（ネットに置いた Worker と同じもの）、ファイルと git に触るのは store-local.mjs、
// frontmatter の読み書きは entry.mjs、プレビューの変換は render.mjs。画像は画面の側（public/shrink.js）で縮めてから届く。
// ネットに置くときの受け口は worker/worker.mjs（README の「エディタをネットに置くとき」）。

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createApi } from "./api.mjs";
import { createLocalStore } from "./store-local.mjs";
import { createRenderer } from "./render.mjs";
import { siteVars } from "./site-css.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const args = process.argv.slice(2);
const noPush = args.includes("--no-push") || process.env.DIARY_NO_PUSH === "1";
const noOpen = args.includes("--no-open");
const portArg = args.includes("--port") ? Number(args[args.indexOf("--port") + 1]) : Number(process.env.PORT);
let port = Number.isInteger(portArg) && portArg > 0 ? portArg : 4400;

const store = createLocalStore({ repo, push: !noPush });
const api = createApi({ store, render: await createRenderer(repo) });

// ネットのエディタで公開した分を、始める前に取り込む。できなくても、そのまま始める
const synced = await store.sync();
if (!synced.ok) console.warn(`GitHub の新しい分を取り込めなかった（ネットで書いた日が、まだ手元にないかもしれない）: ${synced.message}`);
else if (synced.changed) console.log("GitHub の新しい分を取り込んだ");

// ---------- サイトの見た目を借りる ----------
// プレビューは src/styles/diary.css をそのまま使う。色と書体は site.css と portfolio.css から抜き出す（site-css.mjs）
async function siteVarsCss() {
  const read = (name) => fs.readFile(path.join(repo, "src", "styles", name), "utf8").catch(() => "");
  return siteVars(...(await Promise.all([read("site.css"), read("portfolio.css")])));
}

// ---------- 受け口 ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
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

// 受け取る中身の上限（画像は縮めてから届くが、GIF は元のまま来る）。越えたら null
const MAX_BODY = 60e6;
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) return null;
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
  const reading = req.method === "GET" || req.method === "HEAD";

  // API（api.mjs）。Node の req を、Worker と同じ Request にして渡す
  const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, [v].flat().join(", ")]));
  const body = reading ? undefined : await readBody(req);
  if (body === null) return send(res, 400, JSON.stringify({ error: "大きすぎる" }));
  const response = await api(new Request(url, { method: req.method, headers, body }));
  if (response) {
    res.writeHead(response.status, Object.fromEntries(response.headers));
    return res.end(Buffer.from(await response.arrayBuffer()));
  }

  if (req.method === "GET") {
    const p = decodeURIComponent(url.pathname);
    if (p === "/site/vars.css") return send(res, 200, await siteVarsCss(), MIME[".css"]);
    if (p === "/site/diary.css") return (await sendFile(res, path.join(repo, "src", "styles", "diary.css"))) || send(res, 404, "");
    // 画面の部品。なければサイトの public/（favicon、本文に埋めた動画）を見る
    const rel = path.normalize(p === "/" ? "index.html" : p.slice(1));
    if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
      for (const base of [path.join(here, "public"), path.join(repo, "public")]) {
        if (await sendFile(res, path.join(base, rel))) return;
      }
    }
  }
  send(res, 404, "not found", "text/plain");
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error(e);
    if (!res.headersSent) send(res, 500, JSON.stringify({ error: `うまくいかなかった: ${e.message}` }));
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
