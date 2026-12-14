#!/usr/bin/env node
// vault の日報（daily/YYYY/MM/YYYY-MM-DD.md）を、サイトの src/content/diary/ へ写す。
//
//   node scripts/sync-diary.mjs [daily の場所] [--attachments 場所] [--date YYYY-MM-DD ...] [--force]
//
// - daily の場所の既定は ../ToLpaz-Life/daily（このリポジトリの隣）。attachments の既定はその隣
// - vault は読むだけ。書くのは src/content/diary/、src/assets/diary/、scripts/diary-missing.json
// - 足すだけで、消さない。サイトに既にある日は触らない（サイトに直接書いた日報や、手で直した中身を壊さないため）。
//   vault にない日も、どの日も使っていない画像も、そのまま残す
// - 既にある日を vault の中身で上書きしたいときだけ --force を付ける。--date で日を絞れる（何度でも書ける）。
//   上書きすると、その日にサイトの側で直した中身は消える。git diff で確かめてからコミットする
// - 何度回しても同じ結果になる。落とし済みの画像は落とし直さない
// - 画像は、置く前に WebP に直して縮める（幅 1600px・高さ 2400px まで）。元のままだと全部で 420MB を超え、
//   リポジトリに入れられない。元の画像は Scrapbox に残っている。頁に出すときは、さらに Astro が最適化する
// - 落とせなかった画像と動画は本文から外し、scripts/diary-missing.json に日付と URL を残す
// - 題のすぐ下の要約（取り込みのときに AI が書いたもの）は本文に入れず、frontmatter の summary にだけ残す
//
// 動画（Scrapbox の .mp4）は Scrapbox が外からの取得を断るので落とせない。
// 手で保存して public/media/diary/YYYY-MM-DD/<id>.mp4 に置き、その日を --force --date で写し直すと、本文に埋め込まれる。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const attachmentsArg = opt("--attachments");
const onlyDates = new Set();
for (let d; (d = opt("--date")) !== undefined; ) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    console.error(`--date は YYYY-MM-DD で書く: ${d}`);
    process.exit(1);
  }
  onlyDates.add(d);
}
const force = args.includes("--force");
if (force) args.splice(args.indexOf("--force"), 1);
const unknown = args.find((a) => a.startsWith("--"));
if (unknown || args.length > 1) {
  console.error(`分からない引数: ${unknown ?? args.slice(1).join(" ")}`);
  process.exit(1);
}
const dailyDir = path.resolve(args[0] ?? path.join(repo, "..", "ToLpaz-Life", "daily"));
const attachmentsDir = path.resolve(attachmentsArg ?? path.join(dailyDir, "..", "attachments"));

const contentDir = path.join(repo, "src", "content", "diary");
const assetsDir = path.join(repo, "src", "assets", "diary");
const videoDir = path.join(repo, "public", "media", "diary");
const missingFile = path.join(repo, "scripts", "diary-missing.json");

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif)$/i;
const VIDEO_EXT = /\.(mp4|mov|webm)$/i;
// リポジトリに置く画像の上限。本文の幅は 680px ほどなので、倍の密度の画面でも足りる
const IMAGE_MAX = { width: 1600, height: 2400 };
const IMAGE_QUALITY = 88;
const pad = (n) => String(n).padStart(2, "0");
const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

// ---------- vault を読む ----------

function listDaily(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listDaily(p));
    else if (/^\d{4}-\d{2}-\d{2}\.md$/.test(e.name)) out.push(p);
  }
  return out.sort();
}

