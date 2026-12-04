# Changelog

All notable changes to Gambit are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- `--desktop`: measures with Lighthouse's desktop profile. The report says which profile it used,
  rates LCP and TBT with Lighthouse's desktop limits and keeps the mobile limits for app weights.
  The JSON has `formFactor: "desktop"` and the files end in `-desktop`.
- `gambit compare <before.json> <after.json>`: puts two reports of the same page side by side
  (page numbers, apps and tags that stopped loading, new ones, biggest changes) and saves the
  comparison as JSON. Changes no bigger than the noise measured between two loads of 17 unchanged
  stores are marked "within noise"; the margins are in docs/thresholds.md.
- `compareReports`, `readReport`, `pieceMargin`, `COMPARE_MARGINS` and `renderCompareTerminal` in
  the library.
- Possible leftovers: duplicate copies of 18 more libraries (Glide, Tippy, Popper, Day.js, Luxon,
  PhotoSwipe, Masonry, imagesLoaded, Isotope, Handlebars, AOS, Micromodal, Select2, SweetAlert2,
  Choices, Hammer.js, Preact and intl-tel-input).

### Changed

- `--impact` with one run per measurement: a gain is now within noise unless it is larger than 25%
  of the page's processor time (it was 10%). Two loads of the same unchanged page differed by 10%
  in a typical store and by up to 22% in 9 of 10 stores (docs/thresholds.md). Use `--runs 3` or
  more to see smaller gains.

## [0.1.0] - 2026-12-04

First public version.

### Added

- `gambit <url>` command line tool: loads a store with Lighthouse 13 (mobile profile).
- Attribution of every request and of main-thread time to apps (app blocks and app embeds,
  theme app extensions, web pixels, legacy ScriptTags, app proxies), third-party tags
  (third-party-web), the theme, the page, Shopify and the browser.
- Inline scripts inside an app block count for that app.
- Per app and tag: transferred KB, main-thread time and number of requests.
- A plain-language summary: a verdict (apps are too heavy, heavy or light), a bar that splits
  processor time between apps and tags and the rest of the page, the page numbers rated Good,
  Needs work or Poor, and a weight in words for each app and tag (very heavy, heavy, a bit
  heavy, light). Thresholds are documented in `docs/thresholds.md`.
- Accessible HTML report: real tables, keyboard-friendly file lists, a skip link, AA contrast,
  a glossary, and layouts for phones, tablets and print. CI checks it with axe-core in Chrome
  (WCAG 2.2 AA) and makes sure nothing scrolls sideways down to 320 px.
- Possible leftovers: failing app requests, duplicate libraries and legacy ScriptTags.
- `--impact`: measures again with each app blocked and estimates the gain, flagging
  estimates that are within run-to-run noise. `--runs` and `--impact-top` control its cost.
- Terminal summary, self-contained HTML report and JSON report. The JSON uses plain codes that do
  not change with the language (`verdict`, `grade`, `totals.appsPercent`).
- English and Spanish (`--lang es`).
- Unit tests for attribution, grading, leftovers, impact and reports, an accessibility check
  (`npm run test:a11y`), and live tests against real public Shopify stores (`npm run test:live`).
