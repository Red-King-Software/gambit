import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {ProgressEvent} from '../src/gambit.js';
import {strings} from '../src/i18n.js';
import {runLighthouse, type RunData} from '../src/lighthouse.js';
import {findPage, findPageLinks, groupByPage, isGiftCard, keptParams, measurePlan, otherStore, pageKind, pagePath, pageTitles, planPages, withParams} from '../src/pages.js';
import type {FormFactor} from '../src/types.js';
import {report} from './fixtures/report.js';
import {HTML, MAIN_THREAD, RECORDS} from './fixtures/store.js';

vi.mock('../src/lighthouse.js', () => ({runLighthouse: vi.fn()}));
const {runPages} = await import('../src/gambit.js');

const STORE = 'https://www.example-store.com';

describe('kinds of page', () => {
  it('reads the kind from the path, with or without a market prefix', () => {
    for (const path of ['/', '', '/en-us', '/fr/']) expect(pageKind(`${STORE}${path}`), path).toBe('home');
    for (const path of ['/collections/coffee', '/collections/all/', '/es-mx/collections/cafe']) expect(pageKind(`${STORE}${path}`), path).toBe('collection');
    for (const path of ['/products/mug', '/collections/coffee/products/mug', '/en-us/products/mug/']) expect(pageKind(`${STORE}${path}`), path).toBe('product');
    for (const path of ['/pages/about', '/collections', '/collections/vendors', '/collections/coffee/blend', '/blogs/news/x']) expect(pageKind(`${STORE}${path}`), path).toBe('other');
    expect(pageKind('not a url')).toBe('other');
  });

  it('names the pages in the report language, numbering repeats and showing other paths', () => {
    const en = strings('en');
    const plan = [
      {kind: 'home' as const, url: `${STORE}/`},
      {kind: 'product' as const, url: `${STORE}/products/a`},
      {kind: 'product' as const, url: `${STORE}/products/b`},
      {kind: 'other' as const, url: `${STORE}/pages/caf%C3%A9`},
    ];
    expect(pageTitles(plan, en)).toEqual(['Home', 'Product 1', 'Product 2', '/pages/café']);
    expect(pageTitles([{kind: 'home'}, {kind: 'collection'}, {kind: 'product'}], strings('es'))).toEqual(['Inicio', 'Colección', 'Producto']);
    expect(pagePath(`${STORE}/collections/caf%C3%A9`)).toBe('/collections/café');
  });
});

