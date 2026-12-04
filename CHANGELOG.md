# Changelog

All notable changes to Gambit are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-04

First public version.

### Added

- `gambit <url>` command line tool: loads a store with Lighthouse 13 (mobile profile).
- Attribution of every request and of main-thread time to apps (app blocks and app embeds,
  theme app extensions, web pixels, legacy ScriptTags, app proxies), third-party tags
  (third-party-web), the theme, the page, Shopify and the browser.
- Inline scripts inside an app block count for that app.
- Per app and tag: transferred KB, main-thread time and number of requests.
- The 64-square board, chess annotations per app (`??`, `?`, `?!`) and a verdict
  (Good position, Check, Checkmate), with thresholds documented in `docs/thresholds.md`.
- Possible leftovers: failing app requests, duplicate libraries and legacy ScriptTags.
- `--impact`: measures again with each app blocked and estimates the gain, flagging
  estimates that are within run-to-run noise. `--runs` and `--impact-top` control its cost.
- Terminal summary, self-contained HTML report and JSON report.
- English and Spanish (`--lang es`).
- Unit tests for attribution, grading, leftovers, impact and reports, and live tests against
  real public Shopify stores (`npm run test:live`).
