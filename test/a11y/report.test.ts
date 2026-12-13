/// <reference lib="dom" />
/**
 * Accessibility check: opens the HTML report in headless Chrome and runs axe-core with the WCAG 2.2
 * A and AA rules plus axe's best practices, at phone, tablet and desktop widths, with every file
 * list open, and in print, with one profile and with both. It also checks that nothing scrolls
 * sideways and that the PDF export works. It needs Chrome, so it runs with `npm run test:a11y`,
 * not `npm test`.
 */
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as chromeLauncher from 'chrome-launcher';
import puppeteer, {type Browser} from 'puppeteer-core';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {renderHtml} from '../../src/report/html.js';
import {writePdf} from '../../src/report/pdf.js';
import {saveReports} from '../../src/save.js';
import {checkThemeStore} from '../../src/theme-store.js';
import {checkApp} from '../../src/app-check.js';
import type {FormFactor, Report} from '../../src/types.js';
import {report, withImpact} from '../fixtures/report.js';

/** Mobile and desktop of the same store, as `gambit <url>` measures by default. */
function both(lang: 'en' | 'es'): Report[] {
  const desktop = withImpact(report(lang));
  desktop.formFactor = 'desktop';
  return [withImpact(report(lang)), desktop];
}

/** Home, a collection without Klaviyo and a product, as `gambit <url> --pages` measures them. */
function pages(lang: 'en' | 'es', devices: FormFactor[] = ['mobile']): Report[] {
  return ['/', '/collections/coffee', '/products/mug'].flatMap(path =>
    devices.map(formFactor => {
      const r = withImpact(report(lang));
      r.url = r.finalUrl = `https://www.example-store.com${path}`;
      r.formFactor = formFactor;
      if (path === '/collections/coffee') r.pieces = r.pieces.filter(p => p.id !== 'app:klaviyo-email-marketing-sms');
      return r;
    }),
  );
}

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
/** The three pages on both devices with the --theme-store check: desktop under 60. */
function themeStore(lang: 'en' | 'es'): Report[] {
  const reports = pages(lang, ['mobile', 'desktop']);
  for (const r of reports) if (r.formFactor === 'desktop') r.metrics.performanceScore = 52;
  const check = checkThemeStore(reports);
  for (const r of reports) r.themeStore = check;
  return reports;
}

