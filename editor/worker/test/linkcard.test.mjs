// リンクの札（../../../src/plugins/remark-linkcard-core.mjs）の試験。外には取りに行かない（fetch と、中身を引く口を差し替える）。
import test from "node:test";
import assert from "node:assert/strict";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeStringify from "rehype-stringify";
import { remarkBreaks } from "../../../src/plugins/remark-breaks.mjs";
import { createRemarkLinkcard, parseMeta, fetchLinkMeta, cardable } from "../../../src/plugins/remark-linkcard-core.mjs";

function renderer(pages) {
  const cache = {};
  const asked = [];
  const plugin = createRemarkLinkcard({
    load: () => cache,
    fetchMeta: async (url) => (asked.push(url), pages[url]),
  });
  const p = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkBreaks)
    .use(plugin)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeStringify);
  return { cache, asked, render: async (md) => String((await p.process(md)).value) };
}

test("行だけの URL は札に、文の途中の URL は題に、[文字](URL) はそのまま", async () => {
  const { render } = renderer({ "https://example.com/a": { title: "頁の題", description: "説明", image: "https://example.com/a.png", site: "見本" } });
  const html = await render("前の行\nhttps://example.com/a\n後の行\n\n文の途中の https://example.com/a も\n\n[自分の言葉](https://example.com/a)\n\n<https://example.com/a>");
  assert.equal(html.match(/<a class="lc"/g).length, 2);
  assert.match(html, /<p>前の行<\/p>\n?<a class="lc" href="https:\/\/example\.com\/a" target="_blank" rel="noopener"><span class="lc-thumb"><img src="https:\/\/example\.com\/a\.png" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this\.parentNode\.remove\(\)"><\/span><span class="lc-text"><span class="lc-title">頁の題<\/span><span class="lc-desc">説明<\/span><span class="lc-site">見本<\/span><\/span><\/a>\n?<p>後の行<\/p>/);
  assert.match(html, /<p>文の途中の <a href="https:\/\/example\.com\/a">頁の題<\/a> も<\/p>/);
  assert.match(html, /<a href="https:\/\/example\.com\/a">自分の言葉<\/a>/);
});

test("画像もサイト名もない頁は、文字だけの札にドメインを出す", async () => {
  const { render } = renderer({ "https://www.example.com/a": { title: "題だけ" } });
  assert.equal(
    await render("https://www.example.com/a"),
    '<a class="lc" href="https://www.example.com/a" target="_blank" rel="noopener"><span class="lc-text"><span class="lc-title">題だけ</span><span class="lc-site">example.com</span></span></a>',
  );
});

test("外から取った字は、そのまま HTML にならない", async () => {
  const evil = '"><script>alert(1)</script><img src=x onerror=alert(2)>';
  const { render } = renderer({
    "https://example.com/x": { title: evil, description: evil, site: evil, image: "javascript:alert(3)" },
    "https://example.com/y": { title: "題", image: 'https://example.com/a.png"onload="alert(4)' },
  });
  const html = await render("https://example.com/x\n\n文の途中の https://example.com/x も\n\nhttps://example.com/y");
  assert.doesNotMatch(html, /<script|<img src="?x|javascript:|" ?onload=/);
  assert.equal(html.match(/<img /g).length, 1); // y の画像だけ。x の javascript: は出さない
  assert.match(html, /<span class="lc-title">">&#x3C;script>alert\(1\)&#x3C;\/script>&#x3C;img src=x onerror=alert\(2\)><\/span>/);
  assert.match(html, /<img src="https:\/\/example\.com\/a\.png%22onload=%22alert\(4\)" alt=""/); // 引用符は URL の字（%22）になり、属性を抜け出せない
});

test("もうない頁（null）は控えて元のリンクのまま、取れなかった頁（undefined）は控えない", async () => {
  const { render, cache, asked } = renderer({ "https://example.com/gone": null, "https://example.com/down": undefined });
  const md = "一行目\nhttps://example.com/gone\nhttps://example.com/down";
  const plain = '<p>一行目<br>\n<a href="https://example.com/gone">https://example.com/gone</a><br>\n<a href="https://example.com/down">https://example.com/down</a></p>';
  assert.equal(await render(md), plain);
  assert.deepEqual(cache, { "https://example.com/gone": null });
  assert.equal(await render(md), plain);
  assert.deepEqual(asked, ["https://example.com/gone", "https://example.com/down"]); // 二度目は、どちらも取りに行かない
});

test("札にしない URL：YouTube、手元の住所、数字の住所、http でないもの", () => {
  for (const url of ["https://youtu.be/dQw4w9WgXcQ", "http://localhost:4400/", "http://192.168.0.1/", "http://[::1]/", "mailto:a@example.com", "ftp://example.com/a", "/diary/2026-12-13/"])
    assert.equal(cardable(url), false, url);
  for (const url of ["https://example.com/", "http://example.co.jp/a?b=c#d", "https://x.com/someone/status/123"]) assert.equal(cardable(url), true, url);
});

test("頁の中身は og:*、なければ twitter:*、<title>、meta description から読む", () => {
  assert.deepEqual(
    parseMeta(
      '<html><head><title>題 &amp; 題</title><meta name="description" content="説明  の\n文"><meta property="og:image" content="/img/a.png?x=1&amp;y=2"><meta content="サイト" property="og:site_name"></head>',
      "https://example.com/dir/page",
    ),
    { title: "題 & 題", description: "説明 の 文", image: "https://example.com/img/a.png?x=1&y=2", site: "サイト" },
  );
  assert.deepEqual(parseMeta("<title>t</title><meta property='og:title' content='OG の題'><meta name=twitter:description content=短い>", "https://example.com/"), {
    title: "OG の題",
    description: "短い",
  });
  assert.equal(parseMeta("<html><body>題がない</body></html>", "https://example.com/"), null);
  assert.equal(parseMeta("<title>Just a moment...</title>", "https://example.com/"), null);
  assert.equal(parseMeta('<title>t</title><meta property="og:image" content="data:image/png;base64,AAAA">', "https://example.com/").image, undefined);
});

function withFetch(fake, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  return fn().finally(() => (globalThis.fetch = real));
}

test("文字コードは header と <meta charset> から決める", async () => {
  // 「日本語の題」を Shift_JIS で
  const sjis = [0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea, 0x82, 0xcc, 0x91, 0xe8];
  const page = (head) => new Uint8Array([...Buffer.from(head + "<title>", "latin1"), ...sjis, ...Buffer.from("</title></head><body>", "latin1")]);
  await withFetch(
    async () => new Response(page("<html><head>"), { headers: { "content-type": "text/html; charset=Shift_JIS" } }),
    async () => assert.deepEqual(await fetchLinkMeta("https://example.com/a"), { title: "日本語の題" }),
  );
  await withFetch(
    async () => new Response(page('<html><head><meta http-equiv="Content-Type" content="text/html; charset=shift_jis">'), { headers: { "content-type": "text/html" } }),
    async () => assert.deepEqual(await fetchLinkMeta("https://example.com/a"), { title: "日本語の題" }),
  );
});

test("もうない頁と頁でないものは null、ほかの失敗は undefined", async () => {
  const status = (s) => async () => new Response("<title>x</title>", { status: s, headers: { "content-type": "text/html" } });
  await withFetch(status(404), async () => assert.equal(await fetchLinkMeta("https://example.com/a"), null));
  await withFetch(status(410), async () => assert.equal(await fetchLinkMeta("https://example.com/a"), null));
  await withFetch(status(403), async () => assert.equal(await fetchLinkMeta("https://example.com/a"), undefined));
  await withFetch(status(503), async () => assert.equal(await fetchLinkMeta("https://example.com/a"), undefined));
  await withFetch(
    async () => new Response("%PDF-1.7", { headers: { "content-type": "application/pdf" } }),
    async () => assert.equal(await fetchLinkMeta("https://example.com/a.pdf"), null),
  );
  await withFetch(
    async () => {
      throw new TypeError("fetch failed");
    },
    async () => assert.equal(await fetchLinkMeta("https://example.com/a"), undefined),
  );
});

test("頁は頭だけを読む。大きな頁でも、</head> で止める", async () => {
  let pulled = 0;
  const enc = new TextEncoder();
  const body = new ReadableStream({
    pull(c) {
      pulled++;
      if (pulled === 1) c.enqueue(enc.encode("<html><head><title>頭にある題</title></head><body>"));
      else if (pulled < 1000) c.enqueue(enc.encode("x".repeat(65536)));
      else c.close();
    },
  });
  await withFetch(
    async () => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } }),
    async () => assert.deepEqual(await fetchLinkMeta("https://example.com/big"), { title: "頭にある題" }),
  );
  assert.ok(pulled < 10, String(pulled));
});

