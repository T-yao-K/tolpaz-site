// ネットに置いたエディタの、保存と公開。store-local.mjs と同じ形（あちらの頭に書いてある）。
//
//   「保存」        Cloudflare KV に置く（書きかけ）。スマホで保存した続きを、パソコンで開ける
//   「公開」        GitHub の API で、ブランチに commit を一つ作る（その日の .md と、指している画像をまとめて）。
//                   できたら、KV の書きかけは消す
//   「消す」        GitHub の API で、消した commit を一つ作る。日付・題・その commit を KV に控える
//   「消した日」    KV の控えと、「日報 YYYY-MM-DD を消した」という commit（手元のエディタで消した日）から出す
//   「戻す」        消した commit の一つ前から、.md と画像を取り出して、KV の書きかけに戻す。公開は押し直す
//
// KV の鍵
//   draft:YYYY-MM-DD          書きかけの .md の全文（metadata に題と下書きの印。一覧はこれだけで出す）
//   image:YYYY-MM-DD/名前     まだ公開していない画像
//   removed:YYYY-MM-DD        消した日（metadata に題と、消したときの commit）
//   index                     公開してある日の、題・下書きの印・[[語]] の控え。GitHub の木と比べて、変わった日だけ読み直す
//
// ファイルにも Node にも触らない（fetch・crypto.subtle・KV だけ）。Worker の上でも、Node の試験でも動く。
// 読み直しは store-local.mjs と違って、list() と terms() のたびに GitHub へ一度だけ聞く。

import { parseEntry, serializeEntry, sameView, tidyBody, referencedImages, termsIn } from "./entry.mjs";
import { UserError } from "./errors.mjs";

const CONTENT = "src/content/diary";
const ASSETS = "src/assets/diary";
const TERMS = "src/data/diary-terms.json";
const REMOVED_MESSAGE = /^日報 (\d{4}-\d{2}-\d{2}) を消した/;

const mdOf = (date) => `${CONTENT}/${date}.md`;
const enc = new TextEncoder();
const dec = new TextDecoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

// git が中身に付ける名前（blob の sha）。GitHub の木にある名前と比べれば、中身を取ってこなくても、同じかどうかが分かる
export async function blobSha(bytes) {
  const head = enc.encode(`blob ${bytes.byteLength}\0`);
  const all = new Uint8Array(head.byteLength + bytes.byteLength);
  all.set(head);
  all.set(new Uint8Array(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, bytes.byteLength), head.byteLength);
  return hex(await crypto.subtle.digest("SHA-1", all));
}

function toBase64(bytes) {
  const b = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- GitHub の API ----------
function createGithub({ token, repo, branch, api, fetch: f }) {
  const [owner, name] = repo.split("/");
  const base = `/repos/${repo}`;

  async function call(method, path, body, { raw = false, missing = false } = {}) {
    const res = await f(`${api}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "diary-editor", // GitHub は、名乗らない相手を断る
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 404 && missing) return null;
    if (res.status === 401 || res.status === 403) throw new UserError(`GitHub に断られた（${res.status}）。トークンの期限と権限を確かめる`);
    if (!res.ok) {
      const e = new Error(`GitHub ${method} ${path.split("?")[0]}: ${res.status} ${(await res.text()).slice(0, 200)}`);
      e.status = res.status;
      throw e;
    }
    return raw ? res.arrayBuffer() : res.json();
  }

  return {
    // ブランチの先頭の commit
    async head() {
      return (await call("GET", `${base}/git/ref/heads/${branch}`)).object.sha;
    },

    // その commit（かブランチ）にあるファイルを全部。パス → blob の sha
    async tree(ref = branch) {
      const t = await call("GET", `${base}/git/trees/${ref}?recursive=1`);
      if (t.truncated) throw new Error("GitHub の木が大きすぎて、全部は返ってこなかった");
      return new Map(t.tree.filter((e) => e.type === "blob").map((e) => [e.path, e.sha]));
    },

    // ファイルの中身（ArrayBuffer）。なければ null
    raw(path, ref = branch) {
      return call("GET", `${base}/contents/${path}?ref=${ref}`, undefined, { raw: true, missing: true });
    },

    // blob の中身（字）をまとめて取る。sha → 字。一度に 100 個ずつ（GraphQL なら、何個でも一回の通信で済む）
    async texts(shas) {
      const out = new Map();
      for (let i = 0; i < shas.length; i += 100) {
        const part = shas.slice(i, i + 100);
        const fields = part.map((sha, j) => `b${j}: object(oid: "${sha}") { ... on Blob { text } }`).join("\n");
        const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {\n${fields}\n} }`;
        const res = await call("POST", "/graphql", { query, variables: { owner, name } });
        if (res.errors?.length) throw new Error(`GitHub graphql: ${res.errors[0].message}`);
        part.forEach((sha, j) => out.set(sha, res.data.repository[`b${j}`]?.text ?? ""));
      }
      return out;
    },

    async blob(bytes) {
      return (await call("POST", `${base}/git/blobs`, { content: toBase64(bytes), encoding: "base64" })).sha;
    },

    // head の上に、commit を一つ足して、ブランチを進める。entries は木の差分（消すものは sha: null）
    async commit(head, message, entries) {
      const parent = await call("GET", `${base}/git/commits/${head}`);
      const tree = await call("POST", `${base}/git/trees`, { base_tree: parent.tree.sha, tree: entries });
      const made = await call("POST", `${base}/git/commits`, { message, tree: tree.sha, parents: [head] });
      try {
        await call("PATCH", `${base}/git/refs/heads/${branch}`, { sha: made.sha, force: false });
      } catch (e) {
        if (e.status === 422) e.moved = true; // その間に、ほかから push された
        throw e;
      }
      return made.sha;
    },

    // そのフォルダに触った commit を、新しい順に 100 個まで
    commits(path) {
      return call("GET", `${base}/commits?sha=${branch}&path=${path}&per_page=100`);
    },

    // commit の中身（親と、変わったファイル）
    commitDetail(sha) {
      return call("GET", `${base}/commits/${sha}`);
    },
  };
}

