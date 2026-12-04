/**
 * Live tests: run Gambit against real, public Shopify stores and check that the attribution holds
 * up on real pages. Run with `npm run test:live`. Stores can be overridden with
 * GAMBIT_LIVE_STORES=one.com,two.com
 *
 * The default stores are well-known public storefronts used only as test targets. They are not
 * Red King clients and have nothing to do with this project. The assertions check rules that must
 * hold on any Liquid store, never figures that change from one load to the next.
 */
import {describe, expect, it} from 'vitest';
import {runGambit} from '../../src/gambit.js';
import {splitTime} from '../../src/grade.js';
import type {Report} from '../../src/types.js';

const DEFAULT_STORES = ['deathwishcoffee.com', 'colourpop.com', 'brooklinen.com'];
const stores = (process.env.GAMBIT_LIVE_STORES || DEFAULT_STORES.join(','))
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const urlsOf = (report: Report) => report.pieces.flatMap(p => p.urls.map(u => ({...u, piece: p})));

describe.each(stores)('%s', store => {
  let report: Report;

  it('loads and is recognised as a Shopify store with a Liquid theme', async () => {
    report = await runGambit(store, {lang: 'en'});
    expect(report.facts.isShopify).toBe(true);
    expect(report.facts.headless).toBe(false);
    expect(report.facts.theme?.id).toBeTruthy();
    expect(report.totals.requests).toBeGreaterThan(20);
  });

  it('finds the installed apps in the page', () => {
    expect(report.facts.appBlocks.length).toBeGreaterThan(0);
    for (const block of report.facts.appBlocks) {
      expect(report.pieces.some(p => p.id === `app:${block.handle}`)).toBe(true);
    }
  });

  it('splits processor time into whole percents that add up to 100', () => {
    const split = splitTime(report.pieces);
    expect(split.appsPercent + split.others.reduce((a, o) => a + o.percent, 0)).toBe(100);
    expect(report.totals.appsPercent).toBe(split.appsPercent);
  });

  it('gives theme files to the theme and app extension files to apps', () => {
    for (const u of urlsOf(report)) {
      if (/\/cdn\/shop\/t\/\d+\//.test(u.url)) expect(u.piece.kind, u.url).toBe('theme');
      if (/cdn\.shopify\.com\/extensions\/[0-9a-f-]{20,}\//.test(u.url)) expect(u.piece.kind, u.url).toBe('app');
      if (/\/web-pixels@[^/]+\/web-pixel-\d+@/.test(u.url)) expect(u.piece.kind, u.url).toBe('app');
    }
  });

  it('never turns Shopify itself into a third-party tag', () => {
    for (const u of urlsOf(report)) {
      if (/^https:\/\/(cdn\.shopify\.com\/shopifycloud|[^/]+\.shopifysvc\.com)\//.test(u.url)) {
        expect(u.piece.kind, u.url).toBe('shopify');
      }
    }
    expect(report.pieces.filter(p => p.kind === 'tag' && /shopify/i.test(p.name))).toEqual([]);
  });

  it('attributes most of the main-thread time to a known owner', () => {
    const browser = report.pieces.find(p => p.kind === 'browser')?.mainThreadMs ?? 0;
    expect(browser / report.totals.mainThreadMs).toBeLessThan(0.35);
  });

  it('builds blocking patterns that never block the store or Shopify', () => {
    const host = new URL(report.finalUrl).hostname;
    for (const p of report.pieces.filter(p => p.kind === 'app' || p.kind === 'tag')) {
      for (const pattern of p.blockPatterns) {
        expect(pattern).not.toBe(`*://${host}/*`);
        expect(pattern).not.toMatch(/^\*:\/\/[^/]*shopify\.com\/\*$/);
      }
    }
  });
});
