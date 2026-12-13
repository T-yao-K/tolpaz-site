import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const works = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/works' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    period: z.string().optional(),
    role: z.array(z.string()).optional(),
    stack: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
    heroImage: z.string().optional(),
    links: z
      .array(
        z.object({
          label: z.string(),
          url: z.string().url(),
        })
      )
      .optional(),
    draft: z.boolean().default(false),
  }),
});

// 日報。id はファイル名の YYYY-MM-DD。
// 2026-10-03 までの分は scripts/sync-diary.mjs が vault から写した。それより後は、この場所に直接書く。
const diary = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/diary' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      // 取り込みのときに AI が書いた要約。頁には出さない（2026-12-14 に本人が決めた）
      summary: z.string().optional(),
      // 関連ページ（つながった日報を下に並べる）のための欄。頁はまだ使っていない
      tags: z.array(z.string()).optional(),
      // サムネに使う画像（この .md からの相対パス）。省くときは、本文の最初の画像を使う想定
      thumbnail: image().optional(),
      // true にすると、その日は頁にも一覧にも出ない（書きかけを置いておける）
      draft: z.boolean().default(false),
    }),
});

export const collections = { works, diary };