describe('finding pages in the HTML', () => {
  const html = `<header><a href="/collections/all">Shop</a><a href='/products/gift-card'>Gift card</a>
<a href="https://other-store.com/collections/sale">Elsewhere</a><a href="/collections/vendors?q=Acme">Acme</a></header>
<main id="MainContent">
<a href="/collections/coffee?page=2">Coffee</a><a href="//www.example-store.com/collections/coffee/products/beans?variant=1">Beans</a>
<a href="https://example-store.com/products/mug#reviews">Mug</a><img src="/cdn/shop/products/mug.jpg"><a href="/products/mug.js">JSON</a>
<a href="/products/beans">Beans again</a><a href="#top">Top</a><a href="mailto:hi@example-store.com">Mail</a>
</main>`;

  it('lists collections and products on the same store, page content first, without duplicates', () => {
    const links = findPageLinks(html, `${STORE}/`);
    expect(links.collections).toEqual([`${STORE}/collections/coffee`, `${STORE}/collections/all`]);
    // The plain product address; the gift card goes last.
    expect(links.products).toEqual([`${STORE}/products/beans`, 'https://example-store.com/products/mug', `${STORE}/products/gift-card`]);
  });

  it('keeps the market prefix of a link', () => {
    const links = findPageLinks('<a href="/fr/collections/cafe">Café</a><a href="/fr/products/tasse">Tasse</a>', `${STORE}/fr`);
    expect(links).toEqual({collections: [`${STORE}/fr/collections/cafe`], products: [`${STORE}/fr/products/tasse`]});
  });

  it('also reads store paths in scripts and JSON, after the links', () => {
    const page = `<main><a href="/products/gift-card">Gift card</a></main>
<script type="application/json">{"products":[{"url":"\\/products\\/sheets?variant=1"},{"url":"https:\\/\\/www.example-store.com\\/fr\\/products\\/robe"}]}</script>
<script>const grid = ['/collections/beds', "//example-store.com/products/towel#reviews", '/products/sheets'];</script>
<script>img = "/cdn/shop/products/photo.jpg"; other = "https://other-store.com/products/x"; path = "/files/products/notes"; bad = "/products/cart_item";</script>`;
    expect(findPageLinks(page, `${STORE}/`)).toEqual({
      collections: [`${STORE}/collections/beds`],
      products: [`${STORE}/products/sheets`, `${STORE}/fr/products/robe`, 'https://example-store.com/products/towel', `${STORE}/products/gift-card`],
    });
  });

  it('knows gift cards and gift codes by their handle', () => {
    for (const handle of ['gift-card', 'rise-ai-giftcard', 'e-gift-code', 'egift', 'digital-gift-cards', 'gift-certificate-50', 'gift-voucher'])
      expect(isGiftCard(`${STORE}/products/${handle}`), handle).toBe(true);
    for (const handle of ['the-gift-box', 'free-gift', 'gift-set', 'card-holder', 'giftbag'])
      expect(isGiftCard(`${STORE}/products/${handle}`), handle).toBe(false);
    expect(isGiftCard(`${STORE}/collections/gift-cards`)).toBe(false);
  });

  it('stays fast on pages built to be slow', () => {
    const started = performance.now();
    findPageLinks('<a href="'.repeat(50_000), `${STORE}/`);
    findPageLinks(`<a href='${'x'.repeat(1_000_000)}`, `${STORE}/`);
    findPageLinks(`${'href '.repeat(100_000)}=`, `${STORE}/`);
    findPageLinks('"/products/a'.repeat(100_000), `${STORE}/`);
    findPageLinks(`//${'a.'.repeat(500_000)}/products/a"`, `${STORE}/`);
    findPageLinks(`${'\\/'.repeat(500_000)}products/a`, `${STORE}/`);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('takes a product from the latest page first, then /collections/all when no collection is linked', () => {
    const home = {html: '<a href="/products/mug">Mug</a>', finalUrl: `${STORE}/`};
    const collection = {html: '<a href="/products/beans">Beans</a>', finalUrl: `${STORE}/collections/coffee`};
    expect(findPage('product', [home, collection], new Set())).toBe(`${STORE}/products/beans`);
    expect(findPage('product', [home, collection], new Set([`${STORE}/products/beans`]))).toBe(`${STORE}/products/mug`);
    expect(findPage('collection', [home], new Set())).toBe(`${STORE}/collections/all`);
    expect(findPage('product', [{html: '', finalUrl: `${STORE}/`}], new Set())).toBeUndefined();
    expect(findPage('collection', [], new Set())).toBeUndefined();
  });

  it('takes a gift card only when no page has another product', () => {
    const home = {html: '<a href="/products/mug">Mug</a>', finalUrl: `${STORE}/`};
    const collection = {html: '<a href="/products/e-gift-code">Gift</a>', finalUrl: `${STORE}/collections/gifts`};
    expect(findPage('product', [home, collection], new Set())).toBe(`${STORE}/products/mug`);
    expect(findPage('product', [home, collection], new Set([`${STORE}/products/mug`]))).toBe(`${STORE}/products/e-gift-code`);
  });

  it('does not guess /collections/all on a store that is not Shopify', () => {
    expect(findPage('collection', [{html: '', finalUrl: `${STORE}/`, shopify: false}], new Set())).toBeUndefined();
  });
});

describe('planning the pages', () => {
  it('adds a collection and a product to the address given, unless it is one', () => {
    expect(planPages(['example-store.com'], true)).toEqual([{kind: 'home', url: 'https://example-store.com/'}, {kind: 'collection'}, {kind: 'product'}]);
    expect(planPages(['example-store.com/products/mug'], true)).toEqual([{kind: 'product', url: 'https://example-store.com/products/mug'}, {kind: 'collection'}]);
    expect(planPages(['example-store.com', 'https://example-store.com/', 'example-store.com/products/mug'], false)).toEqual([
      {kind: 'home', url: 'https://example-store.com/'},
      {kind: 'product', url: 'https://example-store.com/products/mug'},
    ]);
  });

  it('keeps every page on one store, www or not', () => {
    expect(otherStore(['example-store.com', 'https://www.example-store.com/products/mug'])).toBeUndefined();
    expect(otherStore(['example-store.com', 'another.com/products/mug'])).toBe('another.com/products/mug');
  });

  it('groups reports by page in the order measured, mobile first', () => {
    const page = (path: string, formFactor: FormFactor) => ({...report('en'), url: `${STORE}${path}`, formFactor});
    const groups = groupByPage([page('/', 'desktop'), page('/', 'mobile'), page('/products/mug', 'mobile')]);
    expect(groups.map(g => g.map(r => `${pagePath(r.url)} ${r.formFactor}`))).toEqual([['/ mobile', '/ desktop'], ['/products/mug mobile']]);
  });
});

describe('what a run measures', () => {
  const what = (urls: string[], o: Parameters<typeof measurePlan>[1]) => {
    const {discover, plan, formFactors} = measurePlan(urls, o);
    return {discover, pages: plan.map(p => p.kind), formFactors};
  };

  it('measures one page on both devices, several on mobile only', () => {
    expect(what([`${STORE}/`], {})).toEqual({discover: false, pages: ['home'], formFactors: ['mobile', 'desktop']});
    expect(what([`${STORE}/`], {pages: true})).toEqual({discover: true, pages: ['home', 'collection', 'product'], formFactors: ['mobile']});
    expect(what([`${STORE}/`], {pages: true, desktop: true})).toEqual({discover: true, pages: ['home', 'collection', 'product'], formFactors: ['desktop']});
    expect(what([`${STORE}/`], {pages: true, mobile: true, desktop: true}).formFactors).toEqual(['mobile', 'desktop']);
  });

  it('finds the pages and measures both devices for the Theme Store', () => {
    expect(what([`${STORE}/`], {themeStore: true})).toEqual({discover: true, pages: ['home', 'collection', 'product'], formFactors: ['mobile', 'desktop']});
    expect(what([`${STORE}/`], {themeStore: true, mobile: true}).formFactors).toEqual(['mobile']);
    expect(what([`${STORE}/`], {app: true})).toEqual({discover: true, pages: ['home', 'collection', 'product'], formFactors: ['mobile']});
    expect(what([`${STORE}/`, `${STORE}/products/mug`, `${STORE}/collections/all`], {themeStore: true})).toEqual({
      discover: false,
      pages: ['home', 'product', 'collection'],
      formFactors: ['mobile', 'desktop'],
    });
  });
});

describe('parameters kept on the pages found', () => {
  it('keeps preview_theme_id and pb, in the order written, and nothing else', () => {
    expect(keptParams(`${STORE}/?utm_source=x&pb=0&preview_theme_id=987`)).toEqual([
      ['pb', '0'],
      ['preview_theme_id', '987'],
    ]);
    expect(keptParams(`${STORE}/`)).toEqual([]);
    expect(keptParams('not an address')).toEqual([]);
  });

  it('adds them to an address that does not have them yet', () => {
    expect(withParams(`${STORE}/products/mug`, [['preview_theme_id', '987']])).toBe(`${STORE}/products/mug?preview_theme_id=987`);
    expect(withParams(`${STORE}/products/mug?preview_theme_id=1`, [['preview_theme_id', '987']])).toBe(`${STORE}/products/mug?preview_theme_id=1`);
    expect(withParams(`${STORE}/products/mug`, [])).toBe(`${STORE}/products/mug`);
  });
});

describe('measuring several pages', () => {
  const run = vi.mocked(runLighthouse);
  let pages: Record<string, string>;
  let failing: Set<string>;
  /** Pages served without the Shopify store HTML: another platform. */
  let elsewhere: Set<string>;

  function runData(url: string, formFactor: FormFactor): RunData {
    return {
      requestedUrl: url,
      finalUrl: url,
      documentUrl: url,
      fetchTime: '2026-12-05T10:00:00.000Z',
      lighthouseVersion: '13.7.0',
      formFactor,
      html: `${elsewhere.has(url) ? '<!doctype html><title>Shop</title>' : HTML}${pages[url] ?? ''}`,
      records: RECORDS,
      mainThreadByUrl: MAIN_THREAD,
      inline: [],
      totalMainThreadMs: [...MAIN_THREAD.values()].reduce((a, b) => a + b, 0),
      metrics: {performanceScore: 41, fcp: 1800, lcp: 4200, tbt: 1500, cls: 0.01, speedIndex: 5000},
      warnings: [],
    };
  }

  beforeEach(() => {
    pages = {};
    failing = new Set();
    elsewhere = new Set();
    run.mockReset();
    run.mockImplementation(async (url, options) => {
      if (failing.has(url)) throw new Error('Lighthouse could not load the page: ERRORED_DOCUMENT_REQUEST 404');
      return runData(url, options?.formFactor ?? 'mobile');
    });
  });

  it('follows the store links: the first collection, then a product on it', async () => {
    pages[`${STORE}/`] = '<a href="/collections/coffee">Coffee</a><a href="/products/mug">Mug</a>';
    pages[`${STORE}/collections/coffee`] = '<main><a href="/products/beans?variant=2">Beans</a></main>';
    const events: string[] = [];
    const reports = await runPages([`${STORE}/`], {discover: true, onPage: e => events.push(`${e.type} ${e.index}`)});
    expect(run.mock.calls.map(c => c[0])).toEqual([`${STORE}/`, `${STORE}/collections/coffee`, `${STORE}/products/beans`]);
    expect(reports.map(r => r.url)).toEqual([`${STORE}/`, `${STORE}/collections/coffee`, `${STORE}/products/beans`]);
    expect(reports.every(r => r.formFactor === 'mobile')).toBe(true);
    expect(events).toEqual(['page 0', 'page 1', 'page 2']);
  });

  it('measures each page on each device, numbering the measurements', async () => {
    pages[`${STORE}/`] = '<a href="/collections/coffee">Coffee</a><a href="/products/mug">Mug</a>';
    const seen = new Set<number>();
    const reports = await runPages([`${STORE}/`], {discover: true, formFactors: ['mobile', 'desktop'], onProgress: (_e: ProgressEvent, m: number) => seen.add(m)});
    expect(reports.map(r => `${pagePath(r.url)} ${r.formFactor}`)).toEqual([
      '/ mobile',
      '/ desktop',
      '/collections/coffee mobile',
      '/collections/coffee desktop',
      '/products/mug mobile',
      '/products/mug desktop',
    ]);
    expect([...seen]).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('falls back to /collections/all and to a product on the home page', async () => {
    pages[`${STORE}/`] = '<a href="/products/mug">Mug</a>';
    const reports = await runPages([`${STORE}/`], {discover: true});
    expect(reports.map(r => pagePath(r.url))).toEqual(['/', '/collections/all', '/products/mug']);
  });

  it('leaves out a page it cannot find or measure, and goes on', async () => {
    failing.add(`${STORE}/collections/all`);
    const events: string[] = [];
    const reports = await runPages([`${STORE}/`], {
      discover: true,
      onPage: e => events.push(e.type === 'failed' ? `failed ${e.index} ${e.error.message}` : `${e.type} ${e.index}`),
    });
    expect(reports.map(r => pagePath(r.url))).toEqual(['/']);
    expect(events).toEqual(['page 0', 'page 1', 'failed 1 Lighthouse could not load the page: ERRORED_DOCUMENT_REQUEST 404', 'missing 2']);
  });

  it('does not try /collections/all on a store that is not Shopify', async () => {
    elsewhere.add(`${STORE}/`);
    pages[`${STORE}/`] = '<a href="/products/mug">Mug</a>';
    const events: string[] = [];
    const reports = await runPages([`${STORE}/`], {discover: true, onPage: e => events.push(`${e.type} ${e.index}`)});
    expect(reports.map(r => pagePath(r.url))).toEqual(['/', '/products/mug']);
    expect(reports[0]!.warnings).toContain('not-shopify');
    expect(events).toEqual(['page 0', 'missing 1', 'page 2']);
  });

  it('keeps the theme preview of the address given on the pages it finds', async () => {
    const home = `${STORE}/?preview_theme_id=987&pb=0&utm_source=x`;
    pages[home] = '<a href="/collections/coffee">Coffee</a>';
    pages[`${STORE}/collections/coffee?preview_theme_id=987&pb=0`] = '<main><a href="/products/beans">Beans</a></main>';
    const reports = await runPages([home], {discover: true});
    expect(reports.map(r => r.url)).toEqual([
      home,
      `${STORE}/collections/coffee?preview_theme_id=987&pb=0`,
      `${STORE}/products/beans?preview_theme_id=987&pb=0`,
    ]);
  });

  it('measures each page as many times as --runs and keeps the score of each run', async () => {
    let n = 0;
    run.mockImplementation(async (url, options) => ({...runData(url, options?.formFactor ?? 'mobile'), metrics: {...runData(url, 'mobile').metrics, performanceScore: [50, 70, 60][n++ % 3]!}}));
    const reports = await runPages([`${STORE}/`], {runs: 3});
    expect(run).toHaveBeenCalledTimes(3);
    expect(reports[0]!.scores).toEqual([50, 70, 60]);
    const once = await runPages([`${STORE}/`]);
    expect(once[0]!.scores).toBeUndefined();
  });

  it('measures again with the --app blocked, alone, even without --impact', async () => {
    run.mockImplementation(async (url, options) => {
      const data = runData(url, options?.formFactor ?? 'mobile');
      return options?.blockedUrlPatterns?.length ? {...data, metrics: {...data.metrics, performanceScore: 50}} : data;
    });
    const [r] = await runPages([`${STORE}/`], {app: 'klaviyo'});
    expect(run.mock.calls.map(c => c[1]?.blockedUrlPatterns)).toEqual([undefined, ['*://static.klaviyo.com/*']]);
    expect(r!.app).toMatchObject({query: 'klaviyo', pieces: [{id: 'app:klaviyo-email-marketing-sms', name: 'Klaviyo Email Marketing SMS'}], impact: {scorePoints: 9}});
    expect(r!.pieces.filter(p => p.impact).map(p => p.name)).toEqual(['Klaviyo Email Marketing SMS']);
    expect(r!.impact?.runs).toBe(1);
  });

  it('blocks every app that matches --app together, and nothing when none does', async () => {
    const [both] = await runPages([`${STORE}/`], {app: 'sms'});
    expect(run.mock.calls.map(c => c[1]?.blockedUrlPatterns)).toEqual([
      undefined,
      ['*://static.klaviyo.com/*', '*/extensions/01a237ba-7eb0-7ece-87ac-bb1a85658666/*', '*://sdk.postscript.test/*'],
    ]);
    expect(both!.app!.pieces.map(p => p.name)).toEqual(['Klaviyo Email Marketing SMS', 'Postscript SMS Marketing']);
    expect(both!.app!.impact?.scorePoints).toBeCloseTo(0);
    expect(both!.pieces.some(p => p.impact)).toBe(false);
    expect(both!.impact).toBeUndefined();
    run.mockClear();
    const [none] = await runPages([`${STORE}/`], {app: 'nothing'});
    expect(run).toHaveBeenCalledTimes(1);
    expect(none!.app).toEqual({query: 'nothing', pieces: []});
  });

  it('adds the --app to the --impact tests when it is not one of them', async () => {
    const events: ProgressEvent[] = [];
    await runPages([`${STORE}/`], {impact: true, impactTop: 1, app: 'judge', onProgress: e => events.push(e)});
    expect(events.find(e => e.type === 'impact-plan')).toEqual({type: 'impact-plan', pieces: 2, runs: 2});
    expect(run.mock.calls.map(c => c[1]?.blockedUrlPatterns)).toEqual([undefined, ['*://www.googletagmanager.com/*'], ['*/extensions/019a0000-1111-7222-8333-444455556666/*']]);
  });

  it('measures the addresses given, and throws as before with only one', async () => {
    const reports = await runPages([`${STORE}/products/mug`, `${STORE}/pages/about`]);
    expect(reports.map(r => pagePath(r.url))).toEqual(['/products/mug', '/pages/about']);
    failing.add(`${STORE}/`);
    const events: string[] = [];
    await expect(runPages([`${STORE}/`], {formFactors: ['mobile', 'desktop'], onPage: e => events.push(e.type)})).rejects.toThrow('ERRORED_DOCUMENT_REQUEST');
    expect(events).toEqual(['page']);
    failing.add(`${STORE}/products/mug`);
    await expect(runPages([`${STORE}/`, `${STORE}/products/mug`])).rejects.toThrow('ERRORED_DOCUMENT_REQUEST');
  });
});