/**
 * kv      Cloudflare KV の namespace
 * token   GitHub のトークン（リポジトリの Contents に読み書きできるもの）
 * repo    "持ち主/リポジトリ"
 * branch  公開するブランチ
 * api     GitHub の API の場所（試験では偽物を指す）
 */
export function createGithubStore({ kv, token, repo, branch = "main", api = "https://api.github.com", fetch: f = (...a) => fetch(...a) }) {
  const gh = createGithub({ token, repo, branch, api, fetch: f });

  async function kvList(prefix) {
    const keys = [];
    let cursor;
    do {
      const page = await kv.list({ prefix, cursor });
      keys.push(...page.keys);
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return keys;
  }

  const getDraft = (date) => kv.get(`draft:${date}`);
  // metadata は 1024 バイトまで。題は、一覧に出す分だけ入れる
  const putDraft = (date, raw) => {
    const { title, draft } = parseEntry(raw);
    return kv.put(`draft:${date}`, raw, { metadata: { title: title.slice(0, 200), draft } });
  };
  async function dropDraft(date, alsoImages = []) {
    const images = (await kvList(`image:${date}/`)).map((k) => k.name);
    await Promise.all([...new Set([`draft:${date}`, ...images, ...alsoImages])].map((key) => kv.delete(key)));
  }
  const putRemoved = (date, rec) => kv.put(`removed:${date}`, JSON.stringify(rec), { metadata: rec });

  // いま保存してある中身。書きかけ（KV）があればそれ、なければ公開してあるもの（GitHub）
  async function current(date) {
    const draft = await getDraft(date);
    if (draft !== null) return { raw: draft, pending: true };
    const bytes = await gh.raw(mdOf(date));
    return bytes ? { raw: dec.decode(bytes), pending: false } : null;
  }
  const revOf = (raw) => blobSha(enc.encode(raw));

  // 公開してある日の控え。木にある blob の名前が控えと同じ日は、読み直さない
  async function loadIndex(tree) {
    const cached = (await kv.get("index", "json")) ?? {};
    const old = cached.v === 1 ? cached.entries : {};
    const entries = {};
    const need = [];
    for (const [path, sha] of tree) {
      const m = path.match(/^src\/content\/diary\/(\d{4}-\d{2}-\d{2})\.md$/);
      if (!m) continue;
      if (old[m[1]]?.sha === sha) entries[m[1]] = old[m[1]];
      else need.push([m[1], sha]);
    }
    const dictSha = tree.get(TERMS) ?? "";
    let dict = cached.v === 1 && cached.dict.sha === dictSha ? cached.dict : null;
    if (!need.length && dict && Object.keys(old).length === Object.keys(entries).length) return { entries, dict };

    const got = await gh.texts([...need.map(([, sha]) => sha), ...(dict || !dictSha ? [] : [dictSha])]);
    for (const [date, sha] of need) {
      const raw = got.get(sha);
      const e = parseEntry(raw);
      const terms = [...new Set(termsIn(e.body))];
      // ほかの日の画像を指している日だけ、控える（その画像は、持ち主の日を消しても残す）
      const refs = referencedImages(raw).filter(([d]) => d !== date).map(([d, n]) => `${d}/${n}`);
      entries[date] = { sha, title: e.title, draft: e.draft, ...(terms.length ? { terms } : {}), ...(refs.length ? { refs } : {}) };
    }
    if (!dict) {
      const terms = new Set();
      try {
        const listed = JSON.parse(got.get(dictSha) || "[]");
        for (const t of Array.isArray(listed) ? listed : []) {
          const s = typeof t === "string" ? t : t?.term;
          if (typeof s === "string" && s.trim()) terms.add(s.trim());
        }
      } catch (e) {
        console.warn(`${TERMS} を読めなかった: ${e.message}`);
      }
      dict = { sha: dictSha, terms: [...terms] };
    }
    await kv.put("index", JSON.stringify({ v: 1, entries, dict }));
    return { entries, dict };
  }

  // ほかから push されて先頭が動いていたら、新しい先頭からやり直す
  async function onHead(job) {
    for (let i = 0; ; i++) {
      try {
        return await job(await gh.head());
      } catch (e) {
        if (!e.moved || i >= 2) throw e;
      }
    }
  }

  // 消した日。日付 → { title, sha }（sha は消したときの commit）
  async function removedAll() {
    const found = new Map();
    for (const k of await kvList("removed:")) {
      if (k.metadata?.sha) found.set(k.name.slice("removed:".length), { title: k.metadata.title ?? "", sha: k.metadata.sha });
    }
    // 手元のエディタで消した日は、KV に控えがない。消したときの commit の言葉（どちらのエディタも同じ）から拾って、控えに足す。
    // 見るのは日報に触った commit の新しい 100 個まで。同じ日を何度か消していたら、いちばん新しいものを使う
    const seen = new Set();
    let asked = 0;
    for (const c of await gh.commits(CONTENT)) {
      const date = c.commit.message.match(REMOVED_MESSAGE)?.[1];
      if (!date || seen.has(date)) continue;
      seen.add(date);
      if (found.get(date)?.sha === c.sha || !c.parents[0] || asked++ >= 20) continue;
      const bytes = await gh.raw(mdOf(date), c.parents[0].sha);
      if (!bytes) continue;
      const rec = { title: parseEntry(dec.decode(bytes)).title.slice(0, 200), sha: c.sha };
      found.set(date, rec);
      await putRemoved(date, rec);
    }
    return found;
  }

  return {
    async info() {
      return { kind: "web", push: true, branch };
    },

    // 公開してある日に、書きかけの日を重ねる。書きかけのある日には pending が付く
    async list() {
      const { entries } = await loadIndex(await gh.tree());
      const rows = new Map(Object.entries(entries).map(([date, e]) => [date, { date, title: e.title, draft: e.draft }]));
      for (const k of await kvList("draft:")) {
        const date = k.name.slice("draft:".length);
        rows.set(date, { date, title: k.metadata?.title ?? "", draft: !!k.metadata?.draft, pending: true });
      }
      return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date));
    },

    // rev は、保存してある中身の名前。保存するときに画面が送り返し、その間にほかの端末が書き換えていないかを見る
    async read(date) {
      const cur = await current(date);
      if (!cur) return { exists: false, title: "", draft: false, thumbnail: "", body: "", rev: "" };
      const { title, draft, thumbnail, body } = parseEntry(cur.raw);
      return { exists: true, title, draft, thumbnail, body, rev: await revOf(cur.raw) };
    },

    async save(date, view) {
      const cur = await current(date);
      const rev = cur ? await revOf(cur.raw) : "";
      // 開いたあとに、ほかの端末が保存していたら、上書きしない（KV には前の中身が残らないので）
      if (typeof view.rev === "string" && view.rev !== rev) throw new UserError("ほかの端末で書き換わっている。読み込み直す");
      const prev = cur ? parseEntry(cur.raw) : null;
      const next = {
        title: String(view.title ?? ""),
        draft: !!view.draft,
        // 画面がサムネを送ってこなければ、今のままにする
        thumbnail: String(view.thumbnail ?? prev?.thumbnail ?? ""),
        body: tidyBody(String(view.body ?? "")),
      };
      if (!prev && !next.title.trim() && !next.body) throw new UserError("まだ何も書いていない");
      if (prev && sameView(prev, next)) return { changed: false, rev };
      const raw = serializeEntry(date, next, prev);
      await putDraft(date, raw);
      return { changed: true, rev: await revOf(raw) };
    },

    async putImage(date, name, bytes) {
      await kv.put(`image:${date}/${name}`, bytes);
      return `../../assets/diary/${date}/${name}`;
    },

    async readImage(date, name) {
      return (await kv.get(`image:${date}/${name}`, "arrayBuffer")) ?? (await gh.raw(`${ASSETS}/${date}/${name}`));
    },

    // 候補は、公開してある日報の [[語]] と、src/data/diary-terms.json の言葉
    async terms() {
      const { entries, dict } = await loadIndex(await gh.tree());
      const set = new Set(dict.terms);
      for (const e of Object.values(entries)) for (const t of e.terms ?? []) set.add(t);
      return [...set].sort((a, b) => a.localeCompare(b, "ja"));
    },

    // 書きかけの .md と、そこから指している画像のうち、まだ GitHub にないものを、一つの commit にする
    async publish(date) {
      const result = { committed: false, pushed: true, branch, message: "" };
      const raw = await getDraft(date);
      if (raw === null) return result; // 書きかけがない：公開してあるものと同じ
      const md = mdOf(date);
      const sha = await revOf(raw);
      const images = referencedImages(raw);
      const blobs = new Map(); // やり直しても、同じ画像を送り直さない
      const sent = [];
      result.message = await onHead(async (head) => {
        const tree = await gh.tree(head);
        const entries = [];
        if (tree.get(md) !== sha) entries.push({ path: md, mode: "100644", type: "blob", content: raw });
        for (const [d, name] of images) {
          const path = `${ASSETS}/${d}/${name}`;
          if (tree.has(path)) continue;
          const key = `image:${d}/${name}`;
          if (!blobs.has(key)) {
            const bytes = await kv.get(key, "arrayBuffer");
            if (!bytes) continue; // どこにもない画像を指している。本文はそのまま出す
            blobs.set(key, await gh.blob(bytes));
            sent.push(key);
          }
          entries.push({ path, mode: "100644", type: "blob", sha: blobs.get(key) });
        }
        if (!entries.length) return "";
        const message = `日報 ${date} を${tree.has(md) ? "直した" : "書いた"}`;
        await gh.commit(head, message, entries);
        return message;
      });
      result.committed = !!result.message;
      await dropDraft(date, sent);
      return result;
    },

    // 公開してあった日は、その日の .md と、その日の画像のうち、ほかの日報から指していないものを消した commit を作る。
    // 書きかけ（KV）も消す。保存しただけの日は、書きかけを消すだけ
    async remove(date) {
      const md = mdOf(date);
      const draft = await getDraft(date);
      const result = { committed: false, pushed: false, branch, message: "" };
      let title = "";
      const sha = await onHead(async (head) => {
        const tree = await gh.tree(head);
        if (!tree.has(md)) return "";
        const { entries } = await loadIndex(tree);
        title = entries[date]?.title ?? "";
        const used = new Set(Object.entries(entries).flatMap(([d, e]) => (d === date ? [] : (e.refs ?? []))));
        const images = [...tree.keys()].filter((p) => p.startsWith(`${ASSETS}/${date}/`) && !used.has(p.slice(ASSETS.length + 1)));
        return gh.commit(
          head,
          `日報 ${date} を消した`,
          [md, ...images].map((path) => ({ path, mode: "100644", type: "blob", sha: null })),
        );
      });
      if (!sha && draft === null) throw new UserError("まだ保存していない");
      if (sha) {
        await putRemoved(date, { title: title.slice(0, 200), sha });
        Object.assign(result, { committed: true, pushed: true, message: `日報 ${date} を消した` });
      }
      await dropDraft(date);
      return result;
    },

    // 今また同じ日があるもの（書き直した日、戻した日）は出さない
    async removed() {
      const [found, tree, drafts] = await Promise.all([removedAll(), gh.tree(), kvList("draft:")]);
      const here = new Set(drafts.map((k) => k.name.slice("draft:".length)));
      return [...found]
        .filter(([date]) => !tree.has(mdOf(date)) && !here.has(date))
        .map(([date, r]) => ({ date, title: r.title }))
        .sort((a, b) => b.date.localeCompare(a.date));
    },

    // 消したときの commit の一つ前から、その日の .md と、一緒に消えた画像を、書きかけに戻す。commit はしない
    async restore(date) {
      const md = mdOf(date);
      if ((await getDraft(date)) !== null || (await gh.tree()).has(md)) throw new UserError("この日はもうある");
      const rec = (await removedAll()).get(date);
      if (!rec) throw new UserError("戻せる中身が見つからない");
      const c = await gh.commitDetail(rec.sha);
      const parent = c.parents[0]?.sha;
      const gone = (c.files ?? [])
        .filter((file) => file.status === "removed" && (file.filename === md || file.filename.startsWith(`${ASSETS}/${date}/`)))
        .map((file) => file.filename);
      const raw = parent && gone.includes(md) ? await gh.raw(md, parent) : null;
      if (!raw) throw new UserError("戻せる中身が見つからない");
      for (const path of gone) {
        if (path === md) continue;
        const bytes = await gh.raw(path, parent);
        if (bytes) await kv.put(`image:${date}/${path.slice(path.lastIndexOf("/") + 1)}`, bytes);
      }
      await putDraft(date, dec.decode(raw));
      return { restored: true };
    },
  };
}
