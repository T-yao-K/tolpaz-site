// ネットの保存と公開（../../store-github.mjs）を、偽物の GitHub と偽物の KV で確かめる。
//   npm test        （editor/worker の中で）
import test from "node:test";
import assert from "node:assert/strict";
import { createGithubStore, blobSha } from "../../store-github.mjs";
import { UserError } from "../../errors.mjs";
import { createFakeGithub, gitBlobSha } from "./fake-github.mjs";
import { createFakeKV } from "./fake-kv.mjs";

const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([4, 0, 0, 0]), Buffer.from("WEBP"), Buffer.from("絵の中身")]);
const md = (date, title, body, extra = "") => `---\ndate: ${date}\ntitle: "${title}"\n${extra}---\n\n${body}\n`;

function setup() {
  const github = createFakeGithub();
  github.push("今の日報を入れた", {
    "src/content/diary/2026-10-01.md": md("2026-10-01", "一日目", "今日は [[XR Kaigi]] の準備。\n\n![](../../assets/diary/2026-10-01/aaaaaaaaaaaa.webp)", 'summary: "要約は残る"\ntags: ["メモ"]\n'),
    "src/content/diary/2026-10-02.md": md("2026-10-02", "二日目", "きのうの絵をもう一度。\n\n![](../../assets/diary/2026-10-01/bbbbbbbbbbbb.webp)"),
    "src/assets/diary/2026-10-01/aaaaaaaaaaaa.webp": WEBP,
    "src/assets/diary/2026-10-01/bbbbbbbbbbbb.webp": Buffer.concat([WEBP, Buffer.from("2")]),
    "src/data/diary-terms.json": JSON.stringify(["Iwaken Lab.", "XR Kaigi"]),
    "README.md": "日報とは関係のないファイル\n",
  });
  const kv = createFakeKV();
  const store = createGithubStore({ kv, token: "fake-token", repo: "T-yao-K/tolpaz-site", api: "http://github.test", fetch: github.handle });
  return { github, kv, store };
}
const calls = (github, part) => github.log.filter((l) => l.includes(part)).length;

test("blob の名前は git と同じ", async () => {
  for (const s of ["", "あいう\n", "a".repeat(5000)]) assert.equal(await blobSha(new TextEncoder().encode(s)), gitBlobSha(Buffer.from(s)));
});

test("一覧と候補：公開してある日を出す。二度目は中身を取り直さない", async () => {
  const { github, kv, store } = setup();
  assert.deepEqual(await store.list(), [
    { date: "2026-10-02", title: "二日目", draft: false },
    { date: "2026-10-01", title: "一日目", draft: false },
  ]);
  assert.deepEqual(await store.terms(), ["Iwaken Lab.", "XR Kaigi"]);
  assert.equal(calls(github, "/graphql"), 1);
  assert.equal(kv.writes, 1); // 控え（index）を一度だけ書く
  github.push("手元から一日足した", { "src/content/diary/2026-10-03.md": md("2026-10-03", "三日目", "[[新しい語]]") });
  assert.equal((await store.list())[0].title, "三日目");
  assert.ok((await store.terms()).includes("新しい語"));
  assert.equal(calls(github, "/graphql"), 2); // 足した一日だけを読む
});

test("保存は KV だけ。別の読み込みで書きかけが出る。GitHub には何も足さない", async () => {
  const { github, kv, store } = setup();
  const before = github.head();
  assert.deepEqual(await store.read("2026-12-14"), { exists: false, title: "", draft: false, thumbnail: "", body: "", rev: "" });
  const saved = await store.save("2026-12-14", { title: "スマホで書いた", draft: false, body: "続きはパソコンで", rev: "" });
  assert.equal(saved.changed, true);
  // 別の端末（同じ KV を見る、別の store）
  const other = createGithubStore({ kv, token: "fake-token", repo: "T-yao-K/tolpaz-site", api: "http://github.test", fetch: github.handle });
  const got = await other.read("2026-12-14");
  assert.deepEqual({ ...got, rev: "" }, { exists: true, title: "スマホで書いた", draft: false, thumbnail: "", body: "続きはパソコンで", rev: "" });
  assert.equal(got.rev, saved.rev);
  assert.deepEqual((await other.list())[0], { date: "2026-12-14", title: "スマホで書いた", draft: false, pending: true });
  assert.equal(github.head(), before);
  // 何も変えずに保存したら、KV に書かない
  const writes = kv.writes;
  assert.deepEqual(await other.save("2026-12-14", { title: "スマホで書いた", draft: false, body: "続きはパソコンで\n", rev: got.rev }), { changed: false, rev: got.rev });
  assert.equal(kv.writes, writes);
  await assert.rejects(store.save("2026-12-15", { title: " ", draft: false, body: "" }), /まだ何も書いていない/);
});