// Scrapbox の記法のまま置かれている日（1行目が「YYYY/M/D 題」）を、整形済みの日と同じ形に直す。
// 決まりは vault の skill nippou に合わせた。文は足さない（要約は作らない）。
function fromScrapbox(text) {
  const inline = (s) =>
    s
      .replace(/\[[^\[\]]*\.icon(\*\d+)?\]/g, "")
      .replace(/\[(https?:\/\/[^\s\]]+)\]/g, (_, u) => (IMAGE_EXT.test(u) ? `![](${u})` : u))
      .replace(/\[(https?:\/\/\S+)\s+([^\]]+)\]/g, "[$2]($1)")
      .replace(/\[([^\]]+?)\s+(https?:\/\/[^\s\]]+)\]/g, "[$1]($2)")
      .replace(/\[\*+\s+([^\]]+)\]/g, "**$1**")
      .replace(/\[-\s+([^\]]+)\]/g, "~~$1~~")
      .replace(/\[\/\s+([^\]]+)\]/g, "*$1*")
      .replace(/\[([^\]\[]+)\](?!\()/g, "$1")
      .trimEnd();

  const lines = text.split("\n");
  const out = [`# ${lines[0].replace(/^\d{4}\/\d{1,2}\/\d{1,2}\s+/, "")}`, ""];
  const rows = lines.slice(1).map((l) => {
    const depth = l.match(/^[\t ]*/)[0].length;
    return { depth, raw: l.trim() };
  });

  let section = null; // 今日・明日以降は箇条書き、ほかは「見出し＋段落」
  let mode = null; // 直前に書いたものの種類（para / list / other）
  let lastDepth = 0;
  const push = (kind, line, depth = 0) => {
    // 種類か段落の深さが変わるところで空行を入れる。同じ深さの段落は、続けて一つの段落にする
    const joined = mode === kind && kind !== "other" && (kind === "list" || depth === lastDepth);
    if (!joined && out.at(-1) !== "") out.push("");
    out.push(line);
    mode = kind;
    lastDepth = depth;
  };

  rows.forEach((r, i) => {
    if (!r.raw) return;
    const strong = r.raw.replace(/\[[^\[\]]*\.icon(\*\d+)?\]/g, "").match(/^\[(\*+)\s+(.+)\]$/);
    const prev = r.raw.match(/^(?:昨日|前回)\[(\d{4})\/(\d{1,2})\/(\d{1,2})\s*([^\]]*)\]$/);
    if (r.depth === 0 && prev) {
      push("other", `前回: ${prev[1]}/${pad(prev[2])}/${pad(prev[3])} ${prev[4]}`.trimEnd());
    } else if (r.depth === 0 && strong && strong[1].length >= 3) {
      const name = inline(strong[2]);
      section = /^(本日のタスク|今日の生活|今日)$/.test(name) ? "今日" : /^明日以降/.test(name) ? "明日以降" : name;
      push("other", `## ${section}`);
    } else if (r.depth === 0 && strong) {
      push(section ? "other" : "list", section ? `### ${inline(strong[2])}` : `- ${inline(strong[2])}`);
    } else if (/^=+$/.test(r.raw)) {
      push("other", "---");
    } else if (section === "今日" || section === "明日以降") {
      push("list", `${"  ".repeat(Math.max(0, r.depth - 1))}- ${inline(r.raw)}`);
    } else {
      const next = rows.slice(i + 1).find((x) => x.raw);
      const body = inline(r.raw);
      if (!body) return;
      if (r.depth === 1 && next && next.depth > 1) push("other", `### ${body}`);
      else if (r.depth >= 3) push("list", `${"  ".repeat(r.depth - 3)}- ${body}`);
      else if (/^!\[\]\(\S+\)$/.test(body)) push("other", body);
      else push("para", body, r.depth);
    }
  });
  return out.join("\n") + "\n";
}

function readEntry(file) {
  const date = path.basename(file, ".md");
  let text = fs.readFileSync(file, "utf8").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const raw = !text.startsWith("# ");
  if (raw) {
    if (!/^\d{4}\/\d{1,2}\/\d{1,2}\s+\S/.test(text)) throw new Error(`${date}: 1行目が「# 題」でも「YYYY/M/D 題」でもない`);
    text = fromScrapbox(text);
  }
  const lines = text.split("\n");
  const title = lines[0].replace(/^#\s+/, "").trim();
  let i = 1;
  while (i < lines.length && !lines[i].trim()) i++;
  // 題のすぐ下の段落が要約。「前回:」や見出しや箇条書きから始まる日は、要約がない
  const summary = [];
  if (i < lines.length && !/^(前回[:：]|#|\s*[-*]\s|!\[)/.test(lines[i])) {
    while (i < lines.length && lines[i].trim()) summary.push(lines[i++].trim());
  }
  return { date, title, summary: summary.join(""), body: lines.slice(i), raw };
}

// ---------- 画像と動画 ----------

function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 4).toString("latin1") === "GIF8") return "gif";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (buf.subarray(4, 8).toString("latin1") === "ftyp") {
    return /^(avif|avis)/.test(buf.subarray(8, 12).toString("latin1")) ? "avif" : "mp4";
  }
  if (buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "webm";
  return null;
}

