// 手元のエディタの、保存と公開。ここだけがファイルと git に触る。
// ネットに置いたエディタは、同じ形の store-github.mjs（KV と GitHub の API）を使う。
//
//   list()                    → [{ date, title, draft }]（新しい順。store-github は、書きかけのある日に pending: true を付ける）
//   read(date)                → { exists, title, draft, body }（store-github は rev も返す）
//   save(date, view)          → { changed }          view は { title, draft, body }（rev が付いてくるが、ここでは使わない）
//   putImage(date, name, buf) → 本文に書くパス（../../assets/diary/YYYY-MM-DD/名前）
//   readImage(date, name)     → Buffer（なければ null）
//   terms()                   → [[語]] の候補
//   publish(date)             → { committed, pushed, branch, message }
//   remove(date)              → { committed, pushed, branch, message }
//   removed()                 → [{ date, title }]  消した日（git に残っているもの。新しい順）
//   restore(date)             → { restored }  消す前の中身を書き戻す（保存しただけの状態。公開は押し直す）
//   info()                    → { kind, push, branch }
//   sync()                    → { ok, changed, message }  GitHub の新しい分を取り込む（ここだけ。起動のときに一度呼ぶ）

import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { parseEntry, serializeEntry, sameView, tidyBody, referencedImages, termsIn } from "./entry.mjs";
import { UserError } from "./errors.mjs";

export { UserError };

const CONTENT = "src/content/diary";
const ASSETS = "src/assets/diary";
const TERMS = "src/data/diary-terms.json";

