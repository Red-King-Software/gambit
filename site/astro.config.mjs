// The website of Gambit, served by GitHub Pages at https://red-king-software.github.io/gambit/.
import {defineConfig} from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://red-king-software.github.io',
  base: '/gambit',
  trailingSlash: 'always',
  build: {format: 'directory', inlineStylesheets: 'always'},
  // Shell commands read better without colours, and the page needs no highlighter.
  markdown: {syntaxHighlight: false},
  integrations: [sitemap({filter: page => !page.includes('/404')})],
});
