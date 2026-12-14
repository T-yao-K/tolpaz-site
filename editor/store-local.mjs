// 保存と公開は、ここだけでやる（ファイルに書く・git に入れる）。
// エディタをネットに置くときは、同じ形の store（GitHub の API に書くもの）を作って、server.mjs で差し替える。
//
//   list()                    → [{ date, title, draft }]（新しい順）
//   read(date)                → { exists, title, draft, body }
//   save(date, view)          → { changed }          view は { title, draft, body }
//   putImage(date, name, buf) → 本文に書くパス（../../assets/diary/YYYY-MM-DD/名前）
//   readImage(date, name)     → Buffer（なければ null）
//   terms()                   → [[語]] の候補
//   publish(date)             → { committed, pushed, branch, message }
//   info()                    → { kind, push, branch }

import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { parseEntry, serializeEntry, sameView, tidyBody, referencedImages, termsIn } from "./entry.mjs";

// 使う人に、そのまま見せてよい失敗
export class UserError extends Error {}

const CONTENT = "src/content/diary";
const ASSETS = "src/assets/diary";
const TERMS = "src/data/diary-terms.json";

export function createLocalStore({ repo, push = true }) {
  const abs = (rel) => path.join(repo, rel);
  const mdOf = (date) => `${CONTENT}/${date}.md`;
  const readOrNull = (rel, enc) => fs.readFile(abs(rel), enc).catch((e) => (e.code === "ENOENT" ? null : Promise.reject(e)));

  const git = (args) =>
    new Promise((resolve, reject) => {
      execFile(
        "git",
        args,
        // 認証を端末に聞きにいって止まったままにならないようにする
        { cwd: repo, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, timeout: 120_000, windowsHide: true },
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

    async list() {
      return (await entries())
        .map(({ date, title, draft }) => ({ date, title, draft }))
        .sort((a, b) => b.date.localeCompare(a.date));
    },

    async read(date) {
      const raw = await readOrNull(mdOf(date), "utf8");
      if (raw === null) return { exists: false, title: "", draft: false, body: "" };
      const { title, draft, body } = parseEntry(raw);
      return { exists: true, title, draft, body };
    },

    async save(date, view) {
      const next = { title: String(view.title ?? ""), draft: !!view.draft, body: tidyBody(String(view.body ?? "")) };
      const raw = await readOrNull(mdOf(date), "utf8");
      const prev = raw === null ? null : parseEntry(raw);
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
