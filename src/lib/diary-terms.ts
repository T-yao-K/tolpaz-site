// 日報の「つながり」の部品。言葉を探す・本文の中でリンクにする、の二つだけ。
// Astro にも Markdown の部品にも依らない（node だけで動かして確かめられる）。
//
// つながる言葉は二種類ある。
//   - 本文に書いた [[語]]
//   - 辞書（src/data/diary-terms.json）の言葉。本文と題に出てくれば、[[ ]] がなくてもつながる
// 同じ言葉かどうかは termKey で決める。大文字と小文字、空白、「.」「・」の違いは同じ言葉として扱う
// （XRkaigi と XR Kaigi、Iwaken Lab と Iwaken Lab.）。略し方が違うもの（C4Y と Code for Yamaguchi）は
// 別名（src/data/diary-term-aliases.json）に書く。
// 大文字と数字だけの短い書き方（PNG、LT、MD など 4 字まで）は、大文字のときだけ当てる（画像の png に当てない）。

export interface Term {
  /** 同じ言葉かどうかを決める鍵 */
  key: string;
  /** 頁に出す書き方 */
  name: string;
  /** URL（/diary/t/<slug>/）とフォルダ名に使う書き方 */
  slug: string;
}

export interface Found {
  index: number;
  end: number;
  key: string;
}

export function termKey(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s.・]+/g, "");
}