export function createLocalStore({ repo, push = true }) {
  const abs = (rel) => path.join(repo, rel);
  const mdOf = (date) => `${CONTENT}/${date}.md`;
  const readOrNull = (rel, enc) => fs.readFile(abs(rel), enc).catch((e) => (e.code === "ENOENT" ? null : Promise.reject(e)));

  const git = (args, timeout = 120_000) =>
    new Promise((resolve, reject) => {
      execFile(
        "git",
        args,
        // 認証を端末に聞きにいって止まったままにならないようにする
        { cwd: repo, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, timeout, windowsHide: true },
        (err, stdout, stderr) => (err ? reject(new UserError(`git ${args[0]}: ${(stderr || err.message).trim()}`)) : resolve(stdout)),
      );
    });

  const branch = async () => (await git(["rev-parse", "--abbrev-ref", "HEAD"])).trim();

  async function entries() {
    const names = (await fs.readdir(abs(CONTENT)).catch(() => [])).filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n));
    return Promise.all(
      names.map(async (n) => ({ date: n.slice(0, 10), ...parseEntry(await fs.readFile(abs(`${CONTENT}/${n}`), "utf8")) })),
    );
  }

  return {
    async info() {
      return { kind: "local", push, branch: await branch().catch(() => "") };
    },

    // ネットのエディタで公開した分（GitHub に入った commit）を取り込む。早送りで済むときだけ。
    // つながらない、手元にまだ送っていない commit がある、などでできなくても、エディタは始める
    async sync() {
      try {
        const before = (await git(["rev-parse", "HEAD"])).trim();
        await git(["fetch"], 30_000);
        await git(["pull", "--ff-only"], 30_000);
        return { ok: true, changed: (await git(["rev-parse", "HEAD"])).trim() !== before, message: "" };
      } catch (e) {
        const lines = e.message.split("\n");
        return { ok: false, changed: false, message: lines.find((l) => l.includes("fatal:")) ?? lines[0] };
      }
    },

    async list() {
      return (await entries())
        .map(({ date, title, draft }) => ({ date, title, draft }))
        .sort((a, b) => b.date.localeCompare(a.date));
    },

    async read(date) {
      const raw = await readOrNull(mdOf(date), "utf8");
      if (raw === null) return { exists: false, title: "", draft: false, thumbnail: "", body: "" };
      const { title, draft, thumbnail, body } = parseEntry(raw);
      return { exists: true, title, draft, thumbnail, body };
    },

    async save(date, view) {
      const raw = await readOrNull(mdOf(date), "utf8");
      const prev = raw === null ? null : parseEntry(raw);
      const next = {
        title: String(view.title ?? ""),
        draft: !!view.draft,
        // 画面がサムネを送ってこなければ、今のままにする
        thumbnail: String(view.thumbnail ?? prev?.thumbnail ?? ""),
        body: tidyBody(String(view.body ?? "")),
      };
      if (!prev && !next.title.trim() && !next.body) throw new UserError("まだ何も書いていない");
      // 何も変わっていなければ書かない（開いて保存しただけで、ファイルが変わらないように）
      if (prev && sameView(prev, next)) return { changed: false };
      await fs.mkdir(abs(CONTENT), { recursive: true });
      await fs.writeFile(abs(mdOf(date)), serializeEntry(date, next, prev));
      return { changed: true };
    },

    async putImage(date, name, bytes) {
      await fs.mkdir(abs(`${ASSETS}/${date}`), { recursive: true });
      await fs.writeFile(abs(`${ASSETS}/${date}/${name}`), bytes);
      return `../../assets/diary/${date}/${name}`;
    },

    readImage(date, name) {
      return readOrNull(`${ASSETS}/${date}/${name}`);
    },

    // 候補は、src/data/diary-terms.json（言葉の配列。なければ空）と、これまでの日報の本文にある [[語]]
    async terms() {
      const set = new Set();
      try {
        const listed = JSON.parse((await readOrNull(TERMS, "utf8")) ?? "[]");
        for (const t of Array.isArray(listed) ? listed : []) {
          const s = typeof t === "string" ? t : t?.term;
          if (typeof s === "string" && s.trim()) set.add(s.trim());
        }
      } catch (e) {
        console.warn(`${TERMS} を読めなかった: ${e.message}`);
      }
      for (const e of await entries()) for (const t of termsIn(e.body)) set.add(t);
      return [...set].sort((a, b) => a.localeCompare(b, "ja"));
    },

    // その日の .md と、その日の画像のうち、ほかの日報から指していないものを消す。
    // 公開してあった日（git に入っている日）は、消したことを commit して、公開と同じように送る。
    async remove(date) {
      const md = mdOf(date);
      if ((await readOrNull(md, "utf8")) === null) throw new UserError("まだ保存していない");
      const used = new Set();
      for (const e of await entries()) {
        if (e.date === date) continue;
        for (const [d, name] of referencedImages(await fs.readFile(abs(mdOf(e.date)), "utf8"))) used.add(`${d}/${name}`);
      }
      const images = (await fs.readdir(abs(`${ASSETS}/${date}`)).catch(() => []))
        .filter((name) => !used.has(`${date}/${name}`))
        .map((name) => `${ASSETS}/${date}/${name}`);
      const paths = [md, ...images];
      const tracked = (await git(["ls-files", "--", ...paths])).split("\n").map((l) => l.trim()).filter(Boolean);
      for (const rel of paths) await fs.rm(abs(rel), { force: true });
      await fs.rmdir(abs(`${ASSETS}/${date}`)).catch(() => {}); // 空になったら畳む
      const result = { committed: false, pushed: false, branch: await branch(), message: "" };
      if (!tracked.length) return result;
      await git(["add", "--", ...tracked]);
      result.message = `日報 ${date} を消した`;
      await git(["commit", "-m", result.message, "--", ...tracked]);
      result.committed = true;
      if (!push) return result;
      await git(["push", "origin", "HEAD"]);
      return { ...result, pushed: true };
    },

    // 消した日は、消したときの commit から探す。今また同じ日があるもの（書き直した日）は出さない
    async removed() {
      const out = await git(["log", "--diff-filter=D", "--name-only", "--format=@%H", "--", `${CONTENT}/`]);
      const found = new Map();
      let commit = "";
      for (const line of out.split("\n").map((l) => l.trim())) {
        if (line.startsWith("@")) commit = line.slice(1);
        else if (line) {
          const m = line.match(/(\d{4}-\d{2}-\d{2})\.md$/);
          if (m && !found.has(m[1])) found.set(m[1], commit);
        }
      }
      const rows = [];
      for (const [date, c] of found) {
        if ((await readOrNull(mdOf(date), "utf8")) !== null) continue;
        const raw = await git(["show", `${c}^:${mdOf(date)}`]).catch(() => "");
        rows.push({ date, title: raw ? parseEntry(raw).title : "" });
      }
      return rows.sort((a, b) => b.date.localeCompare(a.date));
    },

    // 消したときの commit の一つ前から、その日の .md と、一緒に消えた画像を書き戻す。commit はしない
    async restore(date) {
      const md = mdOf(date);
      if ((await readOrNull(md, "utf8")) !== null) throw new UserError("この日はもうある");
      const c = (await git(["log", "-1", "--diff-filter=D", "--format=%H", "--", md])).trim();
      if (!c) throw new UserError("戻せる中身が見つからない");
      const gone = (await git(["show", "--name-only", "--format=", c]))
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l === md || l.startsWith(`${ASSETS}/${date}/`));
      for (const rel of gone) {
        const bytes = await new Promise((resolve, reject) =>
          execFile("git", ["show", `${c}^:${rel}`], { cwd: repo, encoding: "buffer", maxBuffer: 64e6, windowsHide: true }, (err, stdout) =>
            err ? reject(new UserError(`git show: ${err.message}`)) : resolve(stdout),
          ),
        );
        await fs.mkdir(path.dirname(abs(rel)), { recursive: true });
        await fs.writeFile(abs(rel), bytes);
      }
      return { restored: true };
    },

    // その日の .md と、そこから指している画像だけを commit して、今のブランチを origin へ送る。
    // ほかのファイルの変更は、ステージしてあっても巻き込まない。
    async publish(date) {
      const md = mdOf(date);
      const raw = await readOrNull(md, "utf8");
      if (raw === null) throw new UserError("まだ保存していない");
      const paths = [md];
      for (const [d, name] of referencedImages(raw)) {
        const rel = `${ASSETS}/${d}/${name}`;
        if (await fs.stat(abs(rel)).then((s) => s.isFile(), () => false)) paths.push(rel);
      }
      await git(["add", "--", ...paths]);
      const staged = (await git(["diff", "--cached", "--name-only", "--", ...paths])).trim();
      let message = "";
      if (staged) {
        const isNew = await git(["cat-file", "-e", `HEAD:${md}`]).then(() => false, () => true);
        message = `日報 ${date} を${isNew ? "書いた" : "直した"}`;
        await git(["commit", "-m", message, "--", ...paths]);
      }
      const result = { committed: !!staged, pushed: false, branch: await branch(), message };
      if (!push) return result;
      // 変更がなくても送る（前に push だけ失敗していたときに、押し直せば届くように）
      await git(["push", "origin", "HEAD"]);
      return { ...result, pushed: true };
    },
  };
}
