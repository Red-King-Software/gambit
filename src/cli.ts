#!/usr/bin/env node
/**
 * gambit <store-url> [options]
 * gambit <page-url> <page-url>... [options]
 * gambit compare <before.json> <after.json> [options]
 */
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {parseArgs} from 'node:util';
import {budgetExitCode, checkBudget, hasLimits, parseBudget, parseFailOn} from './budget.js';
import {compareReports, readReport} from './compare.js';
import {normalizeStoreUrl, runPages, VERSION} from './gambit.js';
import {strings, type Lang} from './i18n.js';
import {measurePlan, otherStore, pageTitles} from './pages.js';
import {canAnimate, createReporter, fileLink} from './progress.js';
import {renderCompareTerminal} from './report/compare-terminal.js';
import {renderAppCheck, renderBudget, renderTerminal, renderThemeStore, useColor} from './report/terminal.js';
import {checkThemeStore, themeStoreExitCode} from './theme-store.js';
import {appExitCode, checkApp} from './app-check.js';
import {askFolder, askFormats, parseSaveOption, prepareOutDir, reportBaseName, saveReports, type Ask, type SaveFormat} from './save.js';
import type {BudgetLimits, Report} from './types.js';

export {reportBaseName};

function compare(paths: string[], values: {lang?: string; json?: boolean; out?: string}): number {
  const lang: Lang = values.lang === 'es' ? 'es' : 'en';
  const t = strings(lang);
  if (paths.length !== 2) {
    console.error(t.compare.usage);
    return 2;
  }
  let comparison;
  try {
    comparison = compareReports(readReport(paths[0]!, lang), readReport(paths[1]!, lang), VERSION);
  } catch (error) {
    console.error(t.cli.failed((error as Error).message));
    return 1;
  }
  let outDir: string;
  try {
    outDir = prepareOutDir(values.out ?? process.cwd(), t);
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }
  const file = join(outDir, `${reportBaseName(comparison.after.url).replace(/^gambit-/, 'gambit-compare-')}.json`);
  const jsonText = `${JSON.stringify(comparison, null, 2)}\n`;
  writeFileSync(file, jsonText);
  if (values.json) process.stdout.write(jsonText);
  else process.stdout.write(`${renderCompareTerminal(comparison, {color: useColor(process.stdout), lang})}\n`);
  process.stderr.write(`${t.compare.saved(file)}\n`);
  return 0;
}

