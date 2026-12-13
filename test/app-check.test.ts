import {describe, expect, it} from 'vitest';
import {appCheckNotes, appExitCode, checkApp, findApp} from '../src/app-check.js';
import {strings} from '../src/i18n.js';
import {renderHtml} from '../src/report/html.js';
import {renderAppCheck, renderTerminal} from '../src/report/terminal.js';
import type {FormFactor, Report} from '../src/types.js';
import {report} from './fixtures/report.js';

const STORE = 'https://www.example-store.com';
const PATHS = {home: '/', product: '/products/mug', collection: '/collections/coffee'} as const;
type Kind = keyof typeof PATHS;

/**
 * A report of `kind` with the score measured (with the app), and what blocking the app added:
 * `points` for an app on the page, null for one whose blocked runs gave no score, undefined when
 * the app is not on the page.
 */
function page(kind: Kind, score: number | null | number[], points?: number | null, o: {formFactor?: FormFactor; lang?: 'en' | 'es'} = {}): Report {
  const r = report(o.lang ?? 'en');
  r.url = r.finalUrl = `${STORE}${PATHS[kind]}`;
  r.formFactor = o.formFactor ?? 'mobile';
  if (Array.isArray(score)) {
    r.scores = score;
    r.metrics.performanceScore = score[0] ?? null;
  } else r.metrics.performanceScore = score;
  r.app = {
    query: 'klaviyo',
    pieces: points === undefined ? [] : [{id: 'app:klaviyo-email-marketing-sms', name: 'Klaviyo Email Marketing SMS'}],
    ...(points === undefined ? {} : {impact: {runs: 1, mainThreadMs: 500, tbtMs: 100, lcpMs: 50, transferBytes: 90_000, scorePoints: points, withinNoise: false, patterns: ['*://static.klaviyo.com/*']}}),
  };
  return r;
}

/** Home, product and collection on mobile: scores with the app and points without it, in that order. */
function run(scores: [number, number, number], points: [number | null | undefined, number | null | undefined, number | null | undefined], lang: 'en' | 'es' = 'en'): Report[] {
  return (['home', 'product', 'collection'] as const).map((kind, i) => page(kind, scores[i]!, points[i], {lang}));
}

describe('finding the app', () => {
  const pieces = report('en').pieces;
  const names = (query: string) => findApp(pieces, query).map(p => p.name);

  it('matches the name or id without case, spaces or punctuation', () => {
    expect(names('klaviyo')).toEqual(['Klaviyo Email Marketing SMS']);
    expect(names('Judge.me')).toEqual(['Judge Me Reviews']);
    expect(names('REBUY personalization engine')).toEqual(['Rebuy Personalization Engine']);
    expect(names('google tag manager')).toEqual(['Google Tag Manager']);
  });

  it('takes every app and tag that matches, to block them together', () => {
    expect(names('sms')).toEqual(['Klaviyo Email Marketing SMS', 'Postscript SMS Marketing']);
  });

  it('needs a whole name under three letters, and something Gambit can block', () => {
    expect(names('gt')).toEqual([]);
    expect(names('')).toEqual([]);
    expect(names('theme')).toEqual([]);
    // Facebook loads no file of its own here, so there is nothing to block.
    expect(names('facebook')).toEqual([]);
  });
});

/** The reports, each carrying the check of all of them. */
function withSection(reports: Report[]): Report[] {
  const check = checkApp(reports);
  for (const r of reports) r.builtForShopify = check;
  return reports;
}