/** 空白は _ に、フォルダ名と URL に使えない字は外す（Windows は末尾の「.」も持てない） */
export function termSlug(name: string): string {
  return name
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[<>:"/\\|?*#%\u0000-\u001f]+/g, "")
    .replace(/^[._]+|[._]+$/g, "");
}

export function termHref(term: Term): string {
  return `/diary/t/${encodeURIComponent(term.slug)}/`;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 言葉の一つの書き方を、本文から探すための正規表現にする */
function formPattern(form: string): string | null {
  const body = form.trim().replace(/\.+$/, "");
  if (!body) return null;
  // 空白はあってもなくてもよい（XR Kaigi は XRkaigi にも当たる）
  let p = body.split(/\s+/).map(escapeRe).join("[ \\u3000]*");
  // 英数字で始まる・終わる言葉は、英単語の途中には当てない（VR を VRChat に当てない）。
  // うしろの数字は許す（PNG を PNG6 に当てる）
  if (/^[A-Za-z0-9]/.test(body)) p = `(?<![A-Za-z0-9])${p}`;
  if (/[A-Za-z0-9]$/.test(body)) p = `${p}(?![A-Za-z])`;
  if (form.trim().endsWith(".")) p = `${p}\\.?`;
  return p;
}

/**
 * 言葉を探す関数を作る。forms は「書き方 → その言葉の鍵」。
 * 長い書き方を先に当てる（パーティクルライブ を パーティクル より先に）。
 */
export function createFinder(forms: Map<string, string>): (text: string) => Found[] {
  const keyOf = new Map<string, string>();
  const strict = new Map<string, string>();
  const patterns: string[] = [];
  for (const form of [...forms.keys()].sort((a, b) => b.length - a.length)) {
    const p = formPattern(form);
    if (!p) continue;
    patterns.push(p);
    keyOf.set(termKey(form), forms.get(form)!);
    if (/^[A-Z0-9]{1,4}$/.test(form.trim())) strict.set(termKey(form), form.trim());
  }
  if (patterns.length === 0) return () => [];
  const re = new RegExp(patterns.join("|"), "giu");
  return (text) => {
    const found: Found[] = [];
    for (const m of text.matchAll(re)) {
      const k = termKey(m[0]);
      const key = keyOf.get(k);
      if (strict.has(k) && strict.get(k) !== m[0]) continue;
      if (key) found.push({ index: m.index, end: m.index + m[0].length, key });
    }
    return found;
  };
}

const BRACKET = /\[\[([^[\]<>\n]{1,80})\]\]/g;

/** 本文（Markdown）から、言葉を探すところだけを残す。コード、画像、リンクの行き先、URL は外す */
export function plainText(markdown: string): string {
  return markdown
    .replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, "")
    .replace(/`[^`\n]*`/g, "")
    .replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, "")
    .replace(/\]\([^)\n]*\)/g, "]")
    .replace(/<[^>\n]+>/g, "")
    .replace(/https?:\/\/[^\s)>\]]+/g, "");
}

/** 本文（Markdown）に書いてある [[語]] の中身を、出てくる順に返す */
export function bracketNames(markdown: string): string[] {
  return [...plainText(markdown).matchAll(BRACKET)].map((m) => m[1].trim()).filter((s) => termKey(s) !== "");
}

const decode = (s: string) =>
  s
    .replace(/&(?:#x26|#38|amp);/gi, "&")
    .replace(/&(?:#x27|#39|apos);/gi, "'")
    .replace(/&(?:#x22|#34|quot);/gi, '"');

// この中の文字はリンクにしない（リンクの中とコード）
const NEVER = new Set(["a", "code", "pre", "script", "style", "svg", "button"]);
// 見出しの中は、[[語]] だけをリンクにする。辞書の言葉は足さない（見出しは道しるべなので、下線を増やさない）
const HEADING = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const TAG = /(<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^'">])*>)/;

/**
 * 出来上がった本文の HTML の中で、言葉をリンクにする。
 *   - [[語]] は、書いた数だけリンクにする
 *   - 辞書の言葉は、その日の最初の一回だけ（[[ ]] で書いてある言葉には、もう足さない）
 *   - quiet に見出し（h2）の字を渡すと、その節では辞書の言葉を足さない
 */
export function linkTerms(
  html: string,
  find: (text: string) => Found[],
  termOf: (key: string) => Term | undefined,
  quiet: string[] = [],
): string {
  const parts = html.split(TAG);
  const anchor = (term: Term, text: string, auto: boolean) =>
    `<a class="d-term${auto ? " d-term-auto" : ""}" href="${termHref(term)}">${text}</a>`;

  // 文字のところだけを順に回る。fn の二つ目は、辞書の言葉を足さないところ（見出しの中と quiet の節）かどうか
  const eachText = (fn: (text: string, noAuto: boolean, i: number) => void) => {
    let never = 0;
    let heading = 0;
    let h2: string | null = null;
    let inQuiet = false;
    parts.forEach((part, i) => {
      if (i % 2 === 1) {
        const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(part);
        if (!m || part.endsWith("/>")) return;
        const name = m[2].toLowerCase();
        if (NEVER.has(name)) never += m[1] ? -1 : 1;
        if (HEADING.has(name)) heading += m[1] ? -1 : 1;
        if (name === "h2") {
          if (m[1]) inQuiet = quiet.includes((h2 ?? "").trim());
          h2 = m[1] ? null : "";
        }
      } else {
        if (h2 !== null) h2 += part;
        if (never === 0 && part) fn(part, heading > 0 || inQuiet, i);
      }
    });
  };

  // 先に [[語]] を全部見て、同じ言葉に自動のリンクを重ねないようにする
  const done = new Set<string>();
  eachText((text) => {
    for (const m of text.matchAll(BRACKET)) {
      const term = termOf(termKey(decode(m[1])));
      if (term) done.add(term.key);
    }
  });

  const autoLink = (text: string, noAuto: boolean) => {
    if (noAuto) return text;
    let out = "";
    let at = 0;
    for (const f of find(text)) {
      const term = termOf(f.key);
      if (!term || done.has(f.key) || f.index < at) continue;
      done.add(f.key);
      out += text.slice(at, f.index) + anchor(term, text.slice(f.index, f.end), true);
      at = f.end;
    }
    return out + text.slice(at);
  };

  eachText((text, noAuto, i) => {
    let out = "";
    let at = 0;
    for (const m of text.matchAll(BRACKET)) {
      const term = termOf(termKey(decode(m[1])));
      if (!term) continue;
      out += autoLink(text.slice(at, m.index), noAuto) + anchor(term, m[1].trim(), false);
      at = m.index + m[0].length;
    }
    parts[i] = out + autoLink(text.slice(at), noAuto);
  });
  return parts.join("");
}
