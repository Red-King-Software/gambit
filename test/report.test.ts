import {describe, expect, it} from 'vitest';
import {formatKB, formatMs, formatPercent, strings} from '../src/i18n.js';
import {escapeHtml, renderHtml} from '../src/report/html.js';
import {buildShare, rateBelow, rateScore} from '../src/report/summary.js';
import {renderTerminal} from '../src/report/terminal.js';
import {report, withImpact} from './fixtures/report.js';

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

/** Words from the old chess-themed report that must not come back in visible text. */
const CHESS_WORDS = ['Checkmate', 'Good position', 'Blunder', 'Inaccuracy', 'Jaque', 'Buena posición', 'Error grave', 'Imprecisión', 'squares', 'casillas'];

describe('summary model', () => {
  it('splits processor time into whole percents that add up to 100, apps first', () => {
    const share = buildShare(report('en').pieces);
    expect(share.segments[0]!.id).toBe('pieces');
    expect(share.segments.reduce((a, s) => a + s.percent, 0)).toBe(100);
    expect(share.piecesPercent).toBe(share.segments[0]!.percent);
    const rest = share.segments.slice(1).map(s => s.ms);
    expect(rest).toEqual([...rest].sort((a, b) => b - a));
  });

  it('rates page numbers with the Lighthouse limits', () => {
    expect([rateScore(95), rateScore(70), rateScore(30)]).toEqual(['good', 'average', 'poor']);
    expect([rateBelow(2500, {good: 2500, poor: 4000}), rateBelow(3000, {good: 2500, poor: 4000}), rateBelow(4001, {good: 2500, poor: 4000})]).toEqual([
      'good',
      'average',
      'poor',
    ]);
  });

  it('keeps every number next to its unit', () => {
    expect(formatMs(1200, 'en')).toBe('1.2 s');
    expect(formatMs(80, 'es')).toBe('80 ms');
    expect(formatKB(2048, 'es')).toBe('2 KB');
    expect(formatPercent(45, 'en')).toBe('45%');
    expect(formatPercent(45, 'es')).toBe('45 %');
  });
});

