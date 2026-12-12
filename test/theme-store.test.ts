import {describe, expect, it} from 'vitest';
import {strings} from '../src/i18n.js';
import {renderHtml} from '../src/report/html.js';
import {renderTerminal, renderThemeStore} from '../src/report/terminal.js';
import {checkThemeStore, median, pageScore, previewThemeId, themeStoreExitCode, themeStoreNotes} from '../src/theme-store.js';
import type {FormFactor, Report} from '../src/types.js';
import {report} from './fixtures/report.js';

const STORE = 'https://www.example-store.com';
const PATHS = {home: '/', collection: '/collections/coffee', product: '/products/mug'} as const;

/** A report of `path` on `formFactor` with `score`, or with the scores of several runs. */
function page(path: string, formFactor: FormFactor, score: number | null | (number | null)[], lang: 'en' | 'es' = 'en'): Report {
  const r = report(lang);
  r.url = r.finalUrl = `${STORE}${path}`;
  r.formFactor = formFactor;
  r.facts.theme = {name: 'Horizon', id: 123};
  if (Array.isArray(score)) {
    r.scores = score;
    r.metrics.performanceScore = score[0] ?? null;
  } else r.metrics.performanceScore = score;
  return r;
}

/** Home, collection and product on both devices, with the scores given in that order. */
function run(mobile: [number, number, number], desktop: [number, number, number], lang: 'en' | 'es' = 'en'): Report[] {
  return (['home', 'collection', 'product'] as const).flatMap((kind, i) => [page(PATHS[kind], 'mobile', mobile[i]!, lang), page(PATHS[kind], 'desktop', desktop[i]!, lang)]);
}

describe('scores', () => {
  it.each([
    [[3, 1, 2], 2],
    [[1, 2], 1.5],
    [[null, 50], 50],
    [[], null],
    [[null], null],
  ] as [(number | null)[], number | null][])('median of %j is %j', (values, expected) => {
    expect(median(values)).toBe(expected);
  });

  it('takes the median of the runs, or the score of the only run', () => {
    expect(pageScore({scores: [40, 70, 65], metrics: {performanceScore: 40} as Report['metrics']})).toBe(65);
    expect(pageScore({metrics: {performanceScore: 52} as Report['metrics']})).toBe(52);
  });

  it('reads preview_theme_id from the address', () => {
    expect(previewThemeId(`${STORE}/?preview_theme_id=987&pb=0`)).toBe('987');
    expect(previewThemeId(`${STORE}/`)).toBeUndefined();
    expect(previewThemeId('not an address')).toBeUndefined();
  });
});

describe('the Theme Store check', () => {
  it('averages home, collection and product on each device against 60', () => {
    const check = checkThemeStore(run([71, 58, 63], [60, 52, 60]));
    expect(check.minScore).toBe(60);
    expect(check.devices.map(d => [d.formFactor, d.average, d.passed])).toEqual([
      ['mobile', 64, true],
      ['desktop', 57.3, false],
    ]);
    expect(check.devices[0]!.pages.map(p => [p.kind, p.score, p.runs])).toEqual([
      ['home', 71, 1],
      ['collection', 58, 1],
      ['product', 63, 1],
    ]);
    expect(check.passed).toBe(false);
    expect(themeStoreExitCode(check)).toBe(3);
  });

  it('passes when both devices reach 60', () => {
    const check = checkThemeStore(run([60, 60, 61], [90, 88, 95]));
    expect(check.passed).toBe(true);
    expect(themeStoreExitCode(check)).toBe(0);
  });

  it('uses the median of the runs of each page', () => {
    const reports = run([71, 58, 63], [60, 60, 60]);
    reports[0]!.scores = [40, 70, 65];
    const mobile = checkThemeStore(reports).devices[0]!;
    expect(mobile.pages[0]).toMatchObject({kind: 'home', score: 65, runs: 3});
    expect(mobile.average).toBe(62);
  });

  it('takes the first page of each kind', () => {
    const reports = [...run([70, 70, 70], [70, 70, 70]), page('/products/other', 'mobile', 10)];
    expect(checkThemeStore(reports).devices[0]!.average).toBe(70);
  });

  it('has no average when a page or its score is missing, and ends with 1', () => {
    const reports = run([70, 70, 70], [70, 70, 70]).filter(r => !(r.formFactor === 'desktop' && r.url.endsWith('/products/mug')));
    reports.find(r => r.formFactor === 'mobile' && r.url.endsWith('/collections/coffee'))!.metrics.performanceScore = null;
    const check = checkThemeStore(reports);
    expect(check.devices.map(d => [d.average, d.passed, d.missing])).toEqual([
      [null, null, []],
      [null, null, ['product']],
    ]);
    expect(check.passed).toBeNull();
    expect(themeStoreExitCode(check)).toBe(1);
    expect(themeStoreNotes(check, strings('en')).warnings).toEqual([
      'Mobile: no average, because there is no score for Collection.',
      'Desktop: no average, because there is no score for Product.',
    ]);
  });

  it('says when a device was not measured, without failing', () => {
    const check = checkThemeStore(run([70, 70, 70], [0, 0, 0]).filter(r => r.formFactor === 'mobile'));
    expect(check.passed).toBeNull();
    expect(themeStoreExitCode(check)).toBe(0);
    expect(themeStoreNotes(check, strings('en')).warnings).toEqual([
      'Not measured on desktop. The Theme Store asks for mobile and desktop: leave out --mobile and --desktop.',
    ]);
  });

  it('checks that Shopify showed the theme asked for with preview_theme_id', () => {
    const reports = run([70, 70, 70], [70, 70, 70]);
    expect(checkThemeStore(reports, `${STORE}/?preview_theme_id=123`).previewThemeId).toBe('123');
    expect(themeStoreNotes(checkThemeStore(reports, `${STORE}/?preview_theme_id=123`), strings('en'))).toEqual({
      warnings: [],
      notes: [
        'Each score comes from one Lighthouse run. Shopify recommends the median of at least 3 runs: add --runs 3.',
        'Theme measured: Horizon (id 123).',
        'A lab estimate with Lighthouse, not Shopify’s review. The score counts everything on the page, apps too: to check a theme, measure a store without apps, such as its demo store.',
      ],
    });
    for (const r of reports.filter(r => r.url.endsWith('/products/mug'))) r.facts.theme = {name: 'Dawn', id: 5};
    const notes = themeStoreNotes(checkThemeStore(reports, `${STORE}/?preview_theme_id=123`), strings('en'));
    expect(notes.warnings).toEqual(['Product: Shopify showed Dawn (id 5), not the theme in preview_theme_id (123).']);
    expect(notes.notes.some(n => n.startsWith('Theme measured'))).toBe(false);
  });

  it('notes how many runs each score comes from', () => {
    const t = strings('en');
    expect(t.themeStore.runs(2)).toBe('Each score is the median of 2 Lighthouse runs. Shopify recommends at least 3: use --runs 3.');
    expect(t.themeStore.runs(3)).toBe('Each score is the median of 3 Lighthouse runs, as Shopify recommends.');
  });
});

