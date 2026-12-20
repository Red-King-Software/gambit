# Gambit website

The site published at <https://red-king-software.github.io/gambit/>: a landing page, three guides
(finding slow apps, the Theme Store speed requirement and the Built for Shopify speed limit) and a
page on how Gambit works, in English and Spanish. It is static [Astro](https://astro.build) with
its own CSS and no client-side JavaScript.

```sh
cd site
npm ci
npm run dev      # http://localhost:4321/gambit/
npm run build    # writes dist/
```

Both scripts first copy the screenshots and the crown from `docs/`, so the repository keeps one
copy of each. The link preview images (`public/og.png`, `public/og-es.png`) are drawn with Chrome:
after changing their text, run `npm ci` in the repository root and then `node scripts/og.mjs` here.

Pages and their addresses in each language are listed in `src/site.ts`, which also feeds the
language switch and the `hreflang` links. A new page also needs its label in `NAV` and its dates in
`PUBLISHED` and `MODIFIED`. When you change what a page says, move its date in `MODIFIED` there: it
feeds `dateModified`, the "updated" line of the articles and `lastmod` in the sitemap.
`src/pages/llms.txt.ts` writes `/gambit/llms.txt`, a plain-text summary for AI assistants; keep it to
what the released version on npm does. The workflow in `.github/workflows/site.yml` builds the
site on pull requests and publishes it from `main`.