describe('the Built for Shopify check', () => {
  it('weights the mobile scores with and without the app as Shopify does', () => {
    const check = checkApp(run([80, 70, 60], [6, 4, 10]));
    expect(check).toMatchObject({app: 'klaviyo', maxDrop: 10, found: true, missing: [], withApp: 67.4, withoutApp: 74.3, change: -6.9, passed: true});
    expect(check.pages.map(p => [p.kind, p.weight, p.withApp, p.withoutApp])).toEqual([
      ['home', 0.17, 80, 86],
      ['product', 0.4, 70, 74],
      ['collection', 0.43, 60, 70],
    ]);
    expect(appExitCode(check)).toBe(0);
  });

  it('fails over 10 points, and passes at exactly 10', () => {
    const over = checkApp(run([80, 70, 60], [12, 10, 14]));
    expect([over.change, over.passed, appExitCode(over)]).toEqual([-12.1, false, 3]);
    const limit = checkApp(run([80, 70, 60], [10, 10, 10]));
    expect([limit.change, limit.passed, appExitCode(limit)]).toEqual([-10, true, 0]);
  });

  it('counts no change on a page where the app is not', () => {
    const check = checkApp(run([80, 70, 60], [6, 4, undefined]));
    expect(check.pages[2]).toMatchObject({kind: 'collection', pieces: [], withApp: 60, withoutApp: 60});
    expect(check.change).toBe(-2.6);
    expect(appCheckNotes(check, strings('en')).notes.slice(0, 2)).toEqual([
      'Not found on Collection: it counts as no change there.',
      'Blocked to measure without it: Klaviyo Email Marketing SMS.',
    ]);
  });

  it('uses the median of the runs, and only mobile pages', () => {
    const reports = [...run([80, 70, 60], [0, 0, 0]), page('home', 10, 50, {formFactor: 'desktop'})];
    reports[0]!.scores = [40, 90, 70];
    const check = checkApp(reports);
    expect(check.pages[0]).toMatchObject({withApp: 70, runs: 3});
    expect(check.pages).toHaveLength(3);
  });

  it('cannot be made when the app is on no page, and names the apps that are', () => {
    const check = checkApp(run([80, 70, 60], [undefined, undefined, undefined]));
    expect([check.found, check.change, check.passed, appExitCode(check)]).toEqual([false, null, null, 1]);
    expect(check.others?.slice(0, 2)).toEqual(['Google Tag Manager', 'Rebuy Personalization Engine']);
    // Only names --app can block: Facebook loads no file of its own here.
    expect(check.others).not.toContain('Facebook');
    expect(appCheckNotes(check, strings('en')).warnings[0]).toMatch(/^Gambit found no app or tag called “klaviyo” on these pages\. It found Google Tag Manager, Rebuy Personalization Engine, .+: use one of those names\.$/);
  });

  it('cannot be made without a page, a score or the mobile pages', () => {
    const t = strings('en');
    const noCollection = checkApp(run([80, 70, 60], [6, 4, 10]).slice(0, 2));
    expect([noCollection.missing, noCollection.withApp, noCollection.passed, appExitCode(noCollection)]).toEqual([['collection'], null, null, 1]);
    expect(appCheckNotes(noCollection, t).warnings).toEqual(['No weighted score, because there is no score for Collection.']);
    const noBlockedScore = checkApp(run([80, 70, 60], [6, null, 10]));
    expect([noBlockedScore.withApp, noBlockedScore.change, appExitCode(noBlockedScore)]).toEqual([67.4, null, 1]);
    expect(appCheckNotes(noBlockedScore, t).warnings).toEqual(['No weighted score, because there is no score for Product.']);
    const desktop = checkApp([page('home', 80, 5, {formFactor: 'desktop'})], 'klaviyo');
    expect(appCheckNotes(desktop, t).warnings).toEqual(['Not measured on mobile. Built for Shopify uses the mobile score: leave out --desktop.']);
  });

  it('names the app once, with its pixel among what was blocked', () => {
    const reports = run([80, 70, 60], [6, 4, 10]);
    for (const r of reports) r.app!.pieces.push({id: 'pixel:9', name: 'Pixel · Klaviyo Email Marketing SMS'});
    const check = checkApp(reports);
    expect(renderAppCheck(withSection(reports), {color: false, width: 140})).toContain('✓ Klaviyo Email Marketing SMS lowers the mobile score by 6.9 points');
    expect(appCheckNotes(check, strings('en')).notes[0]).toBe('Blocked to measure without it: Klaviyo Email Marketing SMS and Pixel · Klaviyo Email Marketing SMS.');
  });

  it('notes the runs behind each score and that it is an estimate', () => {
    const t = strings('en');
    const {notes} = appCheckNotes(checkApp(run([80, 70, 60], [6, 4, 10])), t);
    expect(notes.slice(1)).toEqual([
      'Each score comes from one Lighthouse run, with the app and without it. Scores vary between runs, and Shopify suggests averaging a few: add --runs 3.',
      expect.stringMatching(/^A lab estimate with Lighthouse, not Shopify’s review\. Gambit blocks the app’s files instead of uninstalling it/),
    ]);
    expect(t.appCheck.runs(3)).toBe('Each score is the median of 3 Lighthouse runs, with the app and without it.');
  });
});