/** The three pages on mobile with the --app check: an app over the limit, on two of them. */
function appCheck(lang: 'en' | 'es'): Report[] {
  const reports = pages(lang);
  for (const [i, r] of reports.entries()) {
    const points = [8, undefined, 16][i];
    r.app = {
      query: 'klaviyo',
      pieces: points === undefined ? [] : [{id: 'app:klaviyo-email-marketing-sms', name: 'Klaviyo Email Marketing SMS'}],
      ...(points === undefined ? {} : {impact: {runs: 1, mainThreadMs: 600, tbtMs: 200, lcpMs: 80, transferBytes: 90_000, scorePoints: points, withinNoise: false, patterns: ['*://static.klaviyo.com/*']}}),
    };
  }
  const check = checkApp(reports);
  for (const r of reports) r.builtForShopify = check;
  return reports;
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

interface Found {
  id: string;
  impact: string | null;
  help: string;
  nodes: string[];
}

let browser: Browser;
let executablePath: string;

beforeAll(async () => {
  const found = process.env.CHROME_PATH || chromeLauncher.Launcher.getInstallations()[0];
  if (!found) throw new Error('Chrome not found: install it or set CHROME_PATH.');
  executablePath = found;
  browser = await puppeteer.launch({executablePath, headless: true, args: ['--no-sandbox']});
});

afterAll(async () => {
  await browser?.close();
});

async function audit(html: string, opts: {width: number; media?: 'screen' | 'print'; open?: boolean; tab?: string}): Promise<Found[]> {
  const page = await browser.newPage();
  try {
    await page.setViewport({width: opts.width, height: 900});
    await page.emulateMediaType(opts.media ?? 'screen');
    await page.setContent(html, {waitUntil: 'load'});
    if (opts.tab) {
      await page.click(`#tab-${opts.tab}`);
      expect(await page.$eval(`#panel-${opts.tab}`, p => (p as HTMLElement).hidden)).toBe(false);
    }
    if (opts.open) {
      // Open every file list and every <details>, so the hidden parts are checked too.
      const stillClosed = await page.evaluate(() => {
        for (const b of document.querySelectorAll<HTMLButtonElement>('button[aria-expanded="false"]')) b.click();
        for (const d of document.querySelectorAll('details')) d.open = true;
        return document.querySelectorAll('button[aria-expanded="false"], tr.files-row[hidden]').length;
      });
      expect(stillClosed).toBe(0);
    }
    await page.addScriptTag({content: AXE});
    return await page.evaluate(async tags => {
      const axe = (window as unknown as {axe: {run: (ctx: Document, o: object) => Promise<{violations: {id: string; impact: string | null; help: string; nodes: {target: string[]}[]}[]}>}}).axe;
      const result = await axe.run(document, {runOnly: {type: 'tag', values: tags}});
      return result.violations.map(v => ({id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map(n => n.target.join(' '))}));
    }, TAGS);
  } finally {
    await page.close();
  }
}

describe('HTML report accessibility (axe-core)', () => {
  const cases = [
    {name: 'English on a desktop', html: () => renderHtml(report('en')), width: 1280},
    {name: 'Spanish on a phone, everything open', html: () => renderHtml(report('es')), width: 390, open: true},
    {name: 'English on a tablet, with --impact, everything open', html: () => renderHtml(withImpact(report('en'))), width: 768, open: true},
    {name: 'Spanish in print', html: () => renderHtml(withImpact(report('es'))), width: 1280, media: 'print' as const},
    {name: 'both profiles in English, mobile tab', html: () => renderHtml(both('en')), width: 1280, open: true},
    {name: 'both profiles in Spanish on a phone, desktop tab', html: () => renderHtml(both('es')), width: 390, open: true, tab: 'desktop'},
    {name: 'both profiles in print', html: () => renderHtml(both('en')), width: 1280, media: 'print' as const},
    {name: 'three pages in English, all pages tab, everything open', html: () => renderHtml(pages('en')), width: 1280, open: true},
    {name: 'three pages in Spanish on a phone, product tab', html: () => renderHtml(pages('es')), width: 390, open: true, tab: 'page3-mobile'},
    {name: 'three pages on both devices, in print', html: () => renderHtml(pages('en', ['mobile', 'desktop'])), width: 1280, media: 'print' as const},
    {name: 'the Theme Store check in Spanish on a phone', html: () => renderHtml(themeStore('es')), width: 390, open: true},
    {name: 'the Theme Store check after a single page', html: () => renderHtml(themeStore('en').filter(r => r.url.endsWith('/'))), width: 1280},
    {name: 'the Built for Shopify check in Spanish on a phone', html: () => renderHtml(appCheck('es')), width: 390, open: true},
    {name: 'the Built for Shopify check on a wide screen', html: () => renderHtml(appCheck('en')), width: 1280},
  ];

  it('catches a known problem, so a clean result means something', async () => {
    const found = await audit('<!doctype html><html lang="en"><title>x</title><main><img src="x.png"></main></html>', {width: 800});
    expect(found.map(f => f.id)).toContain('image-alt');
  });

  for (const c of cases) {
    it(`has no violations: ${c.name}`, async () => {
      expect(await audit(c.html(), c)).toEqual([]);
    });
  }
});

describe('HTML report layout', () => {
  // WCAG 1.4.10 (reflow): nothing may need sideways scrolling, down to 320 px.
  it('never scrolls sideways, from a small phone to a wide screen', async () => {
    const page = await browser.newPage();
    try {
      for (const lang of ['en', 'es'] as const) {
        const reports = {one: renderHtml(withImpact(report(lang))), both: renderHtml(both(lang)), pages: renderHtml(pages(lang, ['mobile', 'desktop'])), app: renderHtml(appCheck(lang))};
        for (const [name, html] of Object.entries(reports)) {
          for (const width of [320, 390, 768, 901, 1024, 1280]) {
            await page.setViewport({width, height: 900});
            await page.setContent(html, {waitUntil: 'load'});
            const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            expect(extra, `${name}, ${lang} at ${width} px`).toBe(0);
          }
        }
      }
    } finally {
      await page.close();
    }
  });
});

describe('PDF export', () => {
  const pageCount = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;

  it('prints every profile, the second on a new page', async () => {
    const dir = fs.mkdtempSync(join(tmpdir(), 'gambit-pdf-'));
    try {
      const single = join(dir, 'single.pdf');
      const combined = join(dir, 'both.pdf');
      await writePdf(renderHtml(withImpact(report('en'))), single, {chromePath: executablePath, chromeFlags: ['--no-sandbox']});
      await writePdf(renderHtml(both('es')), combined, {chromePath: executablePath, chromeFlags: ['--no-sandbox']});
      const one = fs.readFileSync(single);
      const two = fs.readFileSync(combined);
      expect(one.subarray(0, 5).toString()).toBe('%PDF-');
      expect(two.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pageCount(two)).toBeGreaterThan(pageCount(one));
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('saves HTML, PDF and JSON together', async () => {
    const dir = fs.mkdtempSync(join(tmpdir(), 'gambit-save-'));
    try {
      let told = 0;
      const files = await saveReports(both('en'), ['html', 'pdf', 'json'], dir, {chromePath: executablePath, chromeFlags: ['--no-sandbox'], onPdf: () => told++});
      expect(files.map(f => f.slice(dir.length + 1))).toEqual([
        'gambit-example-store.com.html',
        'gambit-example-store.com.pdf',
        'gambit-example-store.com.json',
        'gambit-example-store.com-desktop.json',
      ]);
      expect(told).toBe(1);
      for (const file of files) expect(fs.statSync(file).size).toBeGreaterThan(1000);
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });
});
