// URL を札にする変換の本体。ファイルには触らない（控えの置き場所は、使う側が渡す）。
// サイトのビルドは remark-linkcard.mjs（控えを src/data/linkcards.json に置く）から、
// ネットに置いたエディタは editor/render-web.mjs（控えを同梱して、足した分は覚えておくだけ）から使う。
// YouTube の URL は remark-youtube-core.mjs の持ち場なので、ここでは触らない（先にあちらを通す）。
import { youtubeId, isBareLink, splitParagraph } from "./remark-youtube-core.mjs";

const TIMEOUT = 5000; // 一つの頁を待つ長さ
const HEAD_BYTES = 512 * 1024; // 頁の頭をここまで読む（題や画像の指定は <head> にある）
const RETRY_AFTER = 10 * 60_000; // 取れなかった URL を、次に取り直すまでの間
const UA = "Mozilla/5.0 (compatible; linkcard/1.0)"; // 誰のものか分からない、一般的な名前にしておく

const X_HOSTS = new Set(["x.com", "twitter.com", "mobile.twitter.com"]);

/** 札にできそうな URL か。http と https の、名前の付いた外の住所だけ（手元の住所や数字の住所は見に行かない） */
export function cardable(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const host = u.hostname;
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || /^[\d.]+$/.test(host) || host.startsWith("[")) return false;
  return !youtubeId(url);
}

function xStatus(u) {
  const m = u.pathname.match(/^\/([A-Za-z0-9_]{1,20})\/status(?:es)?\/(\d+)/);
  return m ? { user: m[1], id: m[2] } : null;
}

// ---------- 字の手入れ ----------

const NAMED = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ",
  hellip: "…", mdash: "—", ndash: "–", middot: "·", bull: "•", laquo: "«", raquo: "»",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", copy: "©", reg: "®", trade: "™", yen: "¥", times: "×", deg: "°",
};
const codePoint = (n) => (Number.isInteger(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "");

/** HTML の字の参照（&amp; や &#x3042;）を字に戻す */
export function decodeEntities(s) {
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z][a-z0-9]*));/gi, (all, hex, dec, name) =>
    hex ? codePoint(parseInt(hex, 16)) : dec ? codePoint(parseInt(dec, 10)) : (Object.hasOwn(NAMED, name) ? NAMED[name] : Object.hasOwn(NAMED, name.toLowerCase()) ? NAMED[name.toLowerCase()] : all),
  );
}

/** 空白と改行を一つの空白にまとめ、長すぎるものは切る */
function tidy(s, max) {
  const chars = [...String(s ?? "").replace(/[\s\u0000-\u001f\u007f\u200b\u2028\u2029\ufeff]+/g, " ").trim()];
  return chars.length > max ? chars.slice(0, max - 1).join("").trimEnd() + "…" : chars.join("");
}

/** 画像の URL。http と https だけを通す */
function imageUrl(src, base) {
  if (!src) return "";
  try {
    const u = new URL(src.trim(), base);
    return (u.protocol === "http:" || u.protocol === "https:") && u.href.length <= 2000 ? u.href : "";
  } catch {
    return "";
  }
}

// ---------- 頁から札の中身を読む ----------

// 機械を止める頁や、エラーの頁の題。頁は返ってきているが、中身ではないので札にしない
const NOT_A_PAGE = /^(client challenge|just a moment|attention required|access denied|are you a robot|robot check|security check|403 forbidden|404 not found|page not found|not found)\b/i;