async function download(url) {
  let last = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(120_000) });
      if (!res.ok) {
        last = `HTTP ${res.status}`;
        if (res.status < 500 && res.status !== 429) break; // 断られたものは繰り返さない
      } else {
        return { buf: Buffer.from(await res.arrayBuffer()) };
      }
    } catch (e) {
      last = e.cause?.code ?? e.name ?? String(e);
    }
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }
  return { error: last };
}

// URL から、手元に置くときの名前の幹（拡張子なし）を決める
function stemOf(url) {
  const u = new URL(url);
  const parts = u.pathname.split("/").filter(Boolean);
  const base = decodeURIComponent(parts.at(-1)).replace(/\.[a-z0-9]+$/i, "");
  // Discord の添付は名前がどれも image.png なので、添付の番号を頭に付ける
  const stem = u.hostname.endsWith("discordapp.com") || u.hostname.endsWith("discord.com") ? `${parts.at(-2)}-${base}` : base;
  return stem.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "file";
}

// 画像は WebP に直して置く。動く GIF と動画は中身をそのまま置く。置いたファイルの名前を返す
async function store(buf, kind, dir, stem) {
  let name = `${stem}.${kind}`;
  if (kind !== "mp4" && kind !== "webm" && kind !== "gif") {
    buf = await sharp(buf)
      .rotate()
      .resize({ ...IMAGE_MAX, fit: "inside", withoutEnlargement: true })
      .webp({ quality: IMAGE_QUALITY })
      .toBuffer();
    name = `${stem}.webp`;
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), buf);
  return name;
}

const findLocal = (dir, stem) => {
  if (!fs.existsSync(dir)) return null;
  return fs.readdirSync(dir).find((n) => n.replace(/\.[a-z0-9]+$/i, "") === stem) ?? null;
};

const stats = { imageKept: 0, imageNew: 0, imageLocal: 0, videoKept: 0, videoNew: 0 };
const missing = [];

// 一つのメディアを手元に用意して、本文に書く文字列を返す。用意できなければ null
async function resolveMedia(date, url, alt) {
  const isVideo = VIDEO_EXT.test(new URL(url).pathname);
  const stem = stemOf(url);
  const dir = path.join(isVideo ? videoDir : assetsDir, date);
  let name = findLocal(dir, stem);
  if (name) {
    stats[isVideo ? "videoKept" : "imageKept"]++;
  } else {
    const got = await download(url);
    const kind = got.buf ? sniff(got.buf) : null;
    const ok = kind && (isVideo ? kind === "mp4" || kind === "webm" : kind !== "mp4" && kind !== "webm");
    if (!ok) {
      missing.push({ date, url, kind: isVideo ? "video" : "image", reason: got.error ?? "画像でも動画でもない中身が返った" });
      return null;
    }
    name = await store(got.buf, kind, dir, stem);
    stats[isVideo ? "videoNew" : "imageNew"]++;
  }
  return isVideo
    ? `<video controls preload="metadata" src="/media/diary/${date}/${name}"></video>`
    : `![${alt}](../../assets/diary/${date}/${name})`;
}

// Obsidian の埋め込み（![[名前.png]]）は attachments から写す
async function resolveEmbed(date, target) {
  const file = target.split("|")[0].trim();
  const src = path.join(attachmentsDir, file);
  if (!IMAGE_EXT.test(file) || !fs.existsSync(src)) {
    missing.push({ date, url: `![[${target}]]`, kind: "embed", reason: IMAGE_EXT.test(file) ? "attachments に実体がない" : "画像ではない埋め込み" });
    return null;
  }
  const stem = path.basename(file, path.extname(file)).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "file";
  const dir = path.join(assetsDir, date);
  let name = findLocal(dir, stem);
  if (!name) {
    const buf = fs.readFileSync(src);
    const kind = sniff(buf);
    if (!kind || kind === "mp4" || kind === "webm") {
      missing.push({ date, url: `![[${target}]]`, kind: "embed", reason: "画像として読めない" });
      return null;
    }
    name = await store(buf, kind, dir, stem);
  }
  stats.imageLocal++;
  return `![](../../assets/diary/${date}/${name})`;
}

// ---------- 本文の書き換え ----------

const escTilde = (s) => s.replace(/(?<![~\\])~(?!~)/g, "\\~"); // 一つだけの ~ は打ち消し線にしない
const escLabel = (s) => escTilde(s).replace(/([\[\]])/g, "\\$1");

