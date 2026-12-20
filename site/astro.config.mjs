// The website of Gambit, served by GitHub Pages at https://red-king-software.github.io/gambit/.
import {defineConfig} from 'astro/config';
import sitemap from '@astrojs/sitemap';
import {MODIFIED, PAGES, SITE} from './src/site.ts';

const base = '/gambit';

/** Full address of each page → the day it last changed, for `lastmod` in the sitemap. */
const lastmod = new Map(
  Object.entries(PAGES).flatMap(([page, paths]) =>
    Object.values(paths).map(path => [`${SITE.origin}${base}${path}`, MODIFIED[page]]),
  ),
);

export default defineConfig({
  site: SITE.origin,
  base,
  trailingSlash: 'always',
  build: {format: 'directory', inlineStylesheets: 'always'},
  // Shell commands read better without colours, and the page needs no highlighter.
  markdown: {syntaxHighlight: false},
  integrations: [
    sitemap({
      filter: page => !page.includes('/404'),
      serialize(item) {
        const day = lastmod.get(item.url);
        return day ? {...item, lastmod: day} : item;
      },
    }),
  ],
});