describe('the Built for Shopify section', () => {
  const withCheck = (reports: Report[]) => {
    const check = checkApp(reports);
    for (const r of reports) r.builtForShopify = check;
    return reports;
  };

  it('ends the terminal summary with the weighted score, each page and the notes', () => {
    const out = renderTerminal(withCheck(run([80, 70, 60], [6, 4, 10])), {color: false, width: 120, logo: false});
    expect(out).toMatch(/━━ Built for Shopify ━+ lowers the score by 10 points or less ━━/);
    expect(out).toContain('✓ Klaviyo Email Marketing SMS lowers the mobile score by 6.9 points: 74.3 without it, 67.4 with it.');
    expect(out).toContain('Without it → with it: Home 86 → 80, Product 74 → 70, Collection 70 → 60.');
    expect(out).toContain('not Shopify’s review');
  });

  it('marks an app over the limit, and one that does not lower the score', () => {
    expect(renderAppCheck(withCheck(run([80, 70, 60], [12, 10, 14])), {color: false, width: 100})).toContain('✗ Klaviyo Email Marketing SMS lowers the mobile score by 12.1 points');
    expect(renderAppCheck(withCheck(run([80, 70, 60], [0, -1, 0])), {color: false, width: 100})).toContain('✓ Klaviyo Email Marketing SMS does not lower the mobile score: 67 without it, 67.4 with it.');
  });

  it('is in Spanish with lang es, and alone for --json', () => {
    const out = renderAppCheck(withCheck(run([80, 70, 60], [6, 4, 10], 'es')), {color: false, width: 120});
    expect(out.split('\n')[0]).toMatch(/^ *━━ Built for Shopify ━+ baja la puntuación 10 puntos o menos ━━$/);
    expect(out).toContain('✓ Klaviyo Email Marketing SMS baja la puntuación en móvil 6,9 puntos: 74,3 sin ella, 67,4 con ella.');
    expect(out).toContain('Sin ella → con ella: Inicio 86 → 80, Producto 74 → 70, Colección 70 → 60.');
  });

  it('is not there without --app', () => {
    const reports = run([80, 70, 60], [6, 4, 10]);
    expect(renderTerminal(reports, {color: false, logo: false})).not.toContain('Built for Shopify');
    expect(renderHtml(reports)).not.toContain('app-check-title');
  });

  it('has a table in the tab of every page of the HTML report', () => {
    const html = renderHtml(withCheck(run([80, 70, 60], [6, 4, 10])));
    expect(html).toContain('<h3 class="bt" id="app-check-title">Built for Shopify speed</h3>');
    expect(html).toContain(
      '<tr><th scope="row">Product</th><td class="num" data-label="Weight">40%</td><td class="num" data-label="Without the app">74</td><td class="num" data-label="With the app">70</td><td class="num" data-label="Change">−4</td></tr>',
    );
    expect(html).toContain('<td class="num" data-label="Without the app"><b>74.3</b></td><td class="num" data-label="With the app"><b>67.4</b></td><td class="num" data-label="Change"><b>−6.9</b></td>');
    expect(html).toMatch(/tone-good appresult">.*?<span>Klaviyo Email Marketing SMS lowers the mobile score by 6.9 points/);
    expect(html.indexOf('app-check-title')).toBeLessThan(html.indexOf('all-mobile-numbers'));
  });

  it('comes after the page when only one page was measured', () => {
    const html = renderHtml(withCheck([page('home', 80, 5)]));
    expect(html).toContain('<h2 class="bt" id="app-check-title">Built for Shopify speed</h2>');
    expect(html).toContain('No weighted score, because there is no score for Product and Collection.');
    expect(html.indexOf('app-check-title')).toBeLessThan(html.indexOf('glossary-title'));
  });
});