test("開いたあとに、ほかの端末が保存していたら、上書きしない", async () => {
  const { store } = setup();
  const phone = await store.read("2026-10-02");
  const pc = await store.read("2026-10-02");
  await store.save("2026-10-02", { title: "二日目", draft: false, body: "スマホで足した", rev: phone.rev });
  await assert.rejects(store.save("2026-10-02", { title: "二日目", draft: false, body: "パソコンの古い画面から", rev: pc.rev }), (e) => e instanceof UserError && /ほかの端末/.test(e.message));
  assert.equal((await store.read("2026-10-02")).body, "スマホで足した");
});

test("公開：.md と画像を一つの commit にして、書きかけを消す", async () => {
  const { github, kv, store } = setup();
  const before = github.commits().length;
  const path = await store.putImage("2026-12-14", "cccccccccccc.webp", WEBP);
  assert.equal(path, "../../assets/diary/2026-12-14/cccccccccccc.webp");
  await store.putImage("2026-12-14", "dddddddddddd.webp", WEBP); // 貼ってから本文で消した画像
  assert.deepEqual(Buffer.from(await store.readImage("2026-12-14", "cccccccccccc.webp")), WEBP);
  await store.save("2026-12-14", { title: "今日", draft: false, body: `絵を貼る\n\n![](${path})` });
  const r = await store.publish("2026-12-14");
  assert.deepEqual(r, { committed: true, pushed: true, branch: "main", message: "日報 2026-12-14 を書いた" });
  const made = github.commits();
  assert.equal(made.length, before + 1);
  assert.deepEqual(made[0].files, [
    { filename: "src/assets/diary/2026-12-14/cccccccccccc.webp", status: "added" },
    { filename: "src/content/diary/2026-12-14.md", status: "added" },
  ]);
  assert.equal(github.files().get("src/content/diary/2026-12-14.md").toString(), '---\ndate: 2026-12-14\ntitle: "今日"\n---\n\n絵を貼る\n\n![](../../assets/diary/2026-12-14/cccccccccccc.webp)\n');
  assert.deepEqual(github.files().get("src/assets/diary/2026-12-14/cccccccccccc.webp"), WEBP);
  assert.deepEqual([...kv.data.keys()].filter((k) => !k.startsWith("index")), []); // 書きかけも、使わなかった画像も残さない
  // 公開したあとは、GitHub から読める
  assert.equal((await store.read("2026-12-14")).body, "絵を貼る\n\n![](../../assets/diary/2026-12-14/cccccccccccc.webp)");
  assert.deepEqual(Buffer.from(await store.readImage("2026-12-14", "cccccccccccc.webp")), WEBP);
  assert.deepEqual((await store.list())[0], { date: "2026-12-14", title: "今日", draft: false });
  // もう一度押しても、commit は増えない
  assert.deepEqual(await store.publish("2026-12-14"), { committed: false, pushed: true, branch: "main", message: "" });
  assert.equal(github.commits().length, before + 1);
});

test("公開してある日を直す：知らない frontmatter は残し、「直した」で commit する", async () => {
  const { github, store } = setup();
  const e = await store.read("2026-10-01");
  await store.save("2026-10-01", { title: "一日目（直し）", draft: false, body: e.body + "\n\n足した", rev: e.rev });
  assert.equal((await store.publish("2026-10-01")).message, "日報 2026-10-01 を直した");
  const raw = github.files().get("src/content/diary/2026-10-01.md").toString();
  assert.match(raw, /^---\ndate: 2026-10-01\ntitle: "一日目（直し）"\nsummary: "要約は残る"\ntags: \["メモ"\]\n---\n/);
  assert.deepEqual(github.commits()[0].files, [{ filename: "src/content/diary/2026-10-01.md", status: "modified" }]);
  // 中身を元に戻して保存しても、公開してあるものと同じなら commit しない
  const again = await store.read("2026-10-01");
  await store.save("2026-10-01", { title: "下書きにした", draft: true, body: again.body, rev: again.rev });
  const back = await store.read("2026-10-01");
  await store.save("2026-10-01", { title: "一日目（直し）", draft: false, body: again.body, rev: back.rev });
  assert.equal((await store.publish("2026-10-01")).committed, false);
});

test("公開の途中で、ほかから push されていたら、新しい先頭からやり直す", async () => {
  const { github, kv } = setup();
  let pushed = false;
  const store = createGithubStore({
    kv,
    token: "fake-token",
    repo: "T-yao-K/tolpaz-site",
    api: "http://github.test",
    fetch: async (url, init) => {
      if (init.method === "PATCH" && !pushed) {
        pushed = true;
        github.push("手元から push した", { "src/content/diary/2026-11-11.md": md("2026-11-11", "手元の日", "手元で書いた") });
      }
      return github.handle(url, init);
    },
  });
  await store.save("2026-12-14", { title: "今日", draft: false, body: "ネットで書いた" });
  assert.equal((await store.publish("2026-12-14")).committed, true);
  const files = github.files();
  assert.ok(files.has("src/content/diary/2026-11-11.md") && files.has("src/content/diary/2026-12-14.md"));
  assert.deepEqual(github.commits().slice(0, 2).map((c) => c.message), ["日報 2026-12-14 を書いた", "手元から push した"]);
});

