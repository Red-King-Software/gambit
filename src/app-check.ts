/**
 * The Built for Shopify speed limit, estimated with `--app`: an app must not lower the store's
 * Lighthouse performance score by more than 10 points. Shopify measures the mobile score of the home
 * page, a product and a collection before and after installing the app, and weights them 17%, 40%
 * and 43%.
 * https://shopify.dev/docs/apps/launch/built-for-shopify/requirements
 * https://shopify.dev/docs/apps/build/performance/storefront
 *
 * Gambit blocks the app's files instead of uninstalling it, so code the app adds to the theme still
 * loads: this is a lab estimate, not Shopify's review.
 */
import {isPiece} from './grade.js';
import type {Strings} from './i18n.js';
import {pageKind} from './pages.js';
import {pageScore} from './theme-store.js';
import type {AppCheck, AppCheckPage, Piece, Report, ThemeStoreKind} from './types.js';

export const APP_MAX_DROP = 10;
/** Pages Shopify weighs, in the order of its documentation, and their weight. */
export const APP_PAGE_WEIGHTS: Readonly<Record<ThemeStoreKind, number>> = {home: 0.17, product: 0.4, collection: 0.43};
export const APP_PAGE_KINDS: readonly ThemeStoreKind[] = ['home', 'product', 'collection'];

const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
/** An app or tag with files of its own, which blocking can take out of the page. */
const blockable = (p: Piece) => isPiece(p) && p.blockPatterns.length > 0;

/**
 * The apps and tags of a page that `query` names: its name or id as Gambit reports them, without
 * case, spaces or punctuation (`--app "judge.me"` finds Judge.me Reviews). Three letters or more
 * also match part of a name; shorter only match a whole one. All of them are blocked together.
 */
export function findApp(pieces: Piece[], query: string): Piece[] {
  const q = words(query);
  if (!q) return [];
  const keys = (p: Piece) => [words(p.name), words(p.id.slice(p.id.indexOf(':') + 1))];
  return pieces.filter(p => blockable(p) && keys(p).some(k => k === q || (q.length >= 3 && k.includes(q))));
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The check for the reports of one run: the first mobile page of each kind, its score with the app
 * (as measured) and without it (with the app blocked), weighted as Shopify does.
 */
export function checkApp(reports: Report[], app = reports.find(r => r.app)?.app?.query ?? ''): AppCheck {
  const mobile = reports.filter(r => (r.formFactor ?? 'mobile') === 'mobile');
  const pages: AppCheckPage[] = [];
  const missing: ThemeStoreKind[] = [];
  for (const kind of APP_PAGE_KINDS) {
    const report = mobile.find(r => pageKind(r.url) === kind);
    if (!report) {
      missing.push(kind);
      continue;
    }
    const withApp = pageScore(report);
    const on = report.app?.pieces.length ? report.app : undefined;
    const points = on?.impact?.scorePoints;
    const withoutApp = withApp === null ? null : !on ? withApp : typeof points === 'number' ? withApp + points : null;
    pages.push({kind, url: report.url, weight: APP_PAGE_WEIGHTS[kind], pieces: on ? on.pieces.map(p => p.name) : [], withApp, withoutApp, runs: report.scores?.length || 1});
  }
  const found = pages.some(p => p.pieces.length > 0);
  const complete = !missing.length && pages.every(p => p.withApp !== null && p.withoutApp !== null);
  const weigh = (key: 'withApp' | 'withoutApp') => pages.reduce((sum, p) => sum + p.weight * (p[key] as number), 0);
  const withApp = !missing.length && pages.every(p => p.withApp !== null) ? round(weigh('withApp')) : null;
  const scored = complete && found;
  const change = scored ? round(weigh('withApp') - weigh('withoutApp')) : null;
  const others = found
    ? undefined
    : [...new Map(mobile.flatMap(r => r.pieces.filter(blockable).map(p => [p.id, p] as const))).values()].sort((a, b) => b.mainThreadMs - a.mainThreadMs).map(p => p.name);
  return {
    app,
    maxDrop: APP_MAX_DROP,
    pages,
    missing,
    found,
    ...(others ? {others: [...new Set(others)]} : {}),
    withApp,
    withoutApp: scored ? round(weigh('withoutApp')) : null,
    change,
    passed: change === null ? null : change >= -APP_MAX_DROP,
  };
}

/** Exit code of the check: 3 over the limit, 1 when it could not be made (a page, a score or the app missing). */
export function appExitCode(check: AppCheck): 0 | 1 | 3 {
  return check.passed === false ? 3 : check.passed === null ? 1 : 0;
}

/**
 * The app as the check names it: the names of what was blocked, leaving out one that holds another
 * (the app's pixel, "Pixel · Klaviyo", goes with "Klaviyo"), or the name given.
 */
export function appName(check: AppCheck, t: Strings): string {
  const names = [...new Set(check.pages.flatMap(p => p.pieces))];
  const main = names.filter(n => !names.some(other => other !== n && n.includes(other)));
  return main.length ? t.appCheck.list(main) : check.app;
}

/**
 * Notes under the check: what is missing, where the app was not found, what was blocked, the runs
 * behind each score, and that it is a lab estimate.
 */
export function appCheckNotes(check: AppCheck, t: Strings): {warnings: string[]; notes: string[]} {
  const warnings: string[] = [];
  const titles = (kinds: ThemeStoreKind[]) => t.appCheck.list(kinds.map(k => t.pageKinds[k]));
  if (!check.pages.length && check.missing.length === APP_PAGE_KINDS.length) warnings.push(t.appCheck.notMobile);
  else {
    const absent = APP_PAGE_KINDS.filter(k => check.missing.includes(k) || check.pages.some(p => p.kind === k && (p.withApp === null || p.withoutApp === null)));
    if (absent.length) warnings.push(t.appCheck.missing(titles(absent)));
  }
  if (!check.found && check.pages.length) warnings.push(t.appCheck.notFound(check.app, check.others?.length ? t.appCheck.list(check.others.slice(0, 8)) : undefined));
  const notes: string[] = [];
  if (check.found) {
    const elsewhere = check.pages.filter(p => !p.pieces.length).map(p => p.kind);
    if (elsewhere.length) notes.push(t.appCheck.notOnPage(titles(elsewhere)));
    notes.push(t.appCheck.blocked(t.appCheck.list([...new Set(check.pages.flatMap(p => p.pieces))])));
  }
  if (check.pages.length) notes.push(t.appCheck.runs(Math.min(...check.pages.map(p => p.runs))));
  notes.push(t.appCheck.lab);
  return {warnings, notes};
}