async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        pages: {type: 'boolean', default: false},
        'theme-store': {type: 'boolean', default: false},
        app: {type: 'string'},
        impact: {type: 'boolean', default: false},
        'impact-top': {type: 'string'},
        runs: {type: 'string'},
        mobile: {type: 'boolean', default: false},
        desktop: {type: 'boolean', default: false},
        lang: {type: 'string', default: 'en'},
        save: {type: 'string'},
        out: {type: 'string'},
        json: {type: 'boolean', default: false},
        'fail-on': {type: 'string'},
        budget: {type: 'string', multiple: true},
        'chrome-path': {type: 'string'},
        help: {type: 'boolean', short: 'h', default: false},
        version: {type: 'boolean', short: 'v', default: false},
      },
    });
  } catch (error) {
    console.error((error as Error).message);
    console.error(strings('en').cli.help);
    return 2;
  }
  const {values, positionals} = parsed;
  const lang: Lang = values.lang === 'es' ? 'es' : 'en';
  const t = strings(lang);

  if (values.version) {
    console.log(VERSION);
    return 0;
  }
  if (values.lang !== 'en' && values.lang !== 'es') {
    console.error(`--lang must be "en" or "es"`);
    return 2;
  }
  if (positionals[0] === 'compare' && !values.help) return compare(positionals.slice(1), values);
  if (values.help || !positionals.length) {
    (values.help ? console.log : console.error)(t.cli.help);
    return values.help ? 0 : 2;
  }
  if (values.pages && positionals.length > 1) {
    console.error(t.cli.pagesWithOneUrl);
    return 2;
  }

  const urls: string[] = [];
  for (const input of positionals) {
    try {
      urls.push(normalizeStoreUrl(input));
    } catch {
      console.error(t.cli.failed(`"${input}" is not a valid address`));
      return 2;
    }
  }
  const stray = otherStore(urls);
  if (stray) {
    console.error(t.cli.otherStore(stray, urls[0]!));
    return 2;
  }
  // --app measures what one app costs on mobile, as Shopify does.
  const app = values.app?.trim();
  if (values.app !== undefined && !app) {
    console.error(t.cli.appNeedsName);
    return 2;
  }
  if (app && values.desktop && !values.mobile) {
    console.error(t.cli.appOnDesktop);
    return 2;
  }
  // --theme-store and --app need the home page, a collection and a product: from one address they
  // find them.
  const themeStore = values['theme-store'];
  const {discover, plan, formFactors} = measurePlan(urls, {pages: values.pages, themeStore, app: Boolean(app), mobile: values.mobile, desktop: values.desktop});
  const toInt = (v: string | undefined, name: string): number | undefined => {
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} must be a whole number of 1 or more`);
    return n;
  };
  let runs: number | undefined;
  let impactTop: number | undefined;
  try {
    runs = toInt(values.runs, 'runs');
    impactTop = toInt(values['impact-top'], 'impact-top');
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }

  // Limits for CI, checked now so a typo does not cost a measurement.
  const limits: BudgetLimits = {};
  if (values['fail-on'] !== undefined) {
    const grade = parseFailOn(values['fail-on']);
    if (!grade) {
      console.error(t.cli.badFailOn(values['fail-on']));
      return 2;
    }
    limits.failOn = grade;
  }
  if (values.budget !== undefined) {
    try {
      Object.assign(limits, parseBudget(values.budget));
    } catch (error) {
      console.error(t.cli.badBudget((error as Error).message));
      return 2;
    }
  }
  const checking = hasLimits(limits);

  const several = plan.length > 1;
  let formats: SaveFormat[] | undefined;
  if (values.save !== undefined) {
    const parsedFormats = parseSaveOption(values.save);
    if (!parsedFormats) {
      console.error(t.cli.badSave(values.save));
      return 2;
    }
    formats = parsedFormats;
  }
  // Check the folder now when it is known, so a bad path does not cost a measurement.
  let outDir: string | undefined;
  if (values.out !== undefined || formats) {
    try {
      outDir = prepareOutDir(values.out ?? process.cwd(), t);
    } catch (error) {
      console.error((error as Error).message);
      return 2;
    }
  }
  // Questions only in a real terminal, and never when stdout carries the JSON.
  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY) && !values.json;

  // Progress goes to stderr so `--json > file` stays clean: the logo, a spinner and a bar in a
  // terminal, plain lines anywhere else.
  const log = (line: string) => process.stderr.write(`${line}\n`);
  const live = canAnimate(process.stderr);
  const progress = createReporter(process.stderr, {
    t,
    lang,
    profiles: formFactors,
    pages: several ? pageTitles(plan, t) : undefined,
    baselineRuns: runs ?? 1,
    impact: values.impact || Boolean(app),
    appOnly: Boolean(app) && !values.impact,
    live,
  });

  progress.intro(urls[0]!);
  let reports: Report[];
  let pageFailed = false;
  try {
    reports = await runPages(urls, {
      lang,
      impact: values.impact,
      app,
      runs,
      impactTop,
      chromePath: values['chrome-path'],
      formFactors,
      discover,
      onProgress: (e, measurement) => progress.gambit(e, measurement),
      onPage: e => {
        if (e.type === 'page') progress.page(e.index, e.url);
        else if (e.type === 'missing') progress.missing(e.index);
        else {
          pageFailed = true;
          progress.failed(e.index, e.error.message);
        }
      },
    });
    progress.finish();
  } catch (error) {
    progress.fail();
    console.error(t.cli.failed((error as Error).message));
    if (process.env.GAMBIT_DEBUG) console.error(error);
    return 1;
  }

  // With limits, each report says what went over them (in the JSON too), with --theme-store the
  // Theme Store check, and with --app the Built for Shopify one. Over a limit, under the score or
  // over the drop ends with 3; a check that could not be made (a page or the app not found or not
  // measured) ends with 1.
  if (checking) for (const report of reports) report.budget = checkBudget(report, limits);
  const themeCheck = themeStore ? checkThemeStore(reports, urls[0]) : undefined;
  if (themeCheck) for (const report of reports) report.themeStore = themeCheck;
  const appCheck = app ? checkApp(reports, app) : undefined;
  if (appCheck) for (const report of reports) report.builtForShopify = appCheck;
  const checks = checking || Boolean(themeCheck) || Boolean(appCheck);
  const codes = [checking ? budgetExitCode(reports) : 0, themeCheck ? themeStoreExitCode(themeCheck) : 0, appCheck ? appExitCode(appCheck) : 0];
  const done = !checks ? 0 : codes.includes(3) ? 3 : pageFailed || codes.includes(1) ? 1 : 0;

  // Results first: the summary here, or the JSON for scripts (and the check on stderr).
  if (values.json) {
    process.stdout.write(`${JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2)}\n`);
    if (checking) log(renderBudget(reports, {color: useColor(process.stderr)}));
    if (themeCheck) log(renderThemeStore(reports, {color: useColor(process.stderr)}));
    if (appCheck) log(renderAppCheck(reports, {color: useColor(process.stderr)}));
  }
  else {
    // As wide as the terminal (up to 100 columns); no second logo under the one drawn while measuring.
    const width = process.stdout.isTTY && process.stdout.columns ? Math.min(100, process.stdout.columns - 1) : 80;
    process.stdout.write(`${renderTerminal(reports, {color: useColor(process.stdout), width, logo: !(live && process.stdout.isTTY)})}\n`);
  }

  // Then what to save, and where.
  let rl: ReturnType<typeof createInterface> | undefined;
  const ask: Ask = async question => {
    if (!rl) {
      rl = createInterface({input: process.stdin, output: process.stderr});
      // Ctrl+C while asking: save nothing and finish.
      rl.on('SIGINT', () => rl!.close());
    }
    const closed = new Promise<null>(done => rl!.once('close', () => done(null)));
    return Promise.race([rl.question(question), closed]).catch(() => null);
  };
  try {
    if (!formats) {
      if (!interactive) {
        if (!values.json && !checks) log(t.cli.saveHint);
        return done;
      }
      formats = await askFormats(ask, t, log);
    }
    if (!formats.length) return done;
    outDir ??= (await askFolder(ask, t, log, process.cwd())) ?? undefined;
    if (!outDir) return done;
    const files = await saveReports(reports, formats, outDir, {
      chromePath: values['chrome-path'],
      onPdf: () => progress.step(t.cli.live.pdf, t.cli.makingPdf),
    });
    progress.finish();
    for (const file of files) log(t.cli.saved(live ? fileLink(file) : file));
    return done;
  } catch (error) {
    progress.fail();
    console.error(t.cli.failed((error as Error).message));
    if (process.env.GAMBIT_DEBUG) console.error(error);
    return 1;
  } finally {
    rl?.close();
  }
}

main(process.argv.slice(2)).then(
  code => {
    process.exitCode = code;
  },
  error => {
    console.error(error);
    process.exitCode = 1;
  },
);