test("消す → 消した日に出る → 戻す → 書きかけとして戻る → 公開し直す", async () => {
  const { github, kv, store } = setup();
  const before = github.files();
  const r = await store.remove("2026-10-01");
  assert.deepEqual(r, { committed: true, pushed: true, branch: "main", message: "日報 2026-10-01 を消した" });
  // その日の .md と画像を消す。ほかの日が指している画像（bbbb…）は残す
  assert.deepEqual(github.commits()[0].files, [
    { filename: "src/assets/diary/2026-10-01/aaaaaaaaaaaa.webp", status: "removed" },
    { filename: "src/content/diary/2026-10-01.md", status: "removed" },
  ]);
  assert.deepEqual(await store.read("2026-10-01"), { exists: false, title: "", draft: false, thumbnail: "", body: "", rev: "" });
  assert.deepEqual(await store.removed(), [{ date: "2026-10-01", title: "一日目" }]);
  assert.deepEqual(kv.data.get("removed:2026-10-01").metadata, { title: "一日目", sha: github.head() });

  const head = github.head();
  assert.deepEqual(await store.restore("2026-10-01"), { restored: true });
  assert.equal(github.head(), head); // 戻しただけでは commit しない
  assert.deepEqual(await store.removed(), []);
  const back = await store.read("2026-10-01");
  assert.equal(back.exists, true);
  assert.equal(back.title, "一日目");
  assert.equal(kv.data.get("draft:2026-10-01").value.toString(), before.get("src/content/diary/2026-10-01.md").toString());
  assert.deepEqual(Buffer.from(await store.readImage("2026-10-01", "aaaaaaaaaaaa.webp")), WEBP);
  assert.deepEqual((await store.list()).find((e) => e.date === "2026-10-01"), { date: "2026-10-01", title: "一日目", draft: false, pending: true });
  await assert.rejects(store.restore("2026-10-01"), /この日はもうある/);

  assert.equal((await store.publish("2026-10-01")).message, "日報 2026-10-01 を書いた");
  assert.deepEqual(github.files(), before); // すっかり元どおり
  await assert.rejects(store.restore("2026-10-01"), /この日はもうある/);
});

test("保存しただけの日を消す：commit はせず、消した日にも出ない", async () => {
  const { github, kv, store } = setup();
  const head = github.head();
  await store.putImage("2026-12-14", "cccccccccccc.webp", WEBP);
  await store.save("2026-12-14", { title: "書きかけ", draft: false, body: "まだ出していない" });
  assert.deepEqual(await store.remove("2026-12-14"), { committed: false, pushed: false, branch: "main", message: "" });
  assert.equal(github.head(), head);
  assert.deepEqual([...kv.data.keys()].filter((k) => !k.startsWith("index")), []);
  assert.deepEqual(await store.removed(), []);
  await assert.rejects(store.remove("2026-12-14"), /まだ保存していない/);
  await assert.rejects(store.restore("2026-12-14"), /戻せる中身が見つからない/);
});

test("手元のエディタで消した日も、消した日に出て、戻せる", async () => {
  const { github, kv, store } = setup();
  // 手元のエディタ（store-local.mjs）が push するのと同じ commit
  github.push("日報 2026-10-02 を消した", { "src/content/diary/2026-10-02.md": null });
  github.push("日報 2026-10-02 を書いた", { "src/content/diary/2026-10-02.md": md("2026-10-02", "書き直した二日目", "書き直し") });
  const sha = github.push("日報 2026-10-02 を消した", { "src/content/diary/2026-10-02.md": null });
  github.push("関係のない commit", { "src/content/diary/2026-10-05.md": md("2026-10-05", "五日目", "") });
  assert.deepEqual(await store.removed(), [{ date: "2026-10-02", title: "書き直した二日目" }]);
  assert.deepEqual(kv.data.get("removed:2026-10-02").metadata, { title: "書き直した二日目", sha }); // いちばん新しい消し方
  await store.restore("2026-10-02");
  assert.equal((await store.read("2026-10-02")).body, "書き直し");
});

test("GitHub に断られたら、そのまま見せてよい言葉で返す", async () => {
  const { github, kv } = setup();
  const store = createGithubStore({ kv, token: "expired-token", repo: "T-yao-K/tolpaz-site", api: "http://github.test", fetch: github.handle });
  await assert.rejects(store.list(), (e) => e instanceof UserError && /トークン/.test(e.message));
});
