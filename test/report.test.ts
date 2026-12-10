import {describe, expect, it} from 'vitest';
import {formatKB, formatMs, formatPercent, strings} from '../src/i18n.js';
import {escapeHtml, renderHtml} from '../src/report/html.js';
import {buildShare, rateBelow, rateScore} from '../src/report/summary.js';
import {renderTerminal} from '../src/report/terminal.js';
import type {FormFactor, Report} from '../src/types.js';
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
    expect(r.themeAndMedia!.themeCode.files[0]!.grade).toBe('a-bit-heavy');
  });

  it('shows the theme and media after the leftovers, and leaves it out of older reports', () => {
    const html = renderHtml(report('en'));
    expect(html.indexOf('id="leftovers-title"')).toBeLessThan(html.indexOf('id="media-title"'));
    expect(html.indexOf('id="media-title"')).toBeLessThan(html.indexOf('id="other-title"'));
    expect(html).toMatch(/<p class="lcp">The largest element on screen, painted at 4\.2\ss, is an image: hero\.jpg \(120\sKB, Store content\)\.<\/p>/);
    for (const name of ['Theme code', 'Images', 'Videos', 'Fonts']) expect(html).toContain(`<span class="pname">${name}</span>`);
    const old = report('en');
    delete old.themeAndMedia;
    expect(renderHtml(old)).not.toContain('media-title');
  });

  it('says when a video comes from a player the theme placed', () => {
    const r = report('es');
    const url = 'https://download-video-ak.vimeocdn.com/v3-1/playback/abc/file.mp4';
    const file = {url, ownerId: 'theme', ownerKind: 'theme' as const, resourceType: 'Media', transferBytes: 4300 * 1024, mainThreadMs: 0, grade: 'very-heavy' as const, gradeReason: 'transfer' as const, videoPlayer: true as const};
    r.themeAndMedia!.videos = {count: 1, transferBytes: file.transferBytes, mainThreadMs: 0, files: [file]};
    r.themeAndMedia!.lcp = {type: 'video', url, transferBytes: file.transferBytes, ownerId: 'theme', ownerKind: 'theme', videoPlayer: true};
    const html = renderHtml(r);
    const section = html.slice(html.indexOf('id="media-title"'), html.indexOf('id="other-title"'));
    expect(section).toContain('<span>Reproductor del tema</span>');
    expect(section).toMatch(/es un vídeo: file\.mp4 \(4,2\sMB, Reproductor del tema\)\./);
    expect(renderTerminal(r, {color: false})).toMatch(/file\.mp4 +Reproductor del tema +4,2\sMB/);
  });

  it('weighs files with words that agree with “archivo” in Spanish', () => {
    const html = renderHtml(report('es'));
    const section = html.slice(html.indexOf('id="media-title"'), html.indexOf('id="other-title"'));
    expect(section).toContain('Algo pesado</span>');
    expect(section).not.toMatch(/(Algo pesada|Ligera)<\/span>/);
  });
});

