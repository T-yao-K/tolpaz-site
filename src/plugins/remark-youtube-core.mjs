// YouTube の URL を札にする変換の本体。ファイルには触らない（題の控えの置き場所は、使う側が渡す）。
// サイトのビルドは remark-youtube.mjs（控えを src/data/youtube.json に置く）から、
// ネットに置いたエディタは editor/render-web.mjs（控えを同梱して、足した分は覚えておくだけ）から使う。

const ID = /^[\w-]{11}$/;

/** URL から動画の ID を取り出す。YouTube でなければ null */
export function youtubeId(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:live|shorts|embed)\/([^/]+)/);
      if (m) id = m[1];
    }
  }
  return id && ID.test(id) ? id : null;
}

/** 題と投稿者を引く。見られない動画は null、通信の失敗は undefined */
export async function fetchYoutubeMeta(id) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return res.status === 401 || res.status === 403 || res.status === 404 ? null : undefined;
    const j = await res.json();
    return { title: j.title ?? "", author: j.author_name ?? "" };
  } catch {
    return undefined; // 通信の失敗は控えない。次に引き直す
  }
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function card(url, id, meta) {
  // meta が null：非公開・削除で見られない動画。サムネも消えているので、絵は出さない
  if (meta === null)
    return (
      `<a class="yt yt-gone" href="${esc(url)}" target="_blank" rel="noopener">` +
      `<span class="yt-thumb"></span><span class="yt-text"><span class="yt-author">見られなくなった動画</span></span></a>`
    );
  const title = meta?.title ? `<span class="yt-title">${esc(meta.title)}</span>` : "";
  const author = meta?.author ? `<span class="yt-author">${esc(meta.author)}</span>` : "";
  const text = title || author ? `<span class="yt-text">${title}${author}</span>` : "";
  return (
    `<a class="yt${text ? "" : " yt-bare"}" href="${esc(url)}" target="_blank" rel="noopener">` +
    `<span class="yt-thumb"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" decoding="async" width="480" height="360"></span>` +
    text +
    `</a>`
  );
}

/** URL をそのまま置いたリンクか。[題](URL) と書いたものは、書いた人の言葉を残すので当たらない */
export const isBareLink = (node) => node.type === "link" && node.children.map((c) => c.value ?? "").join("") === node.url;

const isBareYoutube = (node) => isBareLink(node) && !!youtubeId(node.url);

/**
 * 段落を行（改行で区切ったまとまり）に分け、札にするリンク（test に当たるもの）だけの行を札に、ほかの行を段落に戻す。札がなければ null。
 * 札の中身を入れる節（html）と元のリンクは、onCard に渡す。リンクの札（remark-linkcard-core.mjs）も、ここを使う
 */
export function splitParagraph(node, test, onCard) {
  const lines = [[]];
  for (const c of node.children) c.type === "break" ? lines.push([]) : lines.at(-1).push(c);
  const sole = (line) => {
    const kids = line.filter((c) => !(c.type === "text" && !c.value.trim()));
    return kids.length === 1 && test(kids[0]) ? kids[0] : null;
  };
  if (!lines.some(sole)) return null;
  const out = [];
  let buf = [];
  const flush = () => {
    if (buf.length) out.push({ type: "paragraph", children: buf.flatMap((l, i) => (i ? [{ type: "break" }, ...l] : l)) });
    buf = [];
  };
  for (const line of lines) {
    const link = sole(line);
    if (!link) {
      buf.push(line);
      continue;
    }
    flush();
    const html = { type: "html", value: "" };
    onCard(html, link);
    out.push(html);
  }
  flush();
  return out;
}

/**
 * 題の控えの置き場所を渡して、変換の部品を作る。
 * load()      控え（動画の ID → { title, author }。見られない動画は null）を返す。足した分は、このオブジェクトに書き込む
 * save(控え)  控えが増えたときに呼ぶ（省ける）
 * fetchMeta   題を引く口（省けば YouTube の oEmbed）
 */
export function createRemarkYoutube({ load, save, fetchMeta = fetchYoutubeMeta }) {
  return () => async (tree) => {
    const found = []; // 札にするもの
    const inline = []; // 文の中の URL。URL の代わりに題を出す
    const walk = (node) => {
      if (!node.children) return;
      node.children = node.children.flatMap((child) => {
        if (child.type === "paragraph") {
          const split = splitParagraph(child, isBareYoutube, (node, link) => found.push({ node, url: link.url, id: youtubeId(link.url) }));
          if (split) {
            split.forEach(walk);
            return split;
          }
        }
        if (isBareYoutube(child)) inline.push({ link: child, id: youtubeId(child.url) });
        else walk(child);
        return [child];
      });
    };
    walk(tree);
    if (!found.length && !inline.length) return;

    const c = load();
    const missing = [...new Set([...found, ...inline].map((f) => f.id))].filter((id) => !(id in c));
    if (missing.length) {
      let changed = false;
      for (const id of missing) {
        const meta = await fetchMeta(id);
        if (meta !== undefined) {
          c[id] = meta;
          changed = true;
        }
      }
      if (changed) save?.(c);
    }
    for (const f of found) f.node.value = card(f.url, f.id, c[f.id]);
    for (const f of inline) if (c[f.id]?.title) f.link.children = [{ type: "text", value: `▶ ${c[f.id].title}` }];
  };
}