const TAG = (name) => new RegExp(`<${name}\\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, "gi");
const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function attrs(text) {
  const out = Object.create(null);
  for (const m of text.matchAll(ATTR)) {
    const key = m[1].toLowerCase();
    if (!(key in out)) out[key] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/**
 * 頁の HTML から札の中身を読む。og:*、なければ twitter:*、<title>、meta description。
 * 返すのは { title, description?, image?, site? }。題が読めなければ null（札にしない）
 */
export function parseMeta(html, pageUrl) {
  const meta = Object.create(null);
  for (const m of html.matchAll(TAG("meta"))) {
    const a = attrs(m[1]);
    const key = (a.property || a.name || "").toLowerCase();
    if (key && a.content && !(key in meta)) meta[key] = a.content;
  }
  const pick = (...keys) => keys.map((k) => meta[k]).find((v) => v && v.trim()) ?? "";
  const inTitle = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? "";

  const title = tidy(pick("og:title", "twitter:title") || decodeEntities(inTitle.replace(/<[^>]*>/g, "")), 160);
  if (!title || NOT_A_PAGE.test(title)) return null;
  const out = { title };
  const description = tidy(pick("og:description", "twitter:description", "description"), 120);
  if (description && description !== title) out.description = description;
  const image = imageUrl(pick("og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"), pageUrl);
  if (image) out.image = image;
  const site = tidy(pick("og:site_name"), 60);
  if (site) out.site = site;
  return out;
}

/** 文字コードを決める。header、なければ頁の頭の <meta charset>、どちらもなければ UTF-8 */
function charsetOf(contentType, ascii, bytes) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return "utf-8";
  return (
    contentType.match(/charset\s*=\s*["']?\s*([\w.:-]+)/i)?.[1] ??
    ascii.slice(0, 4096).match(/<meta\b[^>]*?charset\s*=\s*["']?\s*([\w.:-]+)/i)?.[1] ??
    "utf-8"
  );
}

function decode(bytes, charset) {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes); // 知らない名前の文字コードは、UTF-8 として読む
  }
}

/** 頁の頭（</head> まで、長くても HEAD_BYTES まで）を読む。返すのは、バイトの並びと、それを一字一バイトで並べた字 */
async function readHead(res) {
  const chunks = [];
  let size = 0;
  let ascii = "";
  const reader = res.body.getReader();
  try {
    while (size < HEAD_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      const from = Math.max(0, ascii.length - 8);
      for (let i = 0; i < value.length; i += 8192) ascii += String.fromCharCode(...value.subarray(i, i + 8192));
      if (/<\/head\s*>|<body\b/i.test(ascii.slice(from))) break;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  return { bytes, ascii };
}

async function fetchPage(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "accept-language": "ja,en;q=0.8" },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) {
    res.body?.cancel().catch(() => {});
    return res.status === 404 || res.status === 410 ? null : undefined;
  }
  const type = res.headers.get("content-type") ?? "";
  if (type && !/html/i.test(type)) {
    res.body?.cancel().catch(() => {});
    return null; // 頁ではないもの（PDF、画像など）は、札にしない
  }
  const { bytes, ascii } = await readHead(res);
  return parseMeta(decode(bytes, charsetOf(type, ascii, bytes)), res.url || url);
}

// X の投稿は、頁の HTML から中身を読めない。埋め込み用の公開の口（鍵が要らない）で、本文と投稿者を引く
async function fetchXPost({ user, id }) {
  const post = `https://twitter.com/${user}/status/${id}`;
  const res = await fetch(`https://publish.twitter.com/oembed?omit_script=1&dnt=1&url=${encodeURIComponent(post)}`, {
    headers: { "user-agent": UA },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) {
    res.body?.cancel().catch(() => {});
    return res.status === 401 || res.status === 403 || res.status === 404 ? null : undefined; // 消えた投稿、鍵のかかった投稿
  }
  const j = await res.json();
  const body = String(j.html ?? "").match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? "";
  const text = decodeEntities(body.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, ""))
    .replace(/(?:https?:\/\/t\.co\/\w+|pic\.twitter\.com\/\w+)/g, " "); // 短くした URL は、読んでも分からないので外す
  const handle = String(j.author_url ?? "").match(/\/([A-Za-z0-9_]+)\/?$/)?.[1] ?? user;
  const name = tidy(j.author_name, 60);
  const out = { title: tidy(name ? `${name} (@${handle})` : `@${handle}`, 160), site: "X" };
  const description = tidy(text, 120);
  if (description) out.description = description;
  return out;
}

