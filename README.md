# <img src="docs/crown.svg" width="30" alt=""> Gambit

[![CI](https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml/badge.svg)](https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-c8102e)](LICENSE)

Find out which apps slow down your Shopify store. [Leer en español](README.es.md).

Gambit measures which apps and third-party tags slow down a Shopify store. It loads the store with
Lighthouse on a simulated mobile phone, works out who put every script and request on the page
(the theme, each app, each tag, Shopify itself) and tells you, in plain words, how much of the
phone's processor time goes to apps and which ones to look at first.

![The top of the report: a plain verdict, the page numbers rated Good, Needs work or Poor, and a bar that splits the processor time between apps and tags and the rest of the page](docs/screenshots/report-summary.png)

## Quick start

You need Node.js 22.19 or later and Google Chrome (or Chromium) installed.

```sh
npx @red-king-software/gambit yourstore.com
```

Gambit prints a summary in the terminal and writes two files in the current folder:

- `gambit-yourstore.com.html`: a single, self-contained report you can open offline or send to
  someone. No external requests, no tracking.
- `gambit-yourstore.com.json`: the same data for your own scripts.

A run takes about a minute. Reports are in English by default; add `--lang es` for Spanish.

## Reading the report

### Who takes the time?

Processor time is what the phone spends running code, applying styles and
drawing the page while it loads on a mid-range phone (Lighthouse mobile profile: simulated 4x
slower processor and slow 4G). Lighthouse calls it main-thread work. One bar splits it in
percentages: apps and tags together in red, then Shopify, the page itself (HTML, styles, inline
scripts), the theme and work the browser does not tie to any file, in greys.

### Page numbers

The speed score, the time until the main content shows (LCP), the time the page
cannot respond (TBT) and the data downloaded, each rated Good, Needs work or Poor with
the limits Lighthouse itself uses.

### Weight of each app or tag

Every app and tag gets a weight, from its processor time or the data
it downloads, whichever is worse:

| Weight | Processor time | or data |
| --- | --- | --- |
| Very heavy | 1000 ms or more | 1000 KB or more |
| Heavy | from 500 ms | from 500 KB |
| A bit heavy | from 150 ms | from 200 KB |
| Light | less than that | less than that |

### Verdict

- Apps are too heavy: at least one app or tag is very heavy, or together they take half of the
  processor time or more.
- Apps are heavy: at least one is heavy, or together they take a quarter of the processor time
  or more.
- Apps are light: anything else.

The theme, Shopify and the page are shown for context but never count towards the verdict. The
report ends with a short glossary, and [docs/thresholds.md](docs/thresholds.md) explains where
these numbers come from.

![Apps and tags, heaviest first, each with its weight in words](docs/screenshots/report-pieces.png)

### Possible leftovers

Gambit points out code that often stays behind after an app is removed:
app requests that fail (404, 500...), libraries loaded more than once (two copies of jQuery, for
example) and legacy ScriptTags. These are hints, not certainties: check each one before you
remove anything.

## What you would gain without each app

```sh
npx @red-king-software/gambit yourstore.com --impact --runs 3 --impact-top 5
```

With `--impact`, Gambit loads the store again with each app or heavy tag blocked (Chrome's
`blockedUrlPatterns`, so nothing is changed in your store) and compares the median results:
main-thread time, Total Blocking Time, Largest Contentful Paint, performance score and bytes.

