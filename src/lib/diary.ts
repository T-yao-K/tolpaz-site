// 日報のつながりを、ビルドのときに一度だけ計算する。
//   - ある日の「つながる言葉」＝ 本文の [[語]] ＋ 本文と題に出てくる辞書の言葉
//   - 言葉の頁（/diary/t/<語>/）と、一日の頁の下の「関連ページ」は、ここの結果を読むだけ
// 辞書は src/data/diary-terms.json（言葉の配列）、別名は src/data/diary-term-aliases.json。
import type { ImageMetadata } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import dictionary from "../data/diary-terms.json";
import aliases from "../data/diary-term-aliases.json";
import { bracketNames, createFinder, linkTerms, plainText, termKey, termSlug, type Term } from "./diary-terms";

export type DiaryEntry = CollectionEntry<"diary">;

export interface TermPage extends Term {
  /** この言葉が出てくる日（新しい順） */
  days: string[];
}

export interface RelatedGroup {
  term: TermPage;
  entries: DiaryEntry[];
}

// この見出し（h2）の節では、辞書の言葉を探さない。
// 「明日以降」は何日も持ち越すやること一覧で、その日の中身ではない（入れると、同じ予定が並ぶ日が全部つながる）。
// [[語]] と書いたものは、この節の中でもつながる。
const QUIET_SECTIONS = ["明日以降"];

// 関連ページに出す量。言葉は 3 つまで、一つの言葉につき 4 日まで
const MAX_GROUPS = 3;
const MAX_CARDS = 4;

const images = import.meta.glob<{ default: ImageMetadata }>("/src/assets/diary/**/*.{webp,png,jpg,jpeg,gif,avif}");

function withoutQuiet(markdown: string): string {
  const lines: string[] = [];
  let quiet = false;
  for (const line of markdown.split(/\r?\n/)) {
    const h2 = /^##\s+(.*?)\s*$/.exec(line);
    if (h2) quiet = QUIET_SECTIONS.includes(h2[1]);
    if (!quiet) lines.push(line);
  }
  return lines.join("\n");
}

const time = (id: string) => Date.parse(`${id}T00:00:00Z`);

async function load() {
  // id はファイル名の YYYY-MM-DD。古い順
  const entries = (await getCollection("diary", ({ data }) => !data.draft)).sort((a, b) => a.id.localeCompare(b.id));
  const byId = new Map(entries.map((e) => [e.id, e]));

  const terms = new Map<string, TermPage>();
  const slugs = new Set<string>();
  const addTerm = (name: string): TermPage | undefined => {
    const key = termKey(name);
    const had = terms.get(key);
    if (had) return had;
    let slug = termSlug(name);
    if (!key || !slug) return undefined;
    for (let n = 2; slugs.has(slug.toLowerCase()); n++) slug = `${termSlug(name)}-${n}`;
    slugs.add(slug.toLowerCase());
    const term = { key, name, slug, days: [] };
    terms.set(key, term);
    return term;
  };

  // 辞書の言葉と別名。forms は「本文での書き方 → 言葉の鍵」
  const forms = new Map<string, string>();
  for (const name of dictionary as string[]) {
    const term = addTerm(name);
    if (!term) continue;
    forms.set(name, term.key);
    for (const alias of (aliases as Record<string, string[]>)[name] ?? []) forms.set(alias, term.key);
  }
  const find = createFinder(forms);
  // [[C4Y]] と書いても、別名なら元の言葉につながる
  const aliasKey = new Map([...forms].map(([form, key]) => [termKey(form), key]));

  const termsOf = new Map<string, TermPage[]>();
  for (const entry of entries) {
    const body = entry.body ?? "";
    const mine = new Set<TermPage>();
    for (const name of bracketNames(body)) {
      const term = terms.get(aliasKey.get(termKey(name)) ?? termKey(name)) ?? addTerm(name);
      if (term) mine.add(term);
    }
    for (const f of find(`${entry.data.title}\n${plainText(withoutQuiet(body))}`)) mine.add(terms.get(f.key)!);
    for (const term of mine) term.days.unshift(entry.id);
    termsOf.set(entry.id, [...mine]);
  }

  const termOf = (key: string) => {
    const term = terms.get(aliasKey.get(key) ?? key);
    return term && term.days.length > 0 ? term : undefined;
  };

  return {
    entries,
    byId,
    /** 日報に一度でも出てくる言葉（出てくる日の多い順） */
    terms: [...terms.values()].filter((t) => t.days.length > 0).sort((a, b) => b.days.length - a.days.length),
    termsOf: (id: string) => termsOf.get(id) ?? [],
    /** 本文の HTML の中の言葉をリンクにする */
    link: (html: string) => linkTerms(html, find, termOf, QUIET_SECTIONS),
    /**
     * 一日の頁の下に並べる「関連ページ」。
     * その日の言葉を、出てくる日の少ない順（その日ならではの言葉から）に見て、言葉ごとに、日付の近い日を並べる。
     * 同じ日は一度しか出さない。skip（その日と前後の日）は出さない。
     * rest は、まとまりにしなかった残りの言葉。
     */
    related(id: string, skip: string[]): { groups: RelatedGroup[]; rest: TermPage[] } {
      const hidden = new Set([id, ...skip]);
      const groups: RelatedGroup[] = [];
      const rest: TermPage[] = [];
      const mine = [...(termsOf.get(id) ?? [])].sort((a, b) => a.days.length - b.days.length);
      for (const term of mine) {
        const days =
          groups.length < MAX_GROUPS
            ? term.days
                .filter((day) => !hidden.has(day))
                .sort((a, b) => Math.abs(time(a) - time(id)) - Math.abs(time(b) - time(id)))
                .slice(0, MAX_CARDS)
            : [];
        if (days.length === 0) {
          rest.push(term);
          continue;
        }
        for (const day of days) hidden.add(day);
        groups.push({ term, entries: days.map((day) => byId.get(day)!) });
      }
      return { groups, rest };
    },
  };
}

export type Diary = Awaited<ReturnType<typeof load>>;

let cache: Promise<Diary> | undefined;
/** ビルドでは一度だけ計算する。dev では、日報を直したらすぐ変わるように毎回計算する */
export function getDiary(): Promise<Diary> {
  if (import.meta.env.DEV) return load();
  return (cache ??= load());
}

/** サムネにする画像。frontmatter の thumbnail、なければ本文の最初の画像。"icon" と、どちらもないときは undefined（札とアイコン） */
export async function thumbnailOf(entry: DiaryEntry): Promise<ImageMetadata | undefined> {
  if (entry.data.thumbnail === "icon") return undefined;
  if (entry.data.thumbnail) return entry.data.thumbnail;
  const m = /!\[[^\]\n]*\]\(\s*<?([^)\s>]+)/.exec(entry.body ?? "");
  const at = m ? m[1].indexOf("/assets/diary/") : -1;
  if (!m || at < 0) return undefined;
  const image = images[`/src${m[1].slice(at)}`];
  return image ? (await image()).default : undefined;
}