describe('the Theme Store section', () => {
  const withCheck = (reports: Report[]) => {
    const check = checkThemeStore(reports);
    for (const r of reports) r.themeStore = check;
    return reports;
  };

  it('ends the terminal summary with each device, its pages and the notes', () => {
    const out = renderTerminal(withCheck(run([71, 58, 63], [60, 52, 60])), {color: false, width: 100, logo: false});
    expect(out).toMatch(/━━ Theme Store ━+ average score of 60 or more ━━/);
    expect(out).toContain('✓ Mobile: average 64 (Home 71, Collection 58, Product 63).');
    expect(out).toContain('✗ Desktop: average 57.3 (Home 60, Collection 52, Product 60).');
    expect(out).toContain('Theme measured: Horizon (id 123).');
    expect(out).toContain('not Shopify’s review');
    expect(out.indexOf('Theme Store')).toBeGreaterThan(out.indexOf('Numbers for each page'));
  });

  it('is in Spanish with lang es, and alone for --json', () => {
    const out = renderThemeStore(withCheck(run([71, 58, 63], [60, 52, 60], 'es')), {color: false, width: 100});
    expect(out.split('\n')[0]).toMatch(/^ *━━ Theme Store ━+ puntuación media de 60 o más ━━$/);
    expect(out).toContain('✗ Escritorio: media de 57,3 (Inicio 60, Colección 52, Producto 60).');
    expect(out).toContain('Cada puntuación sale de una medición de Lighthouse.');
  });

  it('is not there without --theme-store', () => {
    expect(renderTerminal(run([71, 58, 63], [60, 52, 60]), {color: false, logo: false})).not.toContain('Theme Store');
    expect(renderHtml(run([71, 58, 63], [60, 52, 60]))).not.toContain('theme-store-title');
  });

  it('has a table in the tab of every page of the HTML report', () => {
    const html = renderHtml(withCheck(run([71, 58, 63], [60, 52, 60])));
    expect(html).toContain('<h3 class="bt" id="theme-store-title">Theme Store speed</h3>');
    expect(html).toMatch(/<th scope="row">Mobile<\/th><td class="num" data-label="Home">71<\/td><td class="num" data-label="Collection">58<\/td><td class="num" data-label="Product">63<\/td><td class="num" data-label="Average"><b>64<\/b><\/td>/);
    expect(html).toMatch(/tone-bad">.*?<span>Under 60<\/span>/);
    expect(html.indexOf('theme-store-title')).toBeLessThan(html.indexOf('all-mobile-numbers'));
  });

  it('comes after the page when only one page was measured', () => {
    const reports = withCheck([page('/', 'mobile', 70), page('/', 'desktop', 50)]);
    const html = renderHtml(reports);
    expect(html).toContain('<h2 class="bt" id="theme-store-title">Theme Store speed</h2>');
    expect(html).toContain('Mobile: no average, because there is no score for Collection and Product.');
    expect(html.indexOf('theme-store-title')).toBeLessThan(html.indexOf('glossary-title'));
  });
});
