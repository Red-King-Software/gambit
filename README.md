<p align="center">
  <img src="docs/crown.svg" width="64" alt="">
</p>

<h1 align="center">Gambit</h1>

<p align="center">
  <strong>Find out which apps slow down your Shopify store.</strong><br>
  Run one command and see, in plain words, how much processor time goes to apps and which ones to look at first.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@red-king-software/gambit"><img src="https://img.shields.io/npm/v/%40red-king-software%2Fgambit?color=c8102e&label=npm" alt="npm version"></a>
  <a href="https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml"><img src="https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/node/v/%40red-king-software%2Fgambit?color=4b5563&label=node" alt="Node.js 22.19 or later">
  <a href="https://github.com/Red-King-Software/gambit/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-4b5563" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://red-king-software.github.io/gambit/">Website</a>
  &nbsp;·&nbsp;
  <a href="https://red-king-software.github.io/gambit/guides/find-slow-shopify-apps/">Guide</a>
  &nbsp;·&nbsp;
  <a href="https://red-king-software.github.io/gambit/how-it-works/">How it works</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Red-King-Software/gambit/blob/main/README.es.md">Leer en español</a>
</p>

![The top of the report: a tab for each device, a plain verdict, the page numbers rated Good, Needs work or Poor, and a bar that splits the processor time between apps and tags and the rest of the page](docs/screenshots/report-summary.png)

- **Measures** the store with Lighthouse, as a mid-range phone and as a desktop computer.
- **Attributes** every script and request on the page to whoever put it there: the theme, each app,
  each tag, Shopify itself.
- **Explains** in plain words how much processor time goes to apps, how heavy each one is and which
  to look at first.

## Who it is for

### Store developers and agencies