/** 札の中身を引く。もうない頁・札にできない頁は null、通信の失敗は undefined */
export async function fetchLinkMeta(url) {
  try {
    const u = new URL(url);
    const x = X_HOSTS.has(u.hostname.replace(/^www\./, "")) ? xStatus(u) : null;
    return x ? await fetchXPost(x) : await fetchPage(url);
  } catch {
    return undefined; // 通信の失敗は控えない。次に引き直す
  }
}

// ---------- 札 ----------

// 外から取った字は、必ずここを通してから HTML に入れる
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function card(url, meta) {
  // 画像は外のサイトのものを直に読む。読めなかったら、枠ごと外して文字だけの札にする
  const image = imageUrl(meta.image, url);
  const thumb = image
    ? `<span class="lc-thumb"><img src="${esc(image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></span>`
    : "";
  const desc = meta.description ? `<span class="lc-desc">${esc(meta.description)}</span>` : "";
  return (
    `<a class="lc" href="${esc(url)}" target="_blank" rel="noopener">` +
    thumb +
    `<span class="lc-text"><span class="lc-title">${esc(meta.title)}</span>${desc}<span class="lc-site">${esc(meta.site || hostOf(url))}</span></span>` +
    `</a>`
  );
}

/**
 * 控えの置き場所を渡して、変換の部品を作る。
 * load()      控え（URL → { title, description?, image?, site? }。札にしない URL は null）を返す。足した分は、このオブジェクトに書き込む
 * save(控え)  控えが増えたときに呼ぶ（省ける）
 * fetchMeta   札の中身を引く口（省けば、その頁を取りに行く）
 */
export function createRemarkLinkcard({ load, save, fetchMeta = fetchLinkMeta }) {
  const asking = new Map(); // いま引いている URL。同じ URL を重ねて引かない
  const failed = new Map(); // 引けなかった URL。打つたびに引き直して待たされないよう、しばらくは引かない
  const ask = (url) => {
    if (Date.now() - (failed.get(url) ?? -Infinity) < RETRY_AFTER) return undefined;
    if (!asking.has(url))
      asking.set(
        url,
        Promise.resolve(fetchMeta(url))
          .catch(() => undefined)
          .then((meta) => {
            asking.delete(url);
            if (meta === undefined) failed.set(url, Date.now());
            return meta;
          }),
      );
    return asking.get(url);
  };
  const isBareUrl = (node) => isBareLink(node) && cardable(node.url);

  return () => async (tree) => {
    // 先に、URL をそのまま置いたリンクを全部拾う。札にできるかは、中身を引いてからでないと分からない
    const urls = new Set();
    const collect = (node) => (isBareUrl(node) ? urls.add(node.url) : node.children?.forEach(collect));
    collect(tree);
    if (!urls.size) return;

    const c = load();
    const missing = [...urls].filter((url) => !(url in c));
    if (missing.length) {
      const got = await Promise.all(missing.map(ask));
      let changed = false;
      missing.forEach((url, i) => {
        if (got[i] === undefined || url in c) return;
        c[url] = got[i];
        changed = true;
      });
      if (changed) save?.(c);
    }

    // 題が分かった URL だけを替える。分からなかったものは、元のリンクのまま（段落も分けない）
    const known = (node) => isBareUrl(node) && !!c[node.url]?.title;
    const walk = (node) => {
      if (!node.children) return;
      node.children = node.children.flatMap((child) => {
        if (child.type === "paragraph") {
          const split = splitParagraph(child, known, (html, link) => (html.value = card(link.url, c[link.url])));
          if (split) {
            split.forEach(walk);
            return split;
          }
        }
        // 文の中の URL は、URL の代わりに題を出す
        if (known(child)) child.children = [{ type: "text", value: c[child.url].title }];
        else walk(child);
        return [child];
      });
    };
    walk(tree);
  };
}
