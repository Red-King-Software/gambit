# Changelog

All notable changes to Gambit are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- A new look in the terminal. The Gambit logo with the store opens the run; each step shows its
  device and time in columns, over a thinner bar. The summary comes in sections under a title
  rule: the verdict for each device as a coloured label, who takes the processor time, the page
  numbers with a mark and a gauge for the speed score, a bar for each app's processor time, what
  blocking each app would save and the possible leftovers by name. It uses the terminal's width,
  from 60 to 100 columns (80 outside a terminal), and the saved files are clickable links in
  terminals that support them. `renderTerminal` takes `width` and `logo`.
- Progress in the terminal: a spinner on the step that is running, with its time, and a bar with
  the share of Lighthouse runs done and the time left. Finished steps stay with a tick and how long
  they took; the PDF gets a spinner too. In CI, in a pipe, or with `NO_COLOR` or `TERM=dumb`, the
  plain lines are unchanged.
- Mobile and desktop by default: Gambit measures the store with Lighthouse's two profiles, one
  after the other. `--mobile` or `--desktop` measure only one. Desktop rates LCP and TBT with
  Lighthouse's desktop limits and keeps the mobile limits for app weights. The terminal shows both
  side by side; the HTML report has a tab per device and shows both one after the other when
  printed or without JavaScript. Each JSON has `formFactor` and desktop files end in `-desktop`.
- Results first, then saving: in a terminal Gambit shows the results and then asks whether to save
  the report as HTML, PDF or JSON, and in which folder. `--save html,pdf,json` (or `all`) and
  `--out` answer in advance, for scripts and CI.
- PDF export: the HTML report printed by Chrome, each device on its own pages.
- `saveReports`, `writePdf`, `parseSaveOption`, `reportBaseName` and `SAVE_FORMATS` in the library.
  `renderHtml` and `renderTerminal` take one report or several.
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

- Nothing is written unless you ask for it (it used to write the HTML and JSON every time).
  `--no-html` is gone: `--save json` does the same.
- `--json` prints a list of two reports when both devices are measured.
- `--impact` with one run per measurement: a gain is now within noise unless it is larger than 25%
  of the page's processor time (it was 10%). Two loads of the same unchanged page differed by 10%
  in a typical store and by up to 22% in 9 of 10 stores (docs/thresholds.md). Use `--runs 3` or
  more to see smaller gains.

### Fixed

- The output folder is checked before the store is loaded, so a bad path no longer costs a
  measurement. The message says when the folder is a file or cannot be written to, and when it
  still contains `$env:NAME` or `%NAME%` because the command was typed in the other Windows shell.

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