describe('terminal report', () => {
  it('prints the verdict and the heaviest apps without colour codes', () => {
    const out = renderTerminal(report('en'), {color: false});
    expect(out).toContain('Apps are too heavy');
    expect(out).toContain('Google Tag Manager');
    expect(out).toContain('Very heavy');
    // The gauge reads without colour too: thick for the score, thin for the rest.
    expect(out).toMatch(/Speed score +━{4}─{6} 41\/100 ✗ Poor/);
    // No dot between figures; only the theme's own name has one.
    expect(out.replaceAll('Theme · Dawn', '')).not.toContain('·');
    expect(out).not.toContain('\x1b[');
  });

  it('opens with the logo, the store, the date and the Lighthouse version, unless told not to', () => {
    const out = renderTerminal(report('en'), {color: false});
    const [, first, second, third] = out.split('\n');
    expect(first).toMatch(/^ {2}█▄ {2}▄█▄ {2}▄█ {2}▄▀▀▀▀ .* {3}example-store\.com$/);
    expect(second).toMatch(/ {3}4 Dec 2026, \d\d:\d\d$/);
    expect(third).toMatch(/ {3}mobile, Lighthouse 13\.7\.0$/);
    const bare = renderTerminal(report('en'), {color: false, logo: false});
    expect(bare).not.toContain('█▄');
    expect(bare.split('\n').slice(0, 2)).toEqual(['', `  ━━ Verdict ${'━'.repeat(67)}`]);
  });

  it('puts each part under a title rule, in order', () => {
    const out = renderTerminal(withImpact(report('es')), {color: false});
    const titles = [...out.matchAll(/^ {2}━━ (.+?) ━/gm)].map(m => m[1]);
    expect(titles).toEqual(['Veredicto', '¿Quién se lleva el tiempo?', 'Cifras de la página', 'Apps y etiquetas más pesadas', 'Lo que ganarías', 'Posibles restos', 'Tema y multimedia']);
    expect(out).toMatch(/^ {2}✗ Las apps pesan demasiado {2}58\s% del procesador para apps$/m);
    expect(out).toMatch(/^ {2}▌ Empieza por Google Tag Manager: /m);
  });

  it('draws a bar for each app, as long as its processor time against the heaviest one', () => {
    const out = renderTerminal(report('en'), {color: false});
    const row = (name: string) => out.split('\n').find(l => l.includes('●') && l.includes(name))!;
    const cells = (name: string) => [...row(name).matchAll(/[█▏▎▍▌▋▊▉]/g)].length;
    expect(row('Google Tag Manager')).toMatch(/^ {2}● Very heavy {2}Google Tag Manager +█+ +1\.2\ss +120\sKB$/);
    expect(cells('Klaviyo')).toBeLessThan(cells('Google Tag Manager'));
    expect(row('Consentmo GDPR')).toMatch(/Consentmo GDPR +0\sms/);
  });

  it('lists the possible leftovers by name', () => {
    const out = renderTerminal(report('en'), {color: false});
    expect(out).toContain('  ! Failing requests from oldreviews.test');
    expect(out).toContain('  ! jQuery is loaded 2 times (Rebuy Personalization Engine, Theme · Dawn)');
    const many = report('en');
    many.leftovers = Array.from({length: 9}, (_, i) => ({...many.leftovers[0]!, pieceIds: [`app:gone-${i}`]}));
    expect(renderTerminal(many, {color: false})).toContain('    and 3 more in the HTML report');
  });

  it('ends with the theme and media: totals, the largest element and the heaviest files', () => {
    const out = renderTerminal(report('es'), {color: false});
    const block = out.slice(out.indexOf('━━ Tema y multimedia'));
    expect(block).toMatch(/^ {2}Código del tema +\d+ +\d/m);
    expect(block).toMatch(/^ {2}Vídeos +0 +- +-$/m);
    expect(block.replace(/\n +/g, ' ')).toMatch(/es una imagen: hero\.jpg \(120\sKB, Contenido de la tienda\)\./);
    expect(block).toMatch(/^ {2}● Algo pesado +global\.js +Tema · Dawn +300\sms/m);
    const old = report('es');
    delete old.themeAndMedia;
    expect(renderTerminal(old, {color: false})).not.toContain('Tema y multimedia');
  });

  it('uses the width it is given, from 60 columns', () => {
    for (const width of [60, 100, 120]) {
      for (const color of [false, true]) {
        const lines = stripAnsi(renderTerminal(withImpact(report('es')), {color, width})).split('\n');
        expect(Math.max(...lines.map(l => [...l].length))).toBeLessThanOrEqual(Math.max(60, width));
      }
    }
    // At 60 columns the store and date go under the logo.
    const narrow = renderTerminal(report('en'), {color: false, width: 60}).split('\n');
    expect(narrow[1]).toMatch(/▀▀█▀▀$/);
    expect(narrow).toContain('  example-store.com');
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
      // Text colours, without the verdict labels (white on their own background, below) and the
      // squares of the share legend (swatches of the bar colours, not text).
      const colours = [...out.matchAll(/\x1b\[38;2;(\d+);(\d+);(\d+)m(?!\x1b\[48|■)/g)].map(m => m.slice(1, 4).map(Number));
      expect(colours.length).toBeGreaterThan(0);
      // The logo and the rules keep the brand red; every coloured word must read everywhere.
      const words = colours.filter(([r, g, b]) => !(r === 200 && g === 16 && b === 46));
      for (const colour of words) for (const bg of backgrounds) expect(contrast(colour, bg)).toBeGreaterThanOrEqual(4);
      // Verdict labels: white bold text on a colour.
      const labels = [...out.matchAll(/\x1b\[38;2;255;255;255m\x1b\[48;2;(\d+);(\d+);(\d+)m/g)].map(m => m.slice(1, 4).map(Number));
      expect(labels.length).toBe(1);
      for (const bg of labels) expect(contrast([255, 255, 255], bg)).toBeGreaterThanOrEqual(5);
    }
    // Every verdict, not only the one in the fixture.
    for (const verdict of ['light', 'heavy', 'too-heavy'] as const) {
      const r = report('en');
      r.verdict = verdict;
      const [bg] = [...renderTerminal(r, {color: true}).matchAll(/\x1b\[38;2;255;255;255m\x1b\[48;2;(\d+);(\d+);(\d+)m/g)].map(m => m.slice(1, 4).map(Number));
      expect(contrast([255, 255, 255], bg!)).toBeGreaterThanOrEqual(5);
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
    expect(renderTerminal(desktop('en'), {color: false})).toContain('   desktop, Lighthouse 13.7.0\n');
    expect(renderTerminal(desktop('es'), {color: false})).toContain('   escritorio, Lighthouse 13.7.0\n');
    expect(renderTerminal(report('es'), {color: false})).toContain('   móvil, Lighthouse 13.7.0\n');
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
    expect(en).toMatch(/^ {2}Mobile {2,}✗ Apps are too heavy {2}58% of processor time on apps$/m);
    expect(en).toMatch(/^ {2}Desktop {2,}✗ Apps are too heavy/m);
    expect(en).toMatch(/^ {2}Speed score +41\/100 ✗ Poor +77\/100 ! Needs work$/m);
    expect(en).toMatch(/━━ Heaviest apps and tags ━+ weight on mobile ━━$/m);
    expect(en).toMatch(/^ {2}● Very heavy {2}Google Tag Manager +█+ +1\.2\ss +1\.2\ss +120\sKB$/m);
    const es = renderTerminal(pair('es'), {color: false});
    expect(es).toMatch(/^ {2}Móvil {2,}✗ Las apps pesan demasiado/m);
    expect(es).toMatch(/^ {2}Escritorio {2,}✗ Las apps pesan demasiado/m);
    // Spanish labels are shorter: there is room for the gauge in each column.
    expect(es).toMatch(/^ {2}Nota de velocidad +━+─+ 41\/100 ✗ Mal +━+─+ 77\/100 ! Mejorable$/m);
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

describe('several pages', () => {
  const STORE = 'https://www.example-store.com';
  const EM_DASH = String.fromCharCode(0x2014);
  /** Home, a collection without Klaviyo and a slower product page, on each device asked for. */
  const pages = (lang: 'en' | 'es', devices: FormFactor[] = ['mobile'], impact = false): Report[] =>
    ['/', '/collections/coffee', '/products/mug'].flatMap(path =>
      devices.map(formFactor => {
        const r = impact ? withImpact(report(lang)) : report(lang);
        r.url = r.finalUrl = `${STORE}${path}`;
        r.formFactor = formFactor;
        if (path === '/collections/coffee') r.pieces = r.pieces.filter(p => p.id !== 'app:klaviyo-email-marketing-sms');
        if (path === '/products/mug') r.metrics = {...r.metrics, performanceScore: 30, lcp: 5000};
        return r;
      }),
    );
  const oneLine = (s: string) => stripAnsi(s).replace(/\n {4}/g, ' ');

  it('fits a map of apps in 80 columns, in both languages, with and without colour', () => {
    for (const lang of ['en', 'es'] as const) {
      for (const color of [false, true]) {
        for (const devices of [['mobile'], ['mobile', 'desktop']] as FormFactor[][]) {
          for (const impact of [false, true]) {
            const out = stripAnsi(renderTerminal(pages(lang, devices, impact), {color}));
            expect(Math.max(...out.split('\n').map(l => [...l].length))).toBeLessThanOrEqual(80);
            for (const word of CHESS_WORDS) expect(out).not.toContain(word);
            expect(out).not.toContain(EM_DASH);
          }
        }
      }
    }
  });

  it('gives the verdict of each page, where to start, each app on each page and a row of numbers per page', () => {
    const out = stripAnsi(renderTerminal(pages('en'), {color: false}));
    expect(out).toMatch(/^ {2}━━ Verdict by page ━+$/m);
    expect(out).toMatch(/^ {2}Home ✗ 58% {5}Collection ✗ \d+% {5}Product ✗ 58%$/m);
    expect(out).toMatch(/^ {2}✗ Apps are too heavy$/m);
    expect(oneLine(out)).toMatch(/Start with Google Tag Manager: 1\.2\ss of processor time on its own \(Home\)\./);
    expect(out).toMatch(/^ {2}━━ App map ━+ processor time on each page ━━$/m);
    expect(out).toMatch(/^ +Home +Collection +Product +Data$/m);
    // Klaviyo does not load on the collection; its weight shows as a mark without colour.
    expect(out).toMatch(/^ {2}Klaviyo Email Marketing SMS +✗ 600\sms +· +✗ 600\sms +20\sKB$/m);
    expect(out).toMatch(/^ {2}✗ heavy or very heavy {3}! a bit heavy {3}✓ light {3}· not loaded$/m);
    expect(out).toMatch(/^ {2}━━ Numbers for each page ━+$/m);
    expect(out).toMatch(/^ +Speed +Main content +Unresponsive +Data$/m);
    expect(out).toMatch(/^ {2}Product +30\/100 ✗ +5\.0\ss ✗ +1\.5\ss ✗ /m);
    expect(out).toMatch(/^ {2}━━ Possible leftovers ━+$/m);
    // Each leftover once, not once per page.
    const leftovers = out.slice(out.indexOf('Possible leftovers')).split('\n').filter(l => l.startsWith('  ! '));
    expect(new Set(leftovers).size).toBe(leftovers.length);
    const es = stripAnsi(renderTerminal(pages('es'), {color: false}));
    expect(es).toMatch(/^ {2}Inicio ✗ 58\s% {5}Colección ✗ \d+\s% {5}Producto ✗ 58\s%$/m);
    expect(es).toMatch(/━━ Mapa de apps ━+ procesador en cada página ━━$/m);
  });

  it('draws the weight as a colour chip when allowed', () => {
    const out = renderTerminal(pages('en'), {color: true});
    const klaviyo = out.split('\n').find(l => stripAnsi(l).includes('Klaviyo Email Marketing SMS'))!;
    // Red (heavy) as a background, then the time.
    expect(klaviyo).toContain('\x1b[48;2;222;72;81m  \x1b[0m 600');
  });

  it('shows each device in its own sections, and says where to start on which', () => {
    const out = stripAnsi(renderTerminal(pages('en', ['mobile', 'desktop']), {color: false}));
    expect(out).toMatch(/^ {2}━━ Verdict by page ━+ Mobile ━━$/m);
    expect(out).toMatch(/^ {2}━━ Verdict by page ━+ Desktop ━━$/m);
    expect(out.match(/━━ App map ━/g)).toHaveLength(2);
    expect(oneLine(out)).toContain('(Home, mobile).');
  });

  it('lists what blocking each app would save on each page with --impact', () => {
    const out = stripAnsi(renderTerminal(pages('en', ['mobile'], true), {color: false}));
    expect(out).toMatch(/^ {2}━━ What you would gain ━+$/m);
    expect(out).toMatch(/^ {2}Rebuy Personalization Engine +-900\sms +-900\sms +-900\sms$/m);
  });

  it('builds an HTML report with every page side by side, then a tab per page', () => {
    const html = renderHtml(pages('en'));
    expect(html).toMatch(/<div class="tabs" aria-label="Pages" hidden>/);
    expect(html).toContain('<button type="button" id="tab-all" aria-controls="panel-all">All pages</button>');
    expect(html).toContain('<button type="button" id="tab-page1-mobile" aria-controls="panel-page1-mobile">Home</button>');
    expect(html).toContain('<button type="button" id="tab-page3-mobile" aria-controls="panel-page3-mobile">Product</button>');
    expect(html).toContain('<section class="panel" id="panel-all" aria-labelledby="all-title">');
    expect(html).toContain('<section class="panel" id="panel-page2-mobile" aria-labelledby="page2-mobile-profile">');
    expect(html).toContain('<span class="pdetail">example-store.com/collections/coffee</span>');
    expect(html).toMatch(/Start with Google Tag Manager: 1\.2\ss of processor time on its own \(Home\)\./);
    // Klaviyo is the only app missing from a page.
    expect(html.match(/<span class="sr">does not load<\/span>/g)).toHaveLength(1);
    expect(html.match(/<h2[^>]*>What each number means<\/h2>/g)).toHaveLength(1);
    expect(html).not.toContain(EM_DASH);
    const both = renderHtml(pages('es', ['mobile', 'desktop']));
    expect(both).toContain('aria-controls="panel-page2-desktop">Colección · Escritorio</button>');
    expect(both).toContain('>Cifras de cada página (Escritorio)</h3>');
  });

  it('keeps every id unique and every reference pointing somewhere', () => {
    for (const lang of ['en', 'es'] as const) {
      const html = renderHtml(pages(lang, ['mobile', 'desktop'], true));
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]!);
      expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
      const refs = [
        ...[...html.matchAll(/\s(?:aria-controls|aria-labelledby|aria-describedby|for)="([^"]+)"/g)].flatMap(m => m[1]!.split(' ')),
        ...[...html.matchAll(/\shref="#([^"]+)"/g)].map(m => m[1]!),
      ];
      for (const ref of refs) expect(ids, ref).toContain(ref);
      // The text between tags, from <body> to the one script at the end (the styles are in <head>).
      const body = html.slice(html.indexOf('<body'), html.lastIndexOf('<script'));
      expect(body.length).toBeGreaterThan(1000);
      for (const piece of body.split('<')) {
        for (const line of piece.slice(piece.indexOf('>') + 1).split('\n')) expect(line.split('·').length).toBeLessThanOrEqual(2);
      }
    }
  });
});