test("X の投稿は、埋め込み用の口から本文と投稿者を引く", async () => {
  let asked;
  const oembed = {
    author_name: "名前 <b>",
    author_url: "https://twitter.com/someone",
    html: '<blockquote class="twitter-tweet"><p lang="ja" dir="ltr">本文の一行目<br>二行目 &amp; <a href="https://twitter.com/hashtag/x">#タグ</a> <a href="https://t.co/abc">https://t.co/abc</a> <a href="https://t.co/def">pic.twitter.com/def</a></p>&mdash; 名前 (@someone) <a href="https://twitter.com/someone/status/123">December 1, 2026</a></blockquote>',
  };
  await withFetch(
    async (url) => ((asked = String(url)), new Response(JSON.stringify(oembed), { headers: { "content-type": "application/json" } })),
    async () =>
      assert.deepEqual(await fetchLinkMeta("https://x.com/someone/status/123?s=20"), {
        title: "名前 <b> (@someone)",
        site: "X",
        description: "本文の一行目 二行目 & #タグ",
      }),
  );
  assert.match(asked, /^https:\/\/publish\.twitter\.com\/oembed\?/);
  assert.match(asked, /url=https%3A%2F%2Ftwitter\.com%2Fsomeone%2Fstatus%2F123$/);
  await withFetch(
    async () => new Response("", { status: 404 }),
    async () => assert.equal(await fetchLinkMeta("https://twitter.com/someone/status/123"), null),
  );
});
