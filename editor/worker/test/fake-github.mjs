// 試験のための、偽物の GitHub。エディタ（../../store-github.mjs）が使う API だけを、メモリの中で真似る。
// 本物の GitHub には何も送らない。止めれば、中身は消える。
//
//   node test/fake-github.mjs [--port 8788] [--seed <リポジトリの場所>]
//
//   --seed を付けると、そのリポジトリの今の日報（src/content/diary、src/assets/diary、src/data/diary-terms.json）を
//   最初の commit として入れる。付けなければ、空のリポジトリから始まる。
//   確かめるための口：GET /__fake/state（先頭からの commit と、それぞれが変えたファイル）、GET /__fake/log（受けたリクエスト）
//
// 試験の中からは createFakeGithub() を直に使う（handle が fetch の代わりになる）。

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sha1 = (...parts) => {
  const h = crypto.createHash("sha1");
  for (const p of parts) h.update(p);
  return h.digest("hex");
};
export const gitBlobSha = (bytes) => sha1(`blob ${bytes.length}\0`, bytes);

export function createFakeGithub({ repo = "T-yao-K/tolpaz-site", branch = "main", token = "fake-token" } = {}) {
  const blobs = new Map(); // sha → Buffer
  const trees = new Map(); // sha → Map(パス → blob の sha)
  const commits = new Map(); // sha → { tree, parents, message, n }
  const refs = new Map(); // ブランチ → commit の sha
  const log = []; // 受けたリクエスト（"GET /repos/…"）
  let counter = 0;

  const putBlob = (bytes) => {
    const sha = gitBlobSha(bytes);
    blobs.set(sha, bytes);
    return sha;
  };
  const putTree = (files) => {
    const sha = sha1(JSON.stringify([...files].sort(([a], [b]) => (a < b ? -1 : 1))));
    trees.set(sha, new Map(files));
    return sha;
  };
  const putCommit = (tree, parents, message) => {
    const n = ++counter;
    const sha = sha1(JSON.stringify({ tree, parents, message, n }));
    commits.set(sha, { tree, parents, message, n });
    return sha;
  };
  const filesAt = (ref) => {
    const c = commits.get(refs.get(ref) ?? ref);
    return c ? trees.get(c.tree) : (trees.get(ref) ?? null);
  };
  const isAncestor = (old, sha) => {
    const todo = [sha];
    const seen = new Set();
    while (todo.length) {
      const s = todo.pop();
      if (s === old) return true;
      if (seen.has(s)) continue;
      seen.add(s);
      todo.push(...(commits.get(s)?.parents ?? []));
    }
    return false;
  };
  // 親（一つ目）と比べて、変わったファイル
  const changes = (sha) => {
    const c = commits.get(sha);
    const now = trees.get(c.tree);
    const before = c.parents[0] ? trees.get(commits.get(c.parents[0]).tree) : new Map();
    const out = [];
    for (const [p, s] of now) if (before.get(p) !== s) out.push({ filename: p, status: before.has(p) ? "modified" : "added" });
    for (const p of before.keys()) if (!now.has(p)) out.push({ filename: p, status: "removed" });
    return out.sort((a, b) => (a.filename < b.filename ? -1 : 1));
  };
  // 先頭から辿れる commit を、新しい順に
  const history = (ref) => {
    const seen = new Map();
    const todo = [refs.get(ref) ?? ref];
    while (todo.length) {
      const s = todo.pop();
      if (!commits.has(s) || seen.has(s)) continue;
      seen.set(s, commits.get(s));
      todo.push(...commits.get(s).parents);
    }
    return [...seen].sort(([, a], [, b]) => b.n - a.n).map(([sha]) => sha);
  };

  // 試験が、外からの push を真似るときにも使う。files は { パス: 中身（字か Buffer）。null なら消す }
  function push(message, files) {
    const head = refs.get(branch);
    const next = new Map(head ? trees.get(commits.get(head).tree) : []);
    for (const [p, body] of Object.entries(files)) {
      if (body === null) next.delete(p);
      else next.set(p, putBlob(Buffer.from(body)));
    }
    const sha = putCommit(putTree(next), head ? [head] : [], message);
    refs.set(branch, sha);
    return sha;
  }

  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8" } });
  const fail = (status, message) => json({ message, status: String(status) }, status);

  // fetch と同じ呼び方（(url, init) でも (Request) でも）で受ける
  async function handle(input, init) {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    const p = decodeURIComponent(url.pathname);
    const method = request.method;
    log.push(`${method} ${p}${url.search}`);

    if (p === "/__fake/log") return json(log);
    if (p === "/__fake/state") {
      return json({
        head: refs.get(branch) ?? null,
        commits: history(branch).map((sha) => ({ sha, message: commits.get(sha).message, parents: commits.get(sha).parents, files: changes(sha) })),
      });
    }

    // 本物と同じところで断る：名乗らない相手、トークンのない相手
    if (!request.headers.get("user-agent")) return fail(403, "Request forbidden by administrative rules. Please make sure your request has a User-Agent header");
    if (request.headers.get("authorization") !== `Bearer ${token}`) return fail(401, "Bad credentials");

    const body = method === "GET" ? null : await request.json();

    if (method === "POST" && p === "/graphql") {
      const data = {};
      for (const m of body.query.matchAll(/(\w+):\s*object\(oid:\s*"([0-9a-f]{40})"\)/g)) {
        const bytes = blobs.get(m[2]);
        data[m[1]] = bytes ? { text: bytes.toString("utf8") } : null;
      }
      if (`${body.variables?.owner}/${body.variables?.name}` !== repo) return json({ data: { repository: null }, errors: [{ message: "Could not resolve to a Repository" }] });
      return json({ data: { repository: data } });
    }

    const base = `/repos/${repo}`;
    if (!p.startsWith(`${base}/`)) return fail(404, "Not Found");
    const rest = p.slice(base.length);
    let m;

    if (method === "GET" && (m = rest.match(/^\/git\/ref\/heads\/(.+)$/))) {
      const sha = refs.get(m[1]);
      return sha ? json({ ref: `refs/heads/${m[1]}`, object: { sha, type: "commit" } }) : fail(404, "Not Found");
    }
    if (method === "GET" && (m = rest.match(/^\/git\/commits\/([0-9a-f]{40})$/))) {
      const c = commits.get(m[1]);
      return c ? json({ sha: m[1], message: c.message, tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })) }) : fail(404, "Not Found");
    }
    if (method === "GET" && (m = rest.match(/^\/git\/trees\/([^/]+)$/))) {
      const files = filesAt(m[1]);
      if (!files) return fail(404, "Not Found");
      const dirs = new Set();
      for (const file of files.keys()) for (let i = file.indexOf("/"); i > 0; i = file.indexOf("/", i + 1)) dirs.add(file.slice(0, i));
      const tree = [
        ...[...dirs].map((d) => ({ path: d, mode: "040000", type: "tree", sha: sha1(`dir ${d}`) })),
        ...[...files].map(([file, sha]) => ({ path: file, mode: "100644", type: "blob", sha, size: blobs.get(sha).length })),
      ].sort((a, b) => (a.path < b.path ? -1 : 1));
      // 本物も、ブランチの名前で聞くと、sha には commit の名前が入って返る
      return json({ sha: refs.get(m[1]) ?? m[1], tree, truncated: false });
    }
    if (method === "GET" && (m = rest.match(/^\/contents\/(.+)$/))) {
      const sha = filesAt(url.searchParams.get("ref") ?? branch)?.get(m[1]);
      if (!sha) return fail(404, "Not Found");
      if (!request.headers.get("accept")?.includes("raw")) return json({ path: m[1], sha, encoding: "base64", content: blobs.get(sha).toString("base64") });
      return new Response(blobs.get(sha), { headers: { "content-type": "application/vnd.github.raw+json; charset=utf-8", etag: `"${sha}"` } });
    }
    if (method === "GET" && rest === "/commits") {
      const prefix = url.searchParams.get("path") ?? "";
      const under = (f) => !prefix || f.filename === prefix || f.filename.startsWith(`${prefix}/`);
      const rows = history(url.searchParams.get("sha") ?? branch)
        .filter((sha) => changes(sha).some(under))
        .slice(0, Number(url.searchParams.get("per_page") ?? 30))
        .map((sha) => ({ sha, commit: { message: commits.get(sha).message }, parents: commits.get(sha).parents.map((s) => ({ sha: s })) }));
      return json(rows);
    }
    if (method === "GET" && (m = rest.match(/^\/commits\/([0-9a-f]{40})$/))) {
      const c = commits.get(m[1]);
      if (!c) return fail(404, "Not Found");
      return json({ sha: m[1], commit: { message: c.message }, parents: c.parents.map((sha) => ({ sha })), files: changes(m[1]).slice(0, 300) });
    }
    if (method === "POST" && rest === "/git/blobs") {
      if (body.encoding !== "base64" && body.encoding !== "utf-8") return fail(422, "encoding must be base64 or utf-8");
      return json({ sha: putBlob(Buffer.from(body.content, body.encoding === "base64" ? "base64" : "utf8")) }, 201);
    }
    if (method === "POST" && rest === "/git/trees") {
      const baseTree = body.base_tree ? trees.get(body.base_tree) : new Map();
      if (!baseTree) return fail(404, "Not Found"); // base_tree は、木の sha でなければいけない
      const next = new Map(baseTree);
      for (const e of body.tree) {
        if (e.mode !== "100644" || e.type !== "blob") return fail(422, "この偽物は、ふつうのファイルしか扱わない");
        if (e.sha === null) {
          if (!next.delete(e.path)) return fail(422, "GitRPC::BadObjectState");
        } else if (typeof e.content === "string") next.set(e.path, putBlob(Buffer.from(e.content, "utf8")));
        else if (blobs.has(e.sha)) next.set(e.path, e.sha);
        else return fail(422, "tree.sha is not a valid blob");
      }
      return json({ sha: putTree(next) }, 201);
    }
    if (method === "POST" && rest === "/git/commits") {
      if (!trees.has(body.tree) || !body.parents.every((s) => commits.has(s))) return fail(422, "Tree SHA or parent does not exist");
      return json({ sha: putCommit(body.tree, body.parents, body.message) }, 201);
    }
    if (method === "PATCH" && (m = rest.match(/^\/git\/refs\/heads\/(.+)$/))) {
      const cur = refs.get(m[1]);
      if (!cur) return fail(422, "Reference does not exist");
      if (!commits.has(body.sha)) return fail(422, "Object does not exist");
      if (!body.force && !isAncestor(cur, body.sha)) return fail(422, "Update is not a fast forward");
      refs.set(m[1], body.sha);
      return json({ ref: `refs/heads/${m[1]}`, object: { sha: body.sha, type: "commit" } });
    }
    return fail(404, "Not Found");
  }

  return {
    handle,
    push,
    log,
    head: () => refs.get(branch) ?? null,
    // そのブランチ（か commit）にあるファイル。パス → Buffer
    files: (ref = branch) => new Map([...(filesAt(ref) ?? [])].map(([p, sha]) => [p, blobs.get(sha)])),
    // 先頭からの commit（新しい順）。それぞれが変えたファイルつき
    commits: () => history(branch).map((sha) => ({ sha, message: commits.get(sha).message, parents: commits.get(sha).parents, files: changes(sha) })),

    // リポジトリの今の日報を、最初の commit として入れる
    async seed(root) {
      const files = {};
      const walk = async (rel) => {
        for (const e of await fs.readdir(path.join(root, rel), { withFileTypes: true }).catch(() => [])) {
          const child = `${rel}/${e.name}`;
          if (e.isDirectory()) await walk(child);
          else files[child] = await fs.readFile(path.join(root, child));
        }
      };
      await walk("src/content/diary");
      await walk("src/assets/diary");
      const terms = await fs.readFile(path.join(root, "src/data/diary-terms.json")).catch(() => null);
      if (terms) files["src/data/diary-terms.json"] = terms;
      return push("今の日報を入れた（試験の初め）", files);
    },

    listen(port = 8788) {
      const server = http.createServer(async (req, res) => {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, [v].flat().join(", ")]));
        const hasBody = req.method !== "GET" && req.method !== "HEAD";
        const response = await handle(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
      });
      return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
    },
  };
}

// node test/fake-github.mjs として立てたとき
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const port = Number(opt("--port") ?? 8788);
  const fake = createFakeGithub();
  if (opt("--seed")) await fake.seed(path.resolve(opt("--seed")));
  else fake.push("空のリポジトリ（試験の初め）", { "README.md": "偽物\n" });
  await fake.listen(port);
  console.log(`偽物の GitHub: http://127.0.0.1:${port}（${fake.files().size} ファイル）`);
}
