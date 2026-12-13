# Changelog

All notable changes to Gambit are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- `--theme-store`, for theme developers: it estimates the Theme Store speed requirement, an average
  Lighthouse performance score of at least 60 across the home page, a collection and a product, on
  mobile and on desktop. Gambit finds the pages as `--pages` does, measures both devices, and ends
  the summary with a *Theme Store* section that the HTML report shows as a table. The pages it finds
  keep `?preview_theme_id=`, so a theme that is not published can be measured, and the section names
  the theme Shopify showed. It ends with exit code `3` under 60, and the JSON carries `themeStore`.
- `--app <name>`, for app developers and for stores that want to check an app: it estimates the
  Built for Shopify speed limit, which asks that an app not lower the mobile Lighthouse score by
  more than 10 points, weighted over the home page (17%), a product (40%) and a collection (43%).
  Gambit finds the pages, measures each one on mobile, and measures again with the app's files
  blocked wherever the app loads. The summary ends with a *Built for Shopify* section that the HTML
  report shows as a table. It ends with exit code `3` over the limit, and the JSON carries `app` on
  each page and `builtForShopify`.

### Changed

- `--runs` now works without `--impact`: each page is measured that many times, the report comes
  from the median run, and the JSON keeps the score of each run in `scores`. Shopify recommends
  three runs for the Theme Store score.

## [0.4.0] - 2026-12-11

### Added

- `--fail-on` and `--budget`, to use Gambit as a check in CI. `--fail-on heavy` fails when an app or
  tag is heavy or very heavy (also `a-bit-heavy` and `very-heavy`). `--budget time=1s,data=500kb,share=25%`
  fails when all apps and tags together go over those limits. The summary ends with a *Budget*
  section that says what went over, on which page and device, and for a total which app or tag
  adds the most. The JSON carries the same in `budget`. Gambit then ends with the new exit code
  `3`, or with `1` if a page could not be measured and so was not checked.

## [0.3.0] - 2026-12-10

### Added

- A *Theme and media* section in the terminal, HTML and PDF reports, and `themeAndMedia` in the
  JSON: the theme's own code and the images, videos and fonts that are not part of an app or a tag,
  in four groups with their files, data and processor time. Each file gets a weight on the app
  scale. The section also names the largest element on screen (LCP), an image, a video or text,
  with its size and who loaded it. It does not change the verdict.

### Changed

- App web pixels take the name of the app or tag they work for when an account ID from their
  settings appears in the requests of exactly one app or tag of the page ("Pixel · Klaviyo Email
  Marketing SMS"), labelled "named by an ID in its settings" (`config-id` in the JSON). The rest keep
  their id. On 47 pages of 16 public stores, 46 of 168 app pixels took a name. Weights and verdicts
  do not change.
- Code that an app or a tag pasted into the theme counts for it. An inline script outside app
  blocks goes to an app or a tag when its marks name exactly one already found on the page: its
  `id`, a global it defines, or the URLs it loads. The report labels it "code pasted in the theme",
  and the evidence in the JSON is `pasted-code`. The rest stays with the page. Shopify's loader for
  legacy ScriptTags now counts as Shopify. On 35 pages of 12 public stores, 1.3 s of processor time
  moved from the page to 27 apps and tags, and no verdict changed.
- Video players (YouTube, Vimeo, Wistia, Brightcove, Vidyard) that the page or the theme places are
  part of the theme and media section, in *Videos*, labelled "Theme video player". They are no
  longer tags, so they do not count towards the verdict. A player that an app loads stays with that
  app, and one that a tag manager loads is still a tag. In the JSON their files carry
  `videoPlayer: true` and the evidence is `video-player`. On one public store, a background video of
  the theme was enough on its own to make the verdict *Apps are too heavy*. It is now *Apps are
  heavy*.
- Measuring is faster. Gambit asks Lighthouse only for the audits it reads and skips the
  full-page screenshot. On three public stores a mobile run took 17% less time (median of six
  runs, about 5 seconds less), and one store measured on mobile and desktop went from 55 to 40
  seconds. Scores, metrics and verdicts come out the same, within the usual difference between
  runs. Lighthouse no longer records which JavaScript and CSS the page uses while it loads, so some
  apps take a few tens of milliseconds less than with earlier versions.

### Fixed

- Videos uploaded to the store (`cdn.shopify.com/videos/c/...` and `/cdn/shop/videos/...`) are store
  content. They used to count as Shopify.

## [0.2.0] - 2026-12-06

### Added

- Several pages of one store in a run. `--pages` also measures a collection and a product, found
  in the pages already loaded (the first collection, or `/collections/all` on a Shopify store, then
  the first product on it). Links come first, then the store addresses in the page's scripts and
  JSON, for product grids drawn by a script. Gift cards and gift codes come last. Several addresses
  of the same store measure those pages. A page Gambit cannot find or load is left out and the run
  goes on.
- Several pages are measured on mobile only; `--desktop` measures desktop and `--mobile --desktop`
  both.
- The terminal summary for several pages: the verdict of each page, where to start, a map with the
  processor time of each app and tag on each page (with a colour or a mark for its weight, and
  `·` where it does not load), and the page numbers, one row per page.
- The HTML and PDF report for several pages: an *All pages* tab with the numbers of each page and
  the map of apps, then a tab with the full report of each page and device.
- `runPages`, `planPages`, `findPageLinks`, `pageKind` and `groupByPage` in the library.

### Changed

- The saved files of a page other than the home page are named after its path
  (`gambit-yourstore.com-products-mug.json`), so the files of several pages do not overwrite each
  other. The HTML and PDF of several pages are `gambit-yourstore.com-pages`.
- The package's homepage is the website, <https://red-king-software.github.io/gambit/>, with a
  guide to finding the apps that slow a store and how Gambit works, in English and Spanish.

### Fixed

- A file from a public CDN for libraries or fonts (jsDelivr, cdnjs, unpkg, Google Hosted Libraries,
  Google Fonts, Adobe Fonts, Font Awesome...) belongs to whoever loaded it: an app, a tag, or the
  theme when the page's HTML loads it. It used to be a tag named after the CDN, so a carousel the
  theme loads from jsDelivr could make the apps look too heavy. A file of these CDNs inside an app
  block no longer claims the rest of the CDN for that app, and `--impact` blocks only the app's own
  files there.
- The inline scripts Shopify prints in the page (the loader of the web pixels manager and the
  scripts marked `data-source-attribution="shopify.…"`) count as Shopify, not as the page.

## [0.1.0] - 2026-12-05

First public version.

### Added

- `gambit <url>` command line tool: loads a store with Lighthouse 13, with the mobile and desktop
  profiles one after the other. `--mobile` or `--desktop` measure only one. Desktop rates LCP and
  TBT with Lighthouse's desktop limits and keeps the mobile limits for app weights.
- Attribution of every request and of main-thread time to apps (app blocks and app embeds,
  theme app extensions, web pixels, legacy ScriptTags, app proxies), third-party tags
  (third-party-web), the theme, the page, Shopify and the browser.
- Inline scripts inside an app block count for that app.
- Per app and tag: transferred KB, main-thread time and number of requests.
- A plain-language summary: a verdict (apps are too heavy, heavy or light), a bar that splits
  processor time between apps and tags and the rest of the page, the page numbers rated Good,
  Needs work or Poor, and a weight in words for each app and tag (very heavy, heavy, a bit
  heavy, light). Thresholds are documented in `docs/thresholds.md`.
- The terminal: the Gambit logo with the store opens the run; each step shows its device and time
  in columns, over a bar with the share of Lighthouse runs done and the time left. The summary
  comes in sections: the verdict for each device as a coloured label, who takes the processor
  time, the page numbers with a mark and a gauge for the speed score, a bar for each app's
  processor time, what blocking each app would save and the possible leftovers by name. Both
  devices go side by side. It uses the terminal's width, from 60 to 100 columns (80 outside a
  terminal). In CI, in a pipe, or with `NO_COLOR` or `TERM=dumb`, the progress is plain lines.