describe('HTML report', () => {
  const html = renderHtml(report('en'));
  const es = renderHtml(report('es'));

  it('is a single self-contained file', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toMatch(/<link[^>]+href="https?:/);
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).toContain('font/woff2;base64,');
  });

  it('leads with a plain verdict and how much time apps take', () => {
    expect(html).toMatch(/<h1 id="verdict" class="vt tone-bad">.*<span>Apps are too heavy<\/span><\/h1>/);
    const share = buildShare(report('en').pieces);
    expect(html).toContain(`<p class="lead">${share.piecesCount} apps and tags take ${share.piecesPercent}% of the processor time`);
    expect(es).toContain('<span>Las apps pesan demasiado</span>');
  });

  it('lists every part of the processor time with its percent', () => {
    const share = buildShare(report('en').pieces);
    const list = /<ul class="share">([\s\S]*?)<\/ul>/.exec(html)![1]!;
    expect(list.match(/<li/g)).toHaveLength(share.segments.length);
    for (const s of share.segments) expect(list).toContain(`>${s.percent}%<`);
    // The bar is a picture of the same list, so screen readers skip it.
    expect(html).toContain('<div class="bar" aria-hidden="true">');
  });

  it('rates the page numbers in words', () => {
    expect(html).toMatch(/<span class="rate rate-poor">.*?Poor<\/span>/);
    expect(html).toMatch(/<span class="rate rate-good">.*?Good<\/span>/);
    expect(es).toMatch(/<span class="rate rate-poor">.*?Mal<\/span>/);
  });

  it('names the weight of each app in words, never with chess marks', () => {
    expect(html).toContain('<span class="weight w-very-heavy"><span class="meter" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i></span>Very heavy</span>');
    expect(es).toContain('</span>Muy pesada</span>');
    for (const out of [html, es]) {
      expect(out).not.toMatch(/>\?\??!?</);
      expect(out).not.toContain('class="sq"');
      for (const word of CHESS_WORDS) expect(out).not.toContain(word);
    }
  });

  it('uses real tables with captions, header scopes and labels for small screens', () => {
    expect(html).toContain('<caption class="sr">');
    expect(html).toContain('<th scope="col">App or tag</th>');
    expect(html).toMatch(/<th scope="row"><span class="pname">Google Tag Manager<\/span>/);
    expect(html).toContain('data-label="Processor time"');
    expect(html).toContain('data-label="Weight"');
  });

  it('opens each file list from a real button', () => {
    const buttons = [...html.matchAll(/<button type="button" class="files" aria-expanded="false" aria-controls="([^"]+)"/g)].map(m => m[1]);
    expect(buttons.length).toBeGreaterThan(0);
    for (const id of buttons) expect(html).toContain(`<tr class="files-row" id="${id}" hidden>`);
    expect(new Set(buttons).size).toBe(buttons.length);
  });

  it('lets keyboard users skip to the report', () => {
    expect(html).toContain('<a class="skip" href="#main">Skip to the report</a>');
    expect(html).toContain('<main id="main"');
    expect(es).toContain('>Saltar al informe</a>');
  });

  it('shows the trademark notice', () => {
    expect(html).toContain('Rebuy Personalization Engine');
    expect(html).toContain('Shopify is a trademark of Shopify Inc.');
  });

  it('escapes everything that comes from the store', () => {
    const r = report('en');
    r.pieces[0]!.name = '<img src=x onerror=alert(1)>';
    const out = renderHtml(r);
    expect(out).not.toContain('<img src=x');
    expect(escapeHtml('"<&>\'')).toBe('&quot;&lt;&amp;&gt;&#39;');
  });

  it('speaks Spanish with --lang es', () => {
    expect(es).toContain('lang="es"');
    expect(es).toContain('Posibles restos');
  });

  it('says where to start', () => {
    expect(html).toMatch(/<p class="next"><svg[^>]*><path[^>]*\/><\/svg><span>Start with Google Tag Manager: [^<]+ on its own\.<\/span><\/p>/);
  });

  it('translates the names Gambit makes up', () => {
    expect(es).toContain('Píxel personalizado 222');
    expect(es).not.toContain('Custom pixel 222');
  });

  it('lists every measured gain when --impact ran', () => {
    const out = renderHtml(withImpact(report('en')));
    expect(out).toContain('<table class="data itable">');
    expect(out).toMatch(/>−900\sms<\/td><td[^>]*>−300\sms<\/td><td[^>]*>−120\sms<\/td><td[^>]*>\+4<\/td>/);
  });

  it('uses library icons, not hand-drawn ones', () => {
    // Every icon is a Phosphor path on a 256 grid; the only other SVG is the crown logo.
    const svgs = html.match(/<svg[^>]*>/g)!;
    const others = svgs.filter(tag => !tag.includes('viewBox="0 0 256 256"'));
    expect(others).toEqual([expect.stringContaining('class="crown"')]);
  });

  it('keeps metadata short: at most one middle dot per line, typographic quotes', () => {
    for (const out of [html, es]) {
      const text = out.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '\n');
      for (const line of text.split('\n')) expect(line.split('·').length).toBeLessThanOrEqual(2);
      expect(text).not.toContain('&quot;');
    }
  });

  it('never uses em dashes in visible text', () => {
    const EM_DASH = String.fromCharCode(0x2014);
    for (const lang of ['en', 'es'] as const) {
      expect(renderHtml(report(lang))).not.toContain(EM_DASH);
      expect(JSON.stringify(strings(lang))).not.toContain(EM_DASH);
    }
  });

  it('uses plain codes in the JSON, the same in every language', () => {
    const r = report('es');
    expect(r.verdict).toBe('too-heavy');
    expect(r.pieces.find(p => p.name === 'Google Tag Manager')!.grade).toBe('very-heavy');
    expect(r.totals.appsPercent).toBe(buildShare(r.pieces).piecesPercent);
    const OLD_CODES = ['checkmate', 'check', 'good-position', 'blunder', 'mistake', 'inaccuracy', 'good'];
    expect(OLD_CODES).not.toContain(r.verdict);
    for (const p of r.pieces) if (p.grade) expect(OLD_CODES).not.toContain(p.grade);
    expect(JSON.stringify(r)).not.toMatch(/"(squares|boardSquares)"/);
  });
});