function makeTextRewriter(titles) {
  // 「YYYY/M/D 題」が日報の題と合うとき、その日の頁へのリンクにする。「前回:」の行は日付だけでもつなぐ
  return (text, date, isPrevLine) => {
    let out = "";
    let pos = 0;
    for (const m of text.matchAll(/(?<![\d/])(\d{4})\/(\d{1,2})\/(\d{1,2})(?!\d)/g)) {
      if (m.index < pos) continue;
      const target = isoOf(m[1], m[2], m[3]);
      if (target === date || !titles.has(target)) continue;
      const after = text.slice(m.index + m[0].length);
      const title = titles.get(target);
      let label = null;
      if (after.startsWith(` ${title}`)) label = `${m[0]} ${title}`;
      else if (isPrevLine) label = (m[0] + after).trimEnd();
      if (!label) continue;
      out += escTilde(text.slice(pos, m.index)) + `[${escLabel(label)}](/diary/${target}/)`;
      pos = m.index + label.length;
    }
    return out + escTilde(text.slice(pos));
  };
}

// 行を「そのまま残すところ（リンク・画像・URL）」と「地の文」に分ける
const TOKEN = /(!\[\[[^\]]+\]\])|(!?\[[^\]]*\]\([^)\s]+\))|(<https?:\/\/[^>\s]+>)|(https?:\/\/[^\s<>]+)/g;