Lighthouse results vary from one run to the next, even on the same page. Gambit marks any gain
smaller than that variation as *within noise*. With one run per measurement it uses 25% of the
processor time, what we measured between two loads of the same unchanged page
([docs/thresholds.md](docs/thresholds.md#comparing-two-reports)), so only big gains stand out;
with `--runs 3` or more it uses the spread between your own baseline runs. More runs give steadier
numbers but take longer: the total is about `runs x (1 + apps and tags tested)` Lighthouse runs,
which is why `--impact-top` exists.

Blocking an app is a simulation. The real gain after uninstalling it can be different, for example
if another app depends on it or if the app leaves code in the theme. Blocking a tag manager also
blocks every tag it loads, so its gain can be larger than its own main-thread time.

## Before and after

```sh
npx @red-king-software/gambit yourstore.com --out before
# uninstall an app, change the theme...
npx @red-king-software/gambit yourstore.com --out after
npx @red-king-software/gambit compare before/gambit-yourstore.com.json after/gambit-yourstore.com.json
```

`gambit compare` puts two JSON reports side by side: the page numbers before and after, the apps
and tags that stopped loading, the new ones and the biggest changes. It also saves the comparison
as `gambit-compare-<store>.json`.

Each report is usually one load, and two loads of the same page with nothing changed already
differ. Changes no bigger than what we measured between two such loads are marked *within noise*
(the margins and how we measured them are in [docs/thresholds.md](docs/thresholds.md#comparing-two-reports)).
Gambit also warns when the two reports are for different pages, profiles or Lighthouse versions.

## Options

```text
gambit <store-url> [options]
gambit compare <before.json> <after.json> [--lang en|es] [--json] [--out <dir>]

  --impact            Measure again with each app blocked and estimate the gain
  --impact-top <n>    With --impact, only test the n heaviest apps and tags
  --runs <n>          Lighthouse runs per measurement with --impact (default 1)
  --desktop           Use Lighthouse's desktop profile instead of mobile
  --lang <en|es>      Report language (default en)
  --out <dir>         Folder for the reports (default: current folder)
  --json              Print the JSON report to stdout instead of the summary
  --no-html           Do not write the HTML report
  --chrome-path <p>   Chrome or Chromium to use
  -h, --help          Show this help
  -v, --version       Show the version
```

Exit codes: `0` when the report is written, `1` if the analysis fails, `2` for invalid arguments.
Set `NO_COLOR=1` to turn off colours in the terminal, or `GAMBIT_DEBUG=1` to print full errors.

![Terminal summary](docs/screenshots/terminal.png)

## How Gambit knows which app is which

Shopify leaves clear marks in the HTML and in the URLs of a Liquid store, and Gambit reads them in
this order:

1. **App blocks and app embeds**: `<!-- BEGIN app block: shopify://apps/<handle>/... -->` comments.
   Every URL inside belongs to that app, and so do inline scripts inside the block.
2. **Theme app extensions**: files under `cdn.shopify.com/extensions/<id>/`.
3. **Web pixels** (`/web-pixels@.../web-pixel-<id>@...`) and everything they load in their sandbox.
4. **Legacy ScriptTags**, listed by Shopify in the page (`asyncLoad`).
5. **App proxies**: `/apps/...` on the store's own domain.
6. **Theme** (`/cdn/shop/t/<n>/`), **store content** (images and files) and **Shopify** itself.
7. **Known vendors** from the open [third-party-web](https://github.com/patrickhulce/third-party-web)
   dataset (Google Tag Manager, Meta, TikTok...).
8. Anything else belongs to the app that loaded it, or becomes a tag named after its domain.

Each row of the report says which rule placed it ("app block in the HTML", "known vendor"...), and
opening the row lists every rule that matched.
[docs/attribution.md](docs/attribution.md) has the details and what we saw when we checked these
patterns on real stores.

## Limits

- Gambit measures one load of one page, the URL you give it, on a simulated phone. Try a product
  page or a collection too: apps are often heavier there.
- `--desktop` uses Lighthouse's desktop profile: a fast connection and no processor slowdown. The
  page numbers use Lighthouse's desktop limits, but the weight of each app and the verdict keep the
  mobile limits, so fewer apps look heavy. Compare desktop reports with desktop reports. The files
  end in `-desktop`, so they do not replace the mobile ones.
- Results change from run to run. Compare runs made on the same machine and network.
- Web pixels run in sandboxes (web workers or isolated iframes), so they barely use the page's main
  thread. Their requests and bytes still count.
- Code that an app or an agency pasted directly into theme files counts as theme, unless it loads a
  vendor Gambit can tie to an app.
- Headless storefronts (Hydrogen and similar) have no app blocks, so apps are recognised only by
  their vendors' domains. Gambit says so in the report.
- App names come from the block handle in the HTML (`judge-me-reviews` becomes "Judge Me Reviews")
  and may not match the App Store listing exactly. Web pixels are shown by id, because the page
  does not say which app owns them.

## Use it from code

```js
import {runGambit, renderHtml} from '@red-king-software/gambit';

const report = await runGambit('yourstore.com', {lang: 'en'});
console.log(report.verdict, report.pieces.slice(0, 5));
```

The JSON uses short codes that do not change with the language. `verdict` is `too-heavy`, `heavy`
or `light`. Each app and tag in `pieces` has a `grade`: `very-heavy`, `heavy`, `a-bit-heavy` or
`light`. `totals.appsPercent` is the whole percent of processor time that apps and tags take
together, the same number the report shows and the verdict uses.

To compare two saved reports from code:

```js
import {compareReports, readReport} from '@red-king-software/gambit';

const c = compareReports(readReport('before.json'), readReport('after.json'));
console.log(c.pieces.filter(p => p.status === 'gone'), c.page.mainThreadMs);
```

## Development

```sh
npm ci
npm run build
npm test            # unit tests, no network
npm run test:a11y   # accessibility check of the HTML report with axe-core (needs Chrome)
npm run test:live   # loads real public Shopify stores with Lighthouse (needs Chrome, a few minutes)
```

`npm run test:live` checks the attribution rules on real stores. You can choose the stores with
`GAMBIT_LIVE_STORES=one.com,two.com`.

## License and trademarks

MIT, see [LICENSE](LICENSE). Made by [Red King Software](https://github.com/Red-King-Software).

Shopify is a trademark of Shopify Inc. Gambit is an independent open-source project and is not
affiliated with, endorsed by or sponsored by Shopify Inc. Lighthouse is a Google project used here
under the Apache 2.0 license. App and vendor names belong to their owners and are shown only to
identify the code they serve. The report's icons come from
[Phosphor Icons](https://phosphoricons.com) (MIT).

The screenshots in this README come from a real public store measured on 4 December 2026. We do
not name it: the point is to show the report, not to judge a store.