- Results first, then saving: nothing is written unless you ask for it. In a terminal Gambit shows
  the results and then asks whether to save the report as HTML, PDF or JSON, and in which folder.
  `--save html,pdf,json` (or `all`) and `--out` answer in advance, for scripts and CI. The output
  folder is checked before the store is loaded, so a bad path does not cost a measurement; the
  message says when the folder is a file or cannot be written to, and when it still contains
  `$env:NAME` or `%NAME%` because the command was typed in the other Windows shell. Saved files
  are clickable links in terminals that support them.
- Accessible HTML report: real tables, keyboard-friendly file lists, a skip link, AA contrast,
  a glossary, and layouts for phones, tablets and print. A tab per device, shown one after the
  other when printed or without JavaScript. CI checks it with axe-core in Chrome (WCAG 2.2 AA)
  and makes sure nothing scrolls sideways down to 320 px.
- PDF export: the HTML report printed by Chrome, each device on its own pages.
- JSON report with plain codes that do not change with the language (`verdict`, `grade`,
  `totals.appsPercent`) and the device in `formFactor`; desktop files end in `-desktop`. `--json`
  prints the report, or a list of two when both devices are measured.
- Possible leftovers: failing app requests, legacy ScriptTags and duplicate copies of 39 common
  libraries (jQuery, Swiper, Slick, Lodash, Moment.js, Bootstrap, Font Awesome and more).
- `--impact`: measures again with each app blocked and estimates the gain. With one run per
  measurement a gain is within noise unless it is larger than 25% of the page's processor time:
  two loads of the same unchanged page differed by 10% in a typical store and by up to 22% in 9
  of 10 stores (`docs/thresholds.md`). `--runs 3` or more shows smaller gains; `--runs` and
  `--impact-top` control its cost.
- `gambit compare <before.json> <after.json>`: puts two reports of the same page side by side
  (page numbers, apps and tags that stopped loading, new ones, biggest changes) and saves the
  comparison as JSON. Changes no bigger than the noise measured between two loads of 17 unchanged
  stores are marked "within noise"; the margins are in `docs/thresholds.md`.
- A library for Node: `runGambit`, `analyze`, `renderTerminal` (with `width` and `logo`),
  `renderHtml`, `writePdf`, `saveReports`, `compareReports`, `renderCompareTerminal` and the
  report types.
- English and Spanish (`--lang es`).
- Unit tests for attribution, grading, leftovers, impact and reports, an accessibility check
  (`npm run test:a11y`), and live tests against real public Shopify stores (`npm run test:live`).

[Unreleased]: https://github.com/Red-King-Software/gambit/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/Red-King-Software/gambit/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Red-King-Software/gambit/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Red-King-Software/gambit/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Red-King-Software/gambit/releases/tag/v0.1.0