async function rewriteLine(line, date, rewriteText) {
  const isPrevLine = /^前回[:：]/.test(line);
  let out = "";
  let pos = 0;
  let droppedMedia = false;
  for (const m of line.matchAll(TOKEN)) {
    out += rewriteText(line.slice(pos, m.index), date, isPrevLine);
    pos = m.index + m[0].length;
    let piece = m[0];
    if (m[1]) {
      piece = await resolveEmbed(date, m[1].slice(3, -2));
    } else if (m[2]?.startsWith("!")) {
      const [, alt, url] = m[2].match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      if (/^https?:\/\//.test(url)) piece = await resolveMedia(date, url, alt);
    } else if (m[4]) {
      // 文の終わりの句読点や閉じ括弧は URL に含めない
      let url = m[4];
      let tail = "";
      for (;;) {
        const c = url.at(-1);
        const unbalanced = c === ")" && url.split(")").length > url.split("(").length;
        if (!/[.,;:!?'"]/.test(c) && !unbalanced) break;
        tail = c + tail;
        url = url.slice(0, -1);
      }
      const { hostname, pathname } = new URL(url);
      const isFile = hostname === "scrapbox.io" && pathname.startsWith("/files/");
      piece = isFile && (IMAGE_EXT.test(pathname) || VIDEO_EXT.test(pathname)) ? await resolveMedia(date, url, "") : `<${url}>`;
      if (piece !== null) piece += tail;
    }
    if (piece === null) droppedMedia = true;
    else out += piece;
  }
  out += rewriteText(line.slice(pos), date, isPrevLine);
  // 落とせなかったものだけの行は、行ごと外す
  return droppedMedia && !out.trim() ? null : out;
}

// 中身のない見出し（空の「明日以降」など）を外し、空行をまとめる
function tidy(lines) {
  const level = (l) => l.match(/^(#{1,6})\s/)?.[1].length ?? 0;
  let kept = lines.map((l) => l.trimEnd());
  let droppedHeadings = 0;
  // 小見出しが全部外れて空になった見出しも外すので、変わらなくなるまで繰り返す
  for (let before = -1; before !== kept.length; ) {
    before = kept.length;
    kept = kept.filter((l, i) => {
      const lv = level(l);
      if (!lv) return true;
      const next = kept.slice(i + 1).find((x) => x.trim());
      return next !== undefined && !(level(next) && level(next) <= lv);
    });
    droppedHeadings += before - kept.length;
  }
  const text = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { text, droppedHeadings };
}

// ---------- 本体 ----------

if (!fs.existsSync(dailyDir)) {
  console.error(`日報の場所が見つからない: ${dailyDir}`);
  process.exit(1);
}
const entries = listDaily(dailyDir).map(readEntry);
if (entries.length === 0) {
  console.error(`日報が1本もない: ${dailyDir}`);
  process.exit(1);
}
// 日報どうしのリンクの行き先。vault の日と、サイトに直接書かれた日の両方
fs.mkdirSync(contentDir, { recursive: true });
const titles = new Map();
for (const n of fs.readdirSync(contentDir)) {
  if (!/^\d{4}-\d{2}-\d{2}\.md$/.test(n)) continue;
  const m = fs.readFileSync(path.join(contentDir, n), "utf8").match(/^title:\s*(.*?)\s*$/m);
  let title = m?.[1] ?? "";
  try {
    if (title.startsWith('"')) title = JSON.parse(title);
  } catch {}
  titles.set(n.slice(0, -3), title);
}
for (const e of entries) titles.set(e.date, e.title);
const rewriteText = makeTextRewriter(titles);

const absent = [...onlyDates].filter((d) => !entries.some((e) => e.date === d));
if (absent.length) {
  console.error(`vault にない日: ${absent.join(", ")}`);
  process.exit(1);
}
// 写すのは、サイトにまだない日だけ。--force のときは、既にある日も vault の中身で上書きする
const targets = entries.filter((e) => {
  if (onlyDates.size && !onlyDates.has(e.date)) return false;
  return force || !fs.existsSync(path.join(contentDir, `${e.date}.md`));
});

const added = [];
const overwritten = [];
let droppedHeadings = 0;
const POOL = 6;
let cursor = 0;
await Promise.all(
  Array.from({ length: POOL }, async () => {
    while (cursor < targets.length) {
      const e = targets[cursor++];
      const lines = [];
      for (const line of e.body) {
        const r = await rewriteLine(line, e.date, rewriteText);
        if (r !== null) lines.push(r);
      }
      const t = tidy(lines);
      droppedHeadings += t.droppedHeadings;
      const front = [`date: ${e.date}`, `title: ${JSON.stringify(e.title)}`];
      if (e.summary) front.push(`summary: ${JSON.stringify(e.summary)}`);
      const md = `---\n${front.join("\n")}\n---\n\n${t.text}\n`;
      const dest = path.join(contentDir, `${e.date}.md`);
      if (!fs.existsSync(dest)) {
        fs.writeFileSync(dest, md);
        added.push(e.date);
      } else if (fs.readFileSync(dest, "utf8").replace(/\r\n/g, "\n") !== md) {
        fs.writeFileSync(dest, md);
        overwritten.push(e.date);
      }
    }
  }),
);

// 落とせなかったものの記録。今回写した日の分だけ入れ替え、ほかの日の記録は残す
const done = new Set(targets.map((e) => e.date));
const before = fs.existsSync(missingFile) ? JSON.parse(fs.readFileSync(missingFile, "utf8")) : [];
const allMissing = [...before.filter((m) => !done.has(m.date)), ...missing].sort((a, b) => (a.date + a.url).localeCompare(b.date + b.url));
const missingJson = JSON.stringify(allMissing, null, 2) + "\n";
if (!fs.existsSync(missingFile) || fs.readFileSync(missingFile, "utf8").replace(/\r\n/g, "\n") !== missingJson) fs.writeFileSync(missingFile, missingJson);

const siteOnly = [...titles.keys()].filter((d) => !entries.some((e) => e.date === d));
console.log(`vault の日報 ${entries.length} 本（${entries[0].date} 〜 ${entries.at(-1).date}）。サイトの日報 ${titles.size} 本（うち vault にない日 ${siteOnly.length} 本）`);
console.log(`新しく写した ${added.length} 本、上書きした ${overwritten.length} 本、触らなかった ${entries.length - added.length - overwritten.length} 本${force ? "" : "（既にある日は --force のときだけ上書きする）"}`);
if (added.length) console.log(`  新しく写した日: ${added.sort().join(", ")}`);
if (overwritten.length) console.log(`  上書きした日: ${overwritten.sort().join(", ")}`);
if (targets.length) {
  console.log(`今回写した日の画像 ${stats.imageKept + stats.imageNew + stats.imageLocal} 個（落とし済み ${stats.imageKept}、今回落とした ${stats.imageNew}、attachments から ${stats.imageLocal}）、動画 ${stats.videoKept + stats.videoNew} 本`);
  console.log(`中身のない見出しを外した数 ${droppedHeadings}`);
  const rawDays = targets.filter((e) => e.raw).map((e) => e.date);
  if (rawDays.length) console.log(`Scrapbox の記法のまま置かれていた日（機械で直した）: ${rawDays.join(", ")}`);
}
if (allMissing.length) {
  console.log(`落とせず本文から外したもの ${allMissing.length} 個（scripts/diary-missing.json。今回の分は ${missing.length} 個）`);
  for (const m of missing) console.log(`  ${m.date} ${m.kind} ${m.reason} ${m.url}`);
}
