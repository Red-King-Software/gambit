/// <reference lib="dom" />
/**
 * Accessibility check: opens the HTML report in headless Chrome and runs axe-core with the WCAG 2.2
 * A and AA rules plus axe's best practices, at phone, tablet and desktop widths, with every file
 * list open, and in print. It also checks that nothing scrolls sideways. It needs Chrome, so it
 * runs with `npm run test:a11y`, not `npm test`.
 */
import fs from 'node:fs';
import {createRequire} from 'node:module';
import * as chromeLauncher from 'chrome-launcher';
import puppeteer, {type Browser} from 'puppeteer-core';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {renderHtml} from '../../src/report/html.js';
import {report, withImpact} from '../fixtures/report.js';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

interface Found {
  id: string;
  impact: string | null;
  help: string;
  nodes: string[];
}

let browser: Browser;

beforeAll(async () => {
  const executablePath = process.env.CHROME_PATH || chromeLauncher.Launcher.getInstallations()[0];
  if (!executablePath) throw new Error('Chrome not found: install it or set CHROME_PATH.');
  browser = await puppeteer.launch({executablePath, headless: true, args: ['--no-sandbox']});
});

afterAll(async () => {
  await browser?.close();
});

async function audit(html: string, opts: {width: number; media?: 'screen' | 'print'; open?: boolean}): Promise<Found[]> {
  const page = await browser.newPage();
  try {
    await page.setViewport({width: opts.width, height: 900});
    await page.emulateMediaType(opts.media ?? 'screen');
    await page.setContent(html, {waitUntil: 'load'});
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
        const html = renderHtml(withImpact(report(lang)));
        for (const width of [320, 390, 768, 901, 1024, 1280]) {
          await page.setViewport({width, height: 900});
          await page.setContent(html, {waitUntil: 'load'});
          const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(extra, `${lang} at ${width} px`).toBe(0);
        }
      }
    } finally {
      await page.close();
    }
  });
});