describe('terminal report', () => {
  it('prints the verdict and the heaviest apps without colour codes', () => {
    const out = renderTerminal(report('en'), {color: false});
    expect(out).toContain('Apps are too heavy');
    expect(out).toContain('Google Tag Manager');
    expect(out).toContain('Very heavy');
    expect(out).toMatch(/Speed score +41\/100 +Poor/);
    expect(out).not.toContain('·');
    expect(out).not.toContain('\x1b[');
  });

  it('never prints chess marks or words', () => {
    for (const lang of ['en', 'es'] as const) {
      const out = renderTerminal(report(lang), {color: false});
      expect(out).not.toMatch(/\?\?|\?!/);
      for (const word of CHESS_WORDS) expect(out).not.toContain(word);
    }
  });

  it('fits in 80 columns in both languages, with and without colour', () => {
    for (const lang of ['en', 'es'] as const) {
      for (const color of [false, true]) {
        for (const r of [report(lang), withImpact(report(lang))]) {
          const widths = stripAnsi(renderTerminal(r, {color})).split('\n').map(l => [...l].length);
          expect(Math.max(...widths)).toBeLessThanOrEqual(80);
        }
      }
    }
  });

  it('draws the share bar with colours when allowed', () => {
    const out = renderTerminal(report('es'), {color: true});
    const share = buildShare(report('es').pieces);
    expect(out).toContain('\x1b[48;2;');
    expect(out).toContain('Las apps pesan demasiado');
    expect(stripAnsi(out)).toContain(`Apps y etiquetas ${share.piecesPercent} %`);
  });

  it('writes coloured words that read on light and dark terminals', () => {
    const lum = (rgb: number[]) => {
      const [r, g, b] = rgb.map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const contrast = (a: number[], b: number[]) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const backgrounds = [[255, 255, 255], [12, 12, 12], [30, 30, 30]];
    for (const lang of ['en', 'es'] as const) {
      const out = renderTerminal(withImpact(report(lang)), {color: true});
      const colours = [...out.matchAll(/\x1b\[38;2;(\d+);(\d+);(\d+)m/g)].map(m => m.slice(1, 4).map(Number));
      expect(colours.length).toBeGreaterThan(0);
      // The logo mark keeps the brand red; every coloured word must read everywhere.
      const words = colours.filter(([r, g, b]) => !(r === 200 && g === 16 && b === 46));
      for (const colour of words) for (const bg of backgrounds) expect(contrast(colour, bg)).toBeGreaterThanOrEqual(4);
    }
  });

  it('uses terminal colours that show on light and dark backgrounds', () => {
    const out = renderTerminal(report('en'), {color: true});
    const backgrounds = [...out.matchAll(/\x1b\[48;2;(\d+);(\d+);(\d+)m/g)].map(m => m.slice(1, 4).map(Number));
    expect(backgrounds.length).toBeGreaterThan(0);
    for (const [r, g, b] of backgrounds) {
      const luminance = (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
      expect(luminance).toBeLessThan(0.88);
      expect(luminance).toBeGreaterThan(0.12);
    }
  });
});

describe('desktop profile', () => {
  const desktop = (lang: 'en' | 'es') => {
    const r = report(lang);
    r.formFactor = 'desktop';
    r.metrics = {...r.metrics, lcp: 2000, tbt: 250};
    return r;
  };

  it('rates LCP and TBT with the Lighthouse desktop limits', () => {
    const mobile = report('en');
    mobile.metrics = {...mobile.metrics, lcp: 2000, tbt: 250};
    // The rating that follows a metric label.
    const pick = (html: string, label: string) => /class="rate rate-(\w+)"/.exec(html.split(label)[1]!)![1];
    expect(pick(renderHtml(mobile), 'Until the main content shows')).toBe('good');
    expect(pick(renderHtml(desktop('en')), 'Until the main content shows')).toBe('average');
    expect(pick(renderHtml(desktop('en')), 'Time the page cannot respond')).toBe('average');
  });

  it('says so in the report, the glossary and the method', () => {
    const html = renderHtml(desktop('en'));
    expect(html).toContain('on a simulated desktop computer with Lighthouse');
    expect(html).toContain('Processor time on a desktop computer while the page loads');
    expect(html).toMatch(/Good up to 1\.2\ss; poor above 2\.4\ss\./);
    expect(html).toContain('Lighthouse in its desktop profile');
    expect(html).toContain('Compare desktop reports with each other');
    const es = renderHtml(desktop('es'));
    expect(es).toContain('en un ordenador simulado con Lighthouse');
    expect(es).toMatch(/Bien hasta 150\sms; mal por encima de 350\sms\./);
  });

  it('keeps the mobile wording and limits by default', () => {
    const html = renderHtml(report('en'));
    expect(html).toContain('on a simulated phone with Lighthouse');
    expect(html).toMatch(/Good up to 2\.5\ss; poor above 4\ss\./);
    expect(html).not.toContain('Compare desktop reports');
  });

  it('names the profile in the terminal', () => {
    expect(renderTerminal(desktop('en'), {color: false})).toContain('(desktop, Lighthouse 13.7.0)');
    expect(renderTerminal(desktop('es'), {color: false})).toContain('(escritorio, Lighthouse 13.7.0)');
    expect(renderTerminal(report('es'), {color: false})).toContain('(móvil, Lighthouse 13.7.0)');
  });
});

describe('both profiles', () => {
  const pair = (lang: 'en' | 'es', impact = false) => {
    const mobile = report(lang);
    const desktop = report(lang);
    desktop.formFactor = 'desktop';
    desktop.metrics = {...desktop.metrics, performanceScore: 77, lcp: 1000, tbt: 285};
    return impact ? [withImpact(mobile), withImpact(desktop)] : [mobile, desktop];
  };

  it('shows each profile in the terminal, in 80 columns', () => {
    for (const lang of ['en', 'es'] as const) {
      for (const color of [false, true]) {
        for (const impact of [false, true]) {
          const out = stripAnsi(renderTerminal(pair(lang, impact), {color}));
          expect(Math.max(...out.split('\n').map(l => [...l].length))).toBeLessThanOrEqual(80);
          for (const word of CHESS_WORDS) expect(out).not.toContain(word);
        }
      }
    }
    const en = renderTerminal(pair('en'), {color: false});
    expect(en).toMatch(/^ {2}Mobile {2,}Apps are too heavy/m);
    expect(en).toMatch(/^ {2}Desktop {2,}Apps are too heavy/m);
    expect(en).toMatch(/Speed score +41\/100 +Poor +77\/100 +Needs work/);
    const es = renderTerminal(pair('es'), {color: false});
    expect(es).toMatch(/^ {2}Móvil {2,}Las apps pesan demasiado/m);
    expect(es).toMatch(/^ {2}Escritorio {2,}Las apps pesan demasiado/m);
  });

  it('puts mobile first whatever the order, and prints one profile as before', () => {
    const [mobile, desktop] = pair('en');
    expect(renderTerminal([desktop!, mobile!], {color: false})).toBe(renderTerminal([mobile!, desktop!], {color: false}));
    expect(renderTerminal([mobile!], {color: false})).toBe(renderTerminal(mobile!, {color: false}));
    expect(renderHtml([mobile!])).toBe(renderHtml(mobile!));
  });

  it('builds one HTML report with a tab per profile', () => {
    const html = renderHtml(pair('en', true));
    expect(html).toContain('<h1 class="title">');
    expect(html).toMatch(/<div class="tabs" aria-label="Device" hidden>/);
    expect(html).toContain('<button type="button" id="tab-mobile" aria-controls="panel-mobile">Mobile</button>');
    expect(html).toContain('<button type="button" id="tab-desktop" aria-controls="panel-desktop">Desktop</button>');
    expect(html).toContain('<section class="panel" id="panel-mobile" aria-labelledby="mobile-profile">');
    expect(html).toContain('<section class="panel" id="panel-desktop" aria-labelledby="desktop-profile">');
    expect(html).toContain('on a simulated phone and desktop computer with Lighthouse 13.7.0');
    // Shared once, not per profile.
    expect(html.match(/<h2[^>]*>What each number means<\/h2>/g)).toHaveLength(1);
    expect(html).toMatch(/On mobile, good up to 2\.5\ss and poor above 4\ss; on desktop, good up to 1\.2\ss and poor above 2\.4\ss\./);
    expect(renderHtml(pair('es'))).toMatch(/En móvil, bien hasta 200\sms y mal por encima de 600\sms; en escritorio, bien hasta 150\sms y mal por encima de 350\sms\./);
  });

  it('keeps every id unique and every reference pointing somewhere', () => {
    for (const lang of ['en', 'es'] as const) {
      const html = renderHtml(pair(lang, true));
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]!);
      expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
      const refs = [
        ...[...html.matchAll(/\s(?:aria-controls|aria-labelledby|aria-describedby|for)="([^"]+)"/g)].flatMap(m => m[1]!.split(' ')),
        ...[...html.matchAll(/\shref="#([^"]+)"/g)].map(m => m[1]!),
      ];
      expect(refs.length).toBeGreaterThan(0);
      for (const ref of refs) expect(ids, ref).toContain(ref);
    }
  });
});