Find which apps and tags slow a store down on the pages where they load
([several pages](#several-pages)), estimate what you would gain without each one
([impact](#what-you-would-gain-without-each-app)), find the code that uninstalled apps left behind
([possible leftovers](#possible-leftovers)) and compare the store
[before and after](#before-and-after) a change.

```sh
npx @red-king-software/gambit yourstore.com --pages
```

Guide: [How to find which app is slowing down your Shopify store](https://red-king-software.github.io/gambit/guides/find-slow-shopify-apps/)

### Theme developers

See what the theme itself costs in the [Theme and media](#theme-and-media) section: its own scripts
and stylesheets, images, videos, fonts and the largest element on screen. Before you submit a theme,
estimate the [Theme Store speed requirement](#theme-store-speed): an average Lighthouse performance
score of at least 60 across the home page, a collection and a product, on mobile and on desktop.

```sh
npx @red-king-software/gambit yourtheme.myshopify.com --theme-store --runs 3
```

Guide: [How to check your theme against the Shopify Theme Store speed requirement](https://red-king-software.github.io/gambit/guides/check-theme-store-speed-requirement/)

### App developers

See what your app costs on a store, in processor time and data, on each page where it loads. Before
you apply for Built for Shopify, estimate its [speed limit](#built-for-shopify-speed): the app may
lower the weighted mobile Lighthouse score of the home page, a product and a collection by 10
points at most.

```sh
npx @red-king-software/gambit yourstore.myshopify.com --app "your app" --runs 3
```

Guide: [How to test your app against the Built for Shopify performance requirement](https://red-king-software.github.io/gambit/guides/test-app-built-for-shopify-performance/)

## Quick start

You need **Node.js 22.19** or later and **Google Chrome** (or Chromium).

```sh
npx @red-king-software/gambit yourstore.com
```

1. Gambit loads the store twice, as a phone and as a desktop computer. About two minutes, one per
   device.
2. It shows the results in the terminal.
3. It asks whether to save the report, and where:

```text
Save the report? h = HTML, p = PDF, j = JSON, several at once (hp), Enter = no: hp
Folder (Enter = C:\Users\you): reports
```

<img src="docs/screenshots/progress.png" width="620" alt="Gambit measuring a store: mobile done, desktop loading, 68% done and about 40 s left">

## Common tasks

Here `gambit` is short for `npx @red-king-software/gambit`. To type just `gambit`, install it once
with `npm install -g @red-king-software/gambit`.

| I want to... | Run |
| --- | --- |
| Measure the home page on phone and desktop | `gambit yourstore.com` |
| Measure only one device | `gambit yourstore.com --mobile` (or `--desktop`) |
| [Also measure a collection and a product](#several-pages) | `gambit yourstore.com --pages` |
| [Choose the pages myself](#several-pages) | `gambit yourstore.com yourstore.com/products/mug` |
| [See what I would gain without each app](#what-you-would-gain-without-each-app) | `gambit yourstore.com --impact` |
| [Compare before and after a change](#before-and-after) | `gambit compare before.json after.json` |
| [Save without being asked, in a script or CI](#options) | `gambit yourstore.com --save html,pdf --out reports` |
| [Fail a CI check when apps get too heavy](#budgets-in-ci) | `gambit yourstore.com --mobile --fail-on heavy` |
| [Check a theme against the Theme Store speed requirement](#theme-store-speed) | `gambit yourtheme.myshopify.com --theme-store --runs 3` |
| [Check an app against the Built for Shopify speed limit](#built-for-shopify-speed) | `gambit yourstore.myshopify.com --app "your app" --runs 3` |
| Get the report in Spanish | `gambit yourstore.com --lang es` |
| [Use the results in my own code](#use-it-from-code) | `import {runGambit} from '@red-king-software/gambit'` |

## What you get

| Output | What it is |
| --- | --- |
| **Terminal** | A summary: the verdict, who takes the time, the page numbers, the heaviest apps and tags, possible leftovers, and the theme and media. |
| **HTML** | One self-contained file with a tab for each device. Open it offline or send it to someone: no external requests, no tracking. |
| **PDF** | The same report, ready to print or attach to an email, each device on its own pages. Chrome makes it. |
| **JSON** | The data for your own scripts and for `gambit compare`, one file per device: `gambit-yourstore.com.json` and `gambit-yourstore.com-desktop.json`. |

<img src="docs/screenshots/terminal.png" width="560" alt="Terminal summary with mobile and desktop side by side">

## Reading the report

### Verdict

The report opens with one of three verdicts. When an app or tag weighs more than *Light*, it also
names the one to start with.

| Verdict | When |
| --- | --- |
| **Apps are too heavy** | At least one app or tag is very heavy, or together they take half of the processor time or more. |
| **Apps are heavy** | At least one is heavy, or together they take a quarter of the processor time or more. |
| **Apps are light** | Anything else. |

The theme, Shopify and the page are shown for context but never count towards the verdict.

### Page numbers

The speed score, the time until the main content shows (LCP), the time the page cannot respond
(TBT) and the data downloaded, each rated **Good**, **Needs work** or **Poor** with the limits
Lighthouse itself uses.

### Who takes the time?

One bar splits the processor time in percentages: apps and tags together in red, then Shopify, the
page itself (HTML, styles, inline scripts), the theme and work the browser does not tie to any file,
in greys.

Processor time is what a mid-range phone spends running code, applying styles and drawing the page
while it loads (Lighthouse mobile profile: a 4x slower processor and slow 4G). Lighthouse calls it
main-thread work.

### Weight of each app or tag

Every app and tag gets a weight from its processor time or the data it downloads, whichever is
worse:

| Weight | Processor time | or data |
| --- | --- | --- |
| **Very heavy** | 1000 ms or more | 1000 KB or more |
| **Heavy** | from 500 ms | from 500 KB |
| **A bit heavy** | from 150 ms | from 200 KB |
| **Light** | less than that | less than that |

![Apps and tags, heaviest first, each with its weight in words](docs/screenshots/report-pieces.png)

### Possible leftovers

Gambit points out code that often stays behind after an app is removed: app requests that fail
(404, 500...), libraries loaded more than once (two copies of jQuery, for example) and legacy
ScriptTags. These are hints, not certainties: check each one before you remove anything.

### Theme and media

Everything the page loads apart from apps and tags, in four groups: the theme's own code (its
scripts and stylesheets), images, videos and fonts. Each group shows how many files, the processor
time and the data, and each file gets a weight on the same scale as apps. The section also names
the largest element on screen (LCP): an image, a video or text, with its size and who loaded it.

Images, videos and fonts that an app or a tag loads stay with that app or tag. Video players from
YouTube, Vimeo or Wistia count as tags for now. This section does not change the verdict.

The report ends with a short glossary, and [docs/thresholds.md](docs/thresholds.md) explains where
these numbers come from.

## What you would gain without each app

```sh
npx @red-king-software/gambit yourstore.com --impact --runs 3 --impact-top 5
```

With `--impact`, Gambit loads the store again with each app or heavy tag blocked and compares the
median results: main-thread time, Total Blocking Time, Largest Contentful Paint, performance score
and bytes. Nothing changes in your store: Chrome blocks the files (`blockedUrlPatterns`). The result
is the *If you remove it* column of the report.

<details>
<summary>Noise, runs and what blocking an app means</summary>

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

</details>

## Several pages

Many apps only load on some pages: reviews and upsells on product pages, filters on collections.
The home page alone misses them. Add `--pages` and Gambit also measures a collection and a product
of the same store:

```sh
npx @red-king-software/gambit yourstore.com --pages
```

To choose the pages yourself, give several addresses of the same store:

```sh
npx @red-king-software/gambit yourstore.com yourstore.com/collections/coffee yourstore.com/products/mug
```

The summary starts with the verdict of each page and a map of apps: each app or tag with its
processor time on each page, so the ones that only load on product pages stand out. The HTML report
has an *All pages* tab with the same table and map, and a tab with the full report of each page.

<details>
<summary>How Gambit picks the pages, devices and file names</summary>

Gambit finds the pages in the ones it has already loaded, so it makes no extra requests: the first
collection the page links to (or `/collections/all` if it links to none), then the first product
on that collection. Where a script draws the products, it reads their addresses in the page's code.
Gift cards come last. If the address you give is already a collection or a product, it adds the
other one. A page it cannot find or load is left out, and the run goes on with the rest.

Several pages are measured on mobile only, about a minute each. Add `--desktop` for desktop, or
`--mobile --desktop` for both.

The HTML and the PDF hold every page (`gambit-yourstore.com-pages.html`). The JSON is one file per
page and device, named after the page: `gambit-yourstore.com.json`,
`gambit-yourstore.com-collections-coffee.json`, `gambit-yourstore.com-products-mug.json`. With
`--json`, Gambit prints a list with every page in the order measured.

</details>

## Before and after

```sh
npx @red-king-software/gambit yourstore.com --save json --out before
# uninstall an app, change the theme...
npx @red-king-software/gambit yourstore.com --save json --out after
npx @red-king-software/gambit compare before/gambit-yourstore.com.json after/gambit-yourstore.com.json
```

`gambit compare` puts two JSON reports side by side: the page numbers before and after, the apps
and tags that stopped loading, the new ones and the biggest changes. It also saves the comparison
as `gambit-compare-<store>.json`.

<details>
<summary>Devices and noise</summary>

Each JSON holds one device. For desktop, compare the `-desktop.json` files.

Each report is usually one load, and two loads of the same page with nothing changed already
differ. Changes no bigger than what we measured between two such loads are marked *within noise*
(the margins and how we measured them are in [docs/thresholds.md](docs/thresholds.md#comparing-two-reports)).
Gambit also warns when the two reports are for different pages, profiles or Lighthouse versions.

</details>

## Budgets in CI

`--fail-on` and `--budget` turn the measurement into a check that passes or fails, for CI or a
script. Gambit measures as usual, adds a *Budget* section at the end of the summary and ends with
exit code `3` if anything goes over a limit.

```sh
npx @red-king-software/gambit yourstore.com --mobile --fail-on heavy --budget time=1s,data=500kb
```

| Limit | Fails when |
| --- | --- |
| `--fail-on heavy` | An app or tag weighs that much or more: `a-bit-heavy`, `heavy` or `very-heavy`. |
| `--budget time=1s` | All apps and tags together take more processor time (`ms` or `s`). |
| `--budget data=500kb` | All apps and tags together download more data (`kb` or `mb`). |
| `--budget share=25%` | All apps and tags together take a bigger share of the processor time. |

Each line of the section says what went over, and for a total, which app or tag adds the most to
it. A limit is a maximum: a value equal to it is within. `--budget` takes several limits separated
by commas, or can be given more than once.

With several pages or both devices, Gambit checks every page and device, and each line says which
one went over. A page that could not be measured was not checked, so the run then ends with `1`
even if the others are within.

Processor times are Lighthouse's mobile times, and two loads of the same page differ: in 9 of 10
stores, by less than 22% of processor time ([docs/thresholds.md](docs/thresholds.md#comparing-two-reports)).
Leave some room above what you measure today, or a check can fail on noise alone.

With `--json`, each report carries `budget`: its `limits`, whether it `passed`, and its `failures`.
A failure of `type` `grade` names the app or tag (`pieceId`, `name`, `grade`); one of `type`
`time`, `data` or `share` gives the `value` and the `limit` (in ms, bytes or whole percent) and the
app or tag that adds the most (`heaviest`). The section also goes to stderr, so CI logs show it.

## Theme Store speed

For theme developers. The Theme Store asks a theme for an average Lighthouse performance score of
at least 60 across the home page, a product and a collection, on mobile and on desktop
([requirements](https://shopify.dev/docs/storefronts/themes/store/requirements)). `--theme-store`
estimates it:

```sh
npx @red-king-software/gambit yourtheme.myshopify.com --theme-store --runs 3
```

Gambit measures the home page, finds a collection and a product as `--pages` does, and measures
each one on mobile and on desktop. The summary ends with a *Theme Store* section: the average of
each device, the score of each page and whether it reaches 60. The HTML report shows it as a table
in its first tab.

- **Runs.** Shopify recommends the median of at least three runs per page. With `--runs 3` each
  score is the median of three Lighthouse runs: 18 runs in all, about 10 minutes. Without it, each
  score comes from one run.
- **A theme that is not published.** Give its preview address, with `?preview_theme_id=`. The
  collection and the product Gambit finds keep it, and the section names the theme Shopify showed,
  or warns when a page showed another one.
- **Only the theme.** The score counts everything on the page, apps and tags too. Measure the theme
  on a store without apps, such as its demo store or a development store.
- **An estimate.** This is Lighthouse on your computer or your CI runner, not Shopify's review.
  Scores move between runs and machines, so leave some room above 60.

It ends with exit code `3` when a device averages under 60, and with `1` when a page could not be
found or measured, so it also works as a CI check. `--mobile` or `--desktop` checks one device
only: the section says the other was not measured, and the run does not fail for that. With
`--json`, each report carries `themeStore`: `minScore`, `passed`, `previewThemeId` and, for each
device, its `pages` (`kind`, `url`, `score`, `runs`, `theme`), `missing`, `average` and `passed`.

## Built for Shopify speed

For app developers, and for stores that want to check an app. Built for Shopify asks that an app
not lower the store's Lighthouse performance score by more than 10 points
([requirements](https://shopify.dev/docs/apps/launch/built-for-shopify/requirements)). Shopify
measures the mobile score of the home page, a product and a collection before and after the app
is installed, and weights them 17%, 40% and 43%
([how Shopify tests it](https://shopify.dev/docs/apps/build/performance/storefront)). `--app`
estimates it:

```sh
npx @red-king-software/gambit yourstore.myshopify.com --app "your app" --runs 3
```

Gambit measures the home page, finds a collection and a product as `--pages` does, and measures
each one on mobile. On each page where the app loads, it measures again with the app's files
blocked. The summary ends with a *Built for Shopify* section: how many points the app takes off
the weighted score, the score of each page with and without it, and a ✓ or ✗ against the limit.
The HTML report shows it as a table in its first tab.

- **The name.** Use the name of the app as the report shows it, or part of it: `--app klaviyo` or
  `--app "judge.me"`. Case, spaces and punctuation do not matter. When several apps or tags match,
  Gambit blocks them together, and the section says what it blocked. When none matches, it lists
  the ones it found.
- **Runs.** With `--runs 3`, each score is the median of three runs with the app and three
  without it: up to 18 runs, about 10 minutes. Without it, each score comes from one run, and one
  run is not enough to tell a few points apart.
- **An estimate.** Shopify installs the app; Gambit blocks its files. Code the app adds to the
  theme, such as inline scripts or styles, still loads, so the real drop can be larger. To check
  your own app, measure a development store with a clean theme, such as Horizon, and no other apps,
  as Shopify suggests.

It ends with exit code `3` when the app takes more than 10 points off, and with `1` when the check
could not be made: a page could not be found or measured, or no app matched the name. `--app`
measures on mobile, as Shopify does, so it does not take `--desktop` alone. It works with
`--impact`, which still tests the other apps, and with `--theme-store`. With `--json`, each report
carries `app`: the apps and tags it matched on that page and what blocking them changed
(`impact`), and `builtForShopify`, the same in every report: `app`, `maxDrop`, `found`, `withApp`,
`withoutApp`, `change`, `passed` and, for each page, its `kind`, `url`, `weight`, `pieces`,
`withApp`, `withoutApp` and `runs`.

## Options

```text
gambit <store-url> [options]
gambit <page-url> <page-url>... [options]
gambit compare <before.json> <after.json> [--lang en|es] [--json] [--out <dir>]

  --pages             Also measure a collection and a product found on the store
  --theme-store       Check the Theme Store speed requirement: an average score
                      of 60 on the home page, a collection and a product, on
                      mobile and desktop
  --app <name>        Check the Built for Shopify speed limit for this app: it
                      may lower the mobile score by 10 points at most
  --mobile            Measure only with Lighthouse's mobile profile
  --desktop           Measure only with Lighthouse's desktop profile
  --save <formats>    Save without asking: html, pdf, json or all (--save html,pdf)
  --out <dir>         Folder for the saved files (default: current folder)
  --impact            Measure again with each app blocked and estimate the gain
  --impact-top <n>    With --impact, only test the n heaviest apps and tags
  --runs <n>          Lighthouse runs per page; the report uses the median run
                      (default 1)
  --lang <en|es>      Language (default en)
  --json              Print the JSON to stdout instead of the summary
  --fail-on <grade>   Exit with code 3 if an app or tag is this heavy or more:
                      a-bit-heavy, heavy or very-heavy
  --budget <limits>   Exit with code 3 if all apps and tags together go over
                      these limits: time=500ms,data=500kb,share=25%
  --chrome-path <p>   Chrome or Chromium to use
  -h, --help          Show this help
  -v, --version       Show the version
```

Gambit only asks when it runs in a terminal. In a script, in CI or with `--json` it saves only what
`--save` says, and with both devices `--json` prints a list with the mobile report first. It checks
the folder before it loads the store, so a typo does not cost a measurement.

In CI, in a pipe, or with `NO_COLOR` or `TERM=dumb`, it prints one plain line per step instead of
the progress bar. The files it saves are links you can click in terminals that support them.

| Exit code | Meaning |
| --- | --- |
| `0` | The measurement finished, and the checks asked for passed: `--fail-on`, `--budget`, `--theme-store`, `--app`. |
| `1` | The analysis or saving failed. With a check, also when a page could not be found or measured, or no app matched `--app`. |
| `2` | Invalid arguments, or a folder Gambit cannot write to. |
| `3` | Something went over the limits of `--fail-on` or `--budget` ([Budgets in CI](#budgets-in-ci)), a device averages under 60 with `--theme-store` ([Theme Store speed](#theme-store-speed)), or the app takes more than 10 points off with `--app` ([Built for Shopify speed](#built-for-shopify-speed)). |

Set `NO_COLOR=1` to turn off colours in the terminal, or `GAMBIT_DEBUG=1` to print full errors.

## How Gambit knows which app is which

Shopify leaves clear marks in the HTML and in the URLs of a Liquid store. Gambit reads them in a
fixed order, from app blocks to known vendors, and each row of the report says which rule placed it
("app block in the HTML", "known vendor"...). Opening the row lists every rule that matched.

<details>
<summary>The nine rules, in order</summary>

1. **App blocks and app embeds**: `<!-- BEGIN app block: shopify://apps/<handle>/... -->` comments.
   Every URL inside belongs to that app, and so do inline scripts inside the block.
2. **Theme app extensions**: files under `cdn.shopify.com/extensions/<id>/`.
3. **Web pixels** (`/web-pixels@.../web-pixel-<id>@...`) and everything they load in their sandbox.
4. **Legacy ScriptTags**, listed by Shopify in the page (`asyncLoad`).
5. **App proxies**: `/apps/...` on the store's own domain.
6. **Theme** (`/cdn/shop/t/<n>/`), **store content** (images and files) and **Shopify** itself,
   including the inline scripts Shopify prints in the page.
7. **Public CDNs for libraries and fonts** (jsDelivr, cdnjs, unpkg, Google Fonts...): the file
   belongs to the app, tag or theme that loaded it.
8. **Known vendors** from the open [third-party-web](https://github.com/patrickhulce/third-party-web)
   dataset (Google Tag Manager, Meta, TikTok...).
9. Anything else belongs to the app that loaded it, or becomes a tag named after its domain.

[docs/attribution.md](docs/attribution.md) has the details and what we saw when we checked these
patterns on real stores.

</details>

<details>
<summary>Limits</summary>

- Gambit measures one load of each page, on a simulated phone and desktop computer. Measure a
  product page and a collection too (`--pages`): apps are often heavier there.
- Desktop uses Lighthouse's desktop profile: a fast connection and no processor slowdown. The page
  numbers use Lighthouse's desktop limits, but the weight of each app and the verdict keep the
  mobile limits, so fewer apps look heavy there. Compare desktop with desktop.
- Results change from run to run. Compare runs made on the same machine and network.
- Web pixels run in sandboxes (web workers or isolated iframes), so they barely use the page's main
  thread. Their requests and bytes still count.
- Code that an app or an agency pasted directly into theme files counts as theme or page. An inline
  script counts for an app or a tag only when its id, a global it defines or its URLs name exactly
  one found on the same page.
- Headless storefronts (Hydrogen and similar) have no app blocks, so apps are recognised only by
  their vendors' domains. Gambit says so in the report.
- App names come from the block handle in the HTML (`judge-me-reviews` becomes "Judge Me Reviews")
  and may not match the App Store listing exactly. Web pixels are shown by id, because the page
  does not say which app owns them, unless an account ID from their settings appears in the
  requests of exactly one app or tag of the page.

</details>

## Use it from code

```js
import {runGambit, renderHtml} from '@red-king-software/gambit';

const report = await runGambit('yourstore.com', {lang: 'en'});
console.log(report.verdict, report.pieces.slice(0, 5));
```

The JSON uses short codes that do not change with the language:

| Field | Values |
| --- | --- |
| `verdict` | `too-heavy`, `heavy` or `light` |
| `pieces[].grade` | `very-heavy`, `heavy`, `a-bit-heavy` or `light` |
| `totals.appsPercent` | The whole percent of processor time that apps and tags take together, the same number the report shows and the verdict uses. |
| `budget` | Only with `--fail-on` or `--budget`: `limits`, `passed` and `failures` ([Budgets in CI](#budgets-in-ci)). `checkBudget(report, limits)` makes the same check from code. |
| `themeStore` | Only with `--theme-store`, the same in every report of the run ([Theme Store speed](#theme-store-speed)). `checkThemeStore(reports)` makes the same check from code. |
| `app`, `builtForShopify` | Only with `--app` ([Built for Shopify speed](#built-for-shopify-speed)). `runPages` and `runGambit` take the same `app` option, and `checkApp(reports)` makes the check. |
| `scores` | Only with `--runs` of 2 or more: the performance score of each run, in order. The rest of the report comes from the median run by processor time. |
| `themeAndMedia` | `themeCode`, `images`, `videos` and `fonts`, each with `count`, `transferBytes`, `mainThreadMs` and its `files`, heaviest first, each with a `grade`. `lcp` is the largest element on screen: `type` (`image`, `video` or `text`), its file and who loaded it. Reports from 0.2 and older do not have it. |

<details>
<summary>Desktop, saving, several pages and comparing from code</summary>

`formFactor: 'desktop'` measures desktop. `renderHtml` and `renderTerminal` take one report or
several (`renderTerminal` also takes `width`, 80 by default, and `logo: false` to start at the
verdict), and `saveReports` writes them as the CLI does (the PDF needs Chrome):

```js
import {runGambit, saveReports} from '@red-king-software/gambit';

const reports = [await runGambit('yourstore.com'), await runGambit('yourstore.com', {formFactor: 'desktop'})];
await saveReports(reports, ['html', 'pdf', 'json'], 'reports');
```

`runPages` measures several pages, as `--pages` or several addresses do. It returns every report,
page by page, and leaves out a page it cannot find or load (`onPage` tells you which):

```js
import {runPages, saveReports} from '@red-king-software/gambit';

const reports = await runPages(['yourstore.com'], {discover: true, formFactors: ['mobile']});
await saveReports(reports, ['html', 'json'], 'reports');
```

To compare two saved reports:

```js
import {compareReports, readReport} from '@red-king-software/gambit';

const c = compareReports(readReport('before.json'), readReport('after.json'));
console.log(c.pieces.filter(p => p.status === 'gone'), c.page.mainThreadMs);
```

</details>

## Development

```sh
npm ci
npm run build
npm test            # unit tests, no network
npm run test:a11y   # accessibility check of the HTML report with axe-core (needs Chrome)
npm run test:live   # loads real public Shopify stores with Lighthouse (needs Chrome, a few minutes)
```

`npm run test:live` checks the attribution rules on real stores. You can choose the stores with
`GAMBIT_LIVE_STORES=one.com,two.com`. To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License and trademarks

MIT, see [LICENSE](LICENSE). Made by [Red King Software](https://github.com/Red-King-Software).

Shopify is a trademark of Shopify Inc. Gambit is an independent open-source project and is not
affiliated with, endorsed by or sponsored by Shopify Inc. Lighthouse is a Google project used here
under the Apache 2.0 license. App and vendor names belong to their owners and are shown only to
identify the code they serve. The report's icons come from
[Phosphor Icons](https://phosphoricons.com) (MIT), and its typeface is
[Instrument Sans](https://github.com/Instrument/instrument-sans) by The Instrument Sans Project
Authors, embedded in the HTML report under the SIL Open Font License 1.1.

The screenshots in this README come from a real public store measured on 4 and 5 December 2026. We do
not name it: the point is to show the report, not to judge a store.
