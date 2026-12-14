// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { remarkBreaks } from './src/plugins/remark-breaks.mjs';
import { remarkYoutube } from './src/plugins/remark-youtube.mjs';
import { remarkLinkcard } from './src/plugins/remark-linkcard.mjs';

export default defineConfig({
  site: 'https://tolpaz.com',
  output: 'static',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    // 日報は書いたままを出す。引用符や「...」を別の字に替えない。段落の中の改行は改行として出す
    smartypants: false,
    remarkPlugins: [remarkBreaks, remarkYoutube, remarkLinkcard],
    shikiConfig: {
      theme: 'github-dark',
      wrap: true,
    },
  },
});
