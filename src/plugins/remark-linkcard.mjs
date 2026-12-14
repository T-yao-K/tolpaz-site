// URL だけが置かれた行を、題・説明・画像の札にする（前後の行に文が続いていてもよい）。
// 文の途中や、ほかの言葉と並んだ URL は、リンクのまま URL の代わりに題を出す。[文字](URL) と書いたものは触らない。
// 中身はその頁の OGP（og:title など）から読み、src/data/linkcards.json に控える。X の投稿は、埋め込み用の公開の口で引く。
// 控えにある URL は引き直さない。もうない頁・札にする中身がない頁は null を控え、元のリンクのまま出す。
// 札が変なとき（題が頁の中身と違うなど）は、控えのその URL を null に書き換えるか、[文字](URL) と書く。
// 控えを手で直したあと、手元で作り直すときは npx astro build --force（Astro は、本文が同じ日の HTML を使い回す）。
// YouTube の URL は remark-youtube.mjs の持ち場。astro.config.mjs では、あちらを先に通す。
// 変換の本体は remark-linkcard-core.mjs。ここは、控えをファイルに置くところだけ。
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createRemarkLinkcard } from "./remark-linkcard-core.mjs";

const CACHE = fileURLToPath(new URL("../data/linkcards.json", import.meta.url));

let cache;
function loadCache() {
  if (!cache) {
    try {
      cache = JSON.parse(fs.readFileSync(CACHE, "utf8"));
    } catch {
      cache = {};
    }
  }
  return cache;
}

function saveCache(c) {
  const sorted = Object.fromEntries(Object.keys(c).sort().map((k) => [k, c[k]]));
  try {
    fs.writeFileSync(CACHE, JSON.stringify(sorted, null, 2) + "\n");
  } catch {
    /* 書けない場所で動いていても、札は出す */
  }
}

export const remarkLinkcard = createRemarkLinkcard({ load: loadCache, save: saveCache });
