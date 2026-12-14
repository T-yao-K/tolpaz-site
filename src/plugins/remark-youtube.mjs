// YouTube の URL だけが置かれた行を、サムネと題の札にする（前後の行に文が続いていてもよい）。
// 文の途中や、ほかの言葉と並んだ URL は、リンクのまま URL の代わりに題を出す。
// 題は YouTube の oEmbed（鍵の要らない公開の口）で引き、src/data/youtube.json に控える。
// 控えにある動画は引き直さない。引けなかった動画（非公開・削除）は null を控え、サムネだけの札にする。
// 変換の本体は remark-youtube-core.mjs。ここは、控えをファイルに置くところだけ。
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createRemarkYoutube } from "./remark-youtube-core.mjs";

export { youtubeId } from "./remark-youtube-core.mjs";

const CACHE = fileURLToPath(new URL("../data/youtube.json", import.meta.url));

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

export const remarkYoutube = createRemarkYoutube({ load: loadCache, save: saveCache });
