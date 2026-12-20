// /gambit/llms.txt: what Gambit is and where to read more, in plain text for AI assistants
// (https://llmstxt.org). Keep it to what the released version on npm does.
import type {APIRoute} from 'astro';
import {PAGES, SITE, absolute} from '../site';

const body = `# Gambit

> Gambit is a free, open-source command-line tool (MIT license) that measures a Shopify store with Lighthouse and shows which apps and tags slow it down, how much processor time and data each one costs, and which to look at first. It runs on your own computer, loads only the public pages like a visitor, and needs no account, no API key and no access to the Shopify admin. It is made by Red King Software and is not affiliated with Shopify.

Gambit is not a Shopify app: nothing is installed in the store, and it is not in the Shopify App Store. It is published on npm as \`@red-king-software/gambit\`.

## When to use it

- A Shopify store feels slow and you want to know which installed apps or marketing tags cause it.
- Before you uninstall an app, to estimate what you would gain without it.
- After you remove apps, to find code they left behind: failing app requests, libraries loaded twice, legacy ScriptTags.
- In CI, to fail a check when apps get too heavy or go over a budget.
- You build Shopify themes: to see what the theme itself costs, and to estimate the Theme Store speed requirement before you submit a theme.
- You build a Shopify app: to see what it costs on a store, and to estimate the Built for Shopify speed limit before you apply.

## How to run it

It needs Node.js 22.19 or later and Google Chrome.

- \`npx @red-king-software/gambit yourstore.com\`: measures the home page as a mid-range phone and as a desktop computer, then asks whether to save the report as HTML, PDF or JSON.
- \`npx @red-king-software/gambit yourstore.com --pages\`: also measures a collection and a product it finds on the store.
- \`npx @red-king-software/gambit yourstore.com --impact --runs 3 --impact-top 5\`: loads the store again with each of the five heaviest apps and tags blocked, and estimates the gain of each one. Gains smaller than the normal noise between runs are marked as such.
- \`npx @red-king-software/gambit compare before.json after.json\`: compares two saved reports, for example before and after uninstalling an app.
- \`npx @red-king-software/gambit yourstore.com --fail-on heavy --budget time=1s,data=500kb,share=25%\`: ends with exit code 3 when an app or tag is heavy, or when all apps and tags together go over the budget.
- \`npx @red-king-software/gambit yourtheme.myshopify.com --theme-store --runs 3\`: estimates the Theme Store speed requirement, an average Lighthouse performance score of at least 60 across the home page, a collection and a product, on mobile and on desktop. Each score is the median of three runs, as Shopify recommends. It ends with exit code 3 when a device averages under 60. A theme that is not published can be measured from its preview address with \`?preview_theme_id=\`.
- \`npx @red-king-software/gambit yourstore.myshopify.com --app "your app" --runs 3\`: estimates the Built for Shopify speed limit, which asks that an app not lower the mobile Lighthouse score by more than 10 points, weighted over the home page (17%), a product (40%) and a collection (43%). Gambit measures each page, then measures again with the app's files blocked. It ends with exit code 3 when the app takes more than 10 points off.
- \`--lang es\` prints everything in Spanish.

## How it works

Gambit ties every request and every slice of main-thread time to whoever put it on the page: the theme, each app, each tag or Shopify itself. It reads the marks Shopify leaves in the page (app block and app embed comments, theme app extension paths, web pixel sandboxes, legacy ScriptTags), follows which script loaded which, and adds the open third-party-web list of known vendors.

Each app and tag gets a weight from its processor time on a simulated mid-range phone or from the data it downloads, whichever is worse: very heavy from 1000 ms or 1000 KB, heavy from 500 ms or 500 KB, a bit heavy from 150 ms or 200 KB, light below that. The limits start from the roughly 2 seconds of main-thread work that Lighthouse considers good for a whole page. The theme and Shopify are shown for context but never count in the verdict on apps, because they cannot be uninstalled.

## Limits

- Lighthouse results change from one load to the next. Compare runs made on the same machine, and use \`--runs\` for steadier numbers.
- Blocking an app is a simulation: the real gain after uninstalling can be different.
- Headless storefronts (Hydrogen and similar) have no app blocks, so apps are recognised only by their vendors' domains.
- \`--theme-store\` and \`--app\` are estimates made with Lighthouse on your own computer, not Shopify's review, which measures on its own benchmark store and machines. \`--app\` blocks the app's files instead of uninstalling it, so code the app adds to the theme still loads. Measure a theme on a store without apps, and an app on a development store with a clean theme and no other apps.

## Pages

- [Home](${absolute(PAGES.home.en)}): what the report shows, ways to run it, how heavy is heavy, questions.
- [How to find which app is slowing down your Shopify store](${absolute(PAGES.guide.en)}): a step-by-step guide.
- [How to check your theme against the Shopify Theme Store speed requirement](${absolute(PAGES.theme.en)}): what the requirement asks, how Shopify measures it and how to estimate it with \`--theme-store\`.
- [How to test your app against the Built for Shopify performance requirement](${absolute(PAGES.app.en)}): the 10-point limit, the page weights and how to estimate it with \`--app\`.
- [How Gambit works](${absolute(PAGES.method.en)}): attribution rules, weights, noise between runs and limits.
- In Spanish: [Inicio](${absolute(PAGES.home.es)}), [Cómo saber qué app ralentiza tu tienda Shopify](${absolute(PAGES.guide.es)}), [Cómo comprobar si tu tema cumple el requisito de velocidad de la Shopify Theme Store](${absolute(PAGES.theme.es)}), [Cómo probar si tu app cumple el requisito de rendimiento de Built for Shopify](${absolute(PAGES.app.es)}), [Cómo funciona Gambit](${absolute(PAGES.method.es)}).

## Source and package

- [GitHub repository](${SITE.repo}): source code, README and issues.
- [npm package](${SITE.npm})
- [Attribution rules](${SITE.docs}/attribution.md)
- [How the weights were chosen](${SITE.docs}/thresholds.md)
- [Changelog](${SITE.repo}/blob/main/CHANGELOG.md)
`;

export const GET: APIRoute = () =>
  new Response(body, {headers: {'Content-Type': 'text/plain; charset=utf-8'}});
