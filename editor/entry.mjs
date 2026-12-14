// 日報の .md（frontmatter と本文）を、エディタが扱う形（題・下書き・本文）に読み、書き戻す。
// ファイルにも git にも触らない。保存先を替えても（store-local → GitHub API）、そのまま使う。
//
// 守ること：エディタが知らない frontmatter の行（summary・tags など）は、一字も変えずに残す。
// thumbnail（サムネ）は、公開のときに選ぶ。空なら本文の最初の画像、"icon" ならアイコン、パスならその画像。
// 何も変えずに保存したら、ファイルは書き換えない（sameView で見分ける）。

const FRONTMATTER = /^---\n([\s\S]*?)\n---(?:\n|$)/;

// 本文は、頭の空行と末尾の空白を落とした形で比べ、書く
export const tidyBody = (s) => s.replace(/\r\n?/g, "\n").replace(/^\n+/, "").replace(/\s+$/, "");

export const isDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

function readThumbnail(fm) {
  const line = fm.find((l) => /^thumbnail:/.test(l));
  return line ? line.replace(/^thumbnail:\s*/, "").trim().replace(/^(["'])(.*)\1$/, "$2") : "";
}

function readTitle(fm) {
  const line = fm.find((l) => /^title:/.test(l));
  if (!line) return "";
  const v = line.replace(/^title:\s*/, "").trim();
  if (v.startsWith('"')) {
    try {
      return JSON.parse(v);
    } catch {
      return v.replace(/^"|"$/g, "");
    }
  }
  if (v.startsWith("'")) return v.replace(/^'|'$/g, "").replaceAll("''", "'");
  return v;
}

export function parseEntry(raw) {
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const text = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const m = text.match(FRONTMATTER);
  const fm = m ? m[1].split("\n") : [];
  return {
    eol,
    fm,
    title: readTitle(fm),
    draft: fm.some((l) => /^draft:\s*true\s*$/.test(l)),
    thumbnail: readThumbnail(fm),
    body: tidyBody(m ? text.slice(m[0].length) : text),
  };
}

export const sameView = (a, b) =>
  a.title === b.title && !!a.draft === !!b.draft && (a.thumbnail ?? "") === (b.thumbnail ?? "") && tidyBody(a.body) === tidyBody(b.body);

// prev は、既にあるファイルを parseEntry したもの（新しい日なら null）
export function serializeEntry(date, view, prev) {
  const fm = prev?.fm.length ? [...prev.fm] : [`date: ${date}`];
  const titleLine = `title: ${JSON.stringify(view.title)}`;
  const ti = fm.findIndex((l) => /^title:/.test(l));
  if (ti < 0) fm.splice(fm.findIndex((l) => /^date:/.test(l)) + 1, 0, titleLine);
  else if (!prev || prev.title !== view.title) fm[ti] = titleLine;

  const di = fm.findIndex((l) => /^draft:/.test(l));
  if (view.draft) {
    if (di < 0) fm.push("draft: true");
    else fm[di] = "draft: true";
  } else if (di >= 0 && /^draft:\s*true/.test(fm[di])) {
    fm.splice(di, 1);
  }

  const thumb = view.thumbnail ?? "";
  if (thumb !== (prev?.thumbnail ?? "")) {
    const hi = fm.findIndex((l) => /^thumbnail:/.test(l));
    if (!thumb) hi >= 0 && fm.splice(hi, 1);
    else if (hi < 0) fm.push(`thumbnail: ${JSON.stringify(thumb)}`);
    else fm[hi] = `thumbnail: ${JSON.stringify(thumb)}`;
  }
  return `---\n${fm.join("\n")}\n---\n\n${tidyBody(view.body)}\n`.replaceAll("\n", prev?.eol ?? "\n");
}

// 本文と frontmatter が指している画像（src/assets/diary/ の下）を、[日付, 名前] で返す
export function referencedImages(raw) {
  const seen = new Map();
  for (const m of raw.matchAll(/\.\.\/\.\.\/assets\/diary\/(\d{4}-\d{2}-\d{2})\/([A-Za-z0-9_-][A-Za-z0-9_.-]*)/g)) {
    seen.set(`${m[1]}/${m[2]}`, [m[1], m[2]]);
  }
  return [...seen.values()];
}

// 本文の中の [[語]] を集める
export function termsIn(text) {
  return [...text.matchAll(/\[\[([^\[\]\n]+)\]\]/g)].map((m) => m[1].trim()).filter(Boolean);
}
