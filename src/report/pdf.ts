/**
 * PDF export: the HTML report printed by Chrome, the same browser Lighthouse uses. The report's
 * print styles show every profile one after the other and hide the buttons.
 */
import * as chromeLauncher from 'chrome-launcher';
import puppeteer from 'puppeteer-core';

export interface PdfOptions {
  chromePath?: string;
  chromeFlags?: string[];
}

export async function writePdf(html: string, file: string, options: PdfOptions = {}): Promise<void> {
  const chrome = await chromeLauncher.launch({
    chromePath: options.chromePath,
    chromeFlags: ['--headless=new', '--no-first-run', '--disable-extensions', ...(options.chromeFlags ?? [])],
  });
  try {
    const browser = await puppeteer.connect({browserURL: `http://127.0.0.1:${chrome.port}`});
    try {
      const page = await browser.newPage();
      await page.setContent(html, {waitUntil: 'load'});
      await page.evaluate('document.fonts.ready');
      await page.pdf({path: file, format: 'A4', printBackground: true, margin: {top: '14mm', bottom: '14mm', left: '12mm', right: '12mm'}});
    } finally {
      await browser.disconnect();
    }
  } finally {
    await chrome.kill();
  }
}
