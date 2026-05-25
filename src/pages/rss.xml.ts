import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import type { APIContext } from "astro";

export async function GET(context: APIContext) {
  const works = await getCollection("works", ({ data }) => !data.draft);
  const diary = await getCollection("diary", ({ data }) => !data.draft);

  const items = [
    ...works.map((entry) => ({
      title: entry.data.title,
      pubDate: entry.data.pubDate,
      description: entry.data.description,
      link: `/works/${entry.id}/`,
    })),
    ...diary.map((entry) => ({
      title: entry.data.title,
      pubDate: entry.data.date,
      description: entry.data.summary ?? "",
      link: `/diary/${entry.id}/`,
    })),
  ].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

  return rss({
    title: "Toya Okabe (T-yao-K / ToLpaz)",
    description: "個人サイト：実績と日報の蓄積",
    site: context.site!,
    items,
  });
}
