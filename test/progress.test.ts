import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {afterEach, describe, expect, it} from 'vitest';
import type {ProgressEvent} from '../src/gambit.js';
import {strings, type Lang} from '../src/i18n.js';
import {canAnimate, createReporter, fileLink, formatElapsed, formatLeft, type Reporter, type ReporterOptions} from '../src/progress.js';

/** Just enough of a terminal to replay what the reporter writes: text, \r, \n, cursor up, clear below. */
class Screen {
  lines: string[] = [''];
  row = 0;
  col = 0;
  cursorHidden = false;
  columns: number;
  isTTY = true;
  constructor(columns = 80) {
    this.columns = columns;
  }
  write(chunk: string): void {
    const parts = chunk.split(/(\x1b\[[0-9;?]*[A-Za-z])/);
    for (const part of parts) {
      const esc = /^\x1b\[([0-9;?]*)([A-Za-z])$/.exec(part);
      if (esc) {
        const [, arg, cmd] = esc;
        if (cmd === 'A') this.row = Math.max(0, this.row - Number(arg || 1));
        else if (cmd === 'J') {
          this.lines[this.row] = [...this.lines[this.row]!].slice(0, this.col).join('');
          this.lines.length = this.row + 1;
        } else if (arg === '?25' && cmd === 'l') this.cursorHidden = true;
        else if (arg === '?25' && cmd === 'h') this.cursorHidden = false;
        else if (cmd !== 'm') throw new Error(`unexpected escape ${JSON.stringify(part)}`);
        continue;
      }
      for (const ch of part) {
        if (ch === '\r') this.col = 0;
        else if (ch === '\n') {
          this.row++;
          this.col = 0;
          if (this.lines.length <= this.row) this.lines.push('');
        } else {
          const line = [...this.lines[this.row]!];
          while (line.length < this.col) line.push(' ');
          line[this.col] = ch;
          this.lines[this.row] = line.join('');
          this.col++;
        }
      }
    }
  }
  /** What is on screen, without the empty line the cursor sits on. */
  text(): string {
    return this.lines.join('\n').replace(/\n$/, '');
  }
}

class Clock {
  ms = 1_000_000;
  now = () => this.ms;
  advance(seconds: number) {
    this.ms += seconds * 1000;
  }
}

const reporters: Reporter[] = [];
afterEach(() => {
  // Leave no exit or SIGINT listeners behind.
  for (const r of reporters.splice(0)) r.finish();
});

function live(lang: Lang, opts: Partial<ReporterOptions> = {}, columns = 80) {
  const screen = new Screen(columns);
  const clock = new Clock();
  const reporter = createReporter(screen, {
    t: strings(lang),
    lang,
    profiles: ['mobile', 'desktop'],
    baselineRuns: 1,
    impact: false,
    live: true,
    now: clock.now,
    frameMs: 0,
    ...opts,
  });
  reporters.push(reporter);
  const raw = () => (reporter as unknown as {frame(): string[]}).frame();
  const frame = () => raw().map(l => l.replace(/\x1b\[[0-9;]*m/g, ''));
  return {screen, clock, reporter, frame, raw};
}

/** A step as drawn at 80 columns: mark, device in its column, what it does, time on the right. */
function row(mark: string, who: string, whoWidth: number, label: string, time: string): string {
  return `  ${mark} ${who.padEnd(whoWidth)}${label.padEnd(Math.min(56, 79 - 4 - whoWidth - 10))}${time.padStart(10)}`;
}
/** Half columns of the bar drawn in red (done): ━ is two, ╸ one. */
const doneHalves = (line: string) => {
  const m = /\x1b\[38;2;222;72;81m(━*)(╸?)\x1b\[39m/.exec(line);
  return m ? m[1]!.length * 2 + m[2]!.length : 0;
};

describe('when to animate', () => {
  it('only in a terminal that wants it', () => {
    expect(canAnimate({isTTY: true, write: () => {}}, {})).toBe(true);
    expect(canAnimate({isTTY: false, write: () => {}}, {})).toBe(false);
    expect(canAnimate({write: () => {}}, {})).toBe(false);
    expect(canAnimate({isTTY: true, write: () => {}}, {TERM: 'dumb'})).toBe(false);
    expect(canAnimate({isTTY: true, write: () => {}}, {NO_COLOR: ''})).toBe(false);
    expect(canAnimate({isTTY: true, write: () => {}}, {CI: 'true'})).toBe(false);
  });
});

describe('plain progress (CI, pipes, logs)', () => {
  const run = (profiles: ReporterOptions['profiles'], events: [ProgressEvent, number][]) => {
    let out = '';
    const r = createReporter({write: s => (out += s)}, {t: strings('en'), lang: 'en', profiles, baselineRuns: 1, impact: true, live: false});
    r.intro('https://example.com/');
    // runPages says which page comes next even when there is only one.
    r.page(0, 'https://example.com/');
    for (const [e, p] of events) r.gambit(e, p);
    r.step(strings('en').cli.live.pdf, strings('en').cli.makingPdf);
    r.finish();
    r.fail();
    return out;
  };

  it('prints the same lines as before, with no escape codes', () => {
    const one = run(
      ['mobile'],
      [
        [{type: 'baseline', run: 1, of: 1}, 0],
        [{type: 'analysed'}, 0],
        [{type: 'impact-plan', pieces: 2, runs: 2}, 0],
        [{type: 'impact', piece: 'Klaviyo', index: 1, of: 2, run: 1, runsPerPiece: 1}, 0],
      ],
    );
    expect(one).toBe(
      [
        'Analysing https://example.com/ on mobile',
        'Loading the store with Lighthouse...',
        'Attributing requests and processor time...',
        'Impact: blocking 2 apps and tags one by one (2 Lighthouse runs, about 1 min). Use --impact-top to test fewer.',
        '  [1/2] without Klaviyo',
        'Making the PDF...',
        '',
      ].join('\n'),
    );
    const two = run(
      ['mobile', 'desktop'],
      [
        [{type: 'baseline', run: 1, of: 1}, 0],
        [{type: 'impact', piece: 'Klaviyo', index: 1, of: 2, run: 1, runsPerPiece: 1}, 1],
      ],
    );
    expect(two).toContain('Analysing https://example.com/ on mobile and desktop\n');
    expect(two).toContain('[mobile] Loading the store with Lighthouse...\n');
    expect(two).toContain('[desktop] [1/2] without Klaviyo\n');
    expect(two).not.toContain('\x1b');
  });
});

describe('live progress', () => {
  it('opens with the logo, the store and the devices', () => {
    const {screen, reporter} = live('es');
    reporter.intro('https://www.example.com/collections/all/');
    const lines = screen.text().split('\n');
    expect(lines).toHaveLength(5);
    expect(lines[0]).toBe('');
    expect(lines[1]).toMatch(/^ {2}█▄ {2}▄█▄ {2}▄█ {2}▄▀▀▀▀ .* {3}example\.com\/collections\/all$/);
    expect(lines[2]).toMatch(/ {3}móvil y escritorio$/);
    expect(lines[4]).toBe('');
    // Too narrow for the logo: the plain line.
    const small = live('en', {profiles: ['mobile']}, 40);
    small.reporter.intro('https://example.com/');
    expect(small.screen.text()).toBe('Analysing https://example.com/ on mobile');
  });

  it('shows the running step with its device and time, and a bar, then a tick', () => {
    const {screen, clock, reporter, raw} = live('es');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    expect(screen.cursorHidden).toBe(true);
    clock.advance(12);
    reporter.gambit({type: 'analysed'}, 0);
    const lines = screen.text().split('\n');
    expect(lines[0]).toBe(row('✓', 'Móvil', 13, 'Tienda cargada con Lighthouse', '12 s'));
    // Half the runs done; the bar stays until the desktop run starts.
    expect(lines[1]).toBe(`  ${'━'.repeat(40)}  50 %  quedan unos 20 s`);
    expect(doneHalves(raw()[0]!)).toBe(40);
    expect(lines).toHaveLength(2);
  });

  it('estimates the time left from the runs already done', () => {
    const {clock, reporter, frame, raw} = live('es');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    expect(frame()[0]).toBe(row(frame()[0]![2]!, 'Móvil', 13, 'Cargando la tienda con Lighthouse', '0 s'));
    // No run has finished: a share of the bar, but no time left yet.
    expect(frame()[1]).toBe('');
    expect(frame()[2]).toMatch(/^ {2}━+ {2}0\s%$/);
    clock.advance(50);
    reporter.gambit({type: 'analysed'}, 0);
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 1);
    clock.advance(20);
    const [step, , bar] = frame();
    expect(step).toMatch(/^ {2}. Escritorio {3}Cargando la tienda con Lighthouse +20 s$/);
    // One run of two done, the second at 20 of the 50 s the first took.
    expect(bar).toMatch(/ {2}70\s% {2}quedan unos 30 s$/);
    expect(doneHalves(raw()[2]!)).toBe(Math.round(0.7 * 40 * 2));
  });

  it('leaves only the finished steps on screen and gives the cursor back', () => {
    const {screen, clock, reporter} = live('en');
    reporter.note('Something to say first');
    for (const profile of [0, 1]) {
      reporter.gambit({type: 'baseline', run: 1, of: 1}, profile);
      clock.advance(30 + profile * 10);
      if (profile === 0) reporter.gambit({type: 'analysed'}, profile);
    }
    reporter.finish();
    expect(screen.text()).toBe(
      ['Something to say first', row('✓', 'Mobile', 10, 'Store loaded with Lighthouse', '30 s'), row('✓', 'Desktop', 10, 'Store loaded with Lighthouse', '40 s')].join('\n'),
    );
    expect(screen.cursorHidden).toBe(false);
    reporter.finish(); // twice is harmless
    expect(screen.cursorHidden).toBe(false);
  });

  it('marks a failed step with a cross', () => {
    const {screen, clock, reporter} = live('en', {profiles: ['mobile']});
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    clock.advance(65);
    reporter.fail();
    expect(screen.text()).toBe(row('✗', '', 0, 'Loading the store with Lighthouse', '1 min 5 s'));
    expect(screen.cursorHidden).toBe(false);
  });

  it('counts the --impact runs once the plan is known', () => {
    const {screen, clock, reporter, frame} = live('en', {impact: true, baselineRuns: 1});
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    // How many apps will be tested is not known yet: no bar.
    expect(frame()).toHaveLength(1);
    clock.advance(40);
    reporter.gambit({type: 'analysed'}, 0);
    reporter.gambit({type: 'impact-plan', pieces: 4, runs: 4}, 0);
    // The plan, under the steps and over as many lines as it needs.
    const plan = screen.text().split('\n').filter(l => l.startsWith('    '));
    expect(plan[0]).toMatch(/^ {4}Mobile: Impact: blocking 4 apps and tags one by one \(4 Lighthouse runs,/);
    expect(plan.join(' ').replace(/ +/g, ' ')).toContain('about 2 min). Use --impact-top to test fewer.');
    for (const line of plan) expect([...line].length).toBeLessThanOrEqual(79);
    reporter.gambit({type: 'impact', piece: 'Klaviyo', index: 1, of: 4, run: 1, runsPerPiece: 1}, 0);
    expect(frame()[0]).toMatch(/^ {2}. Mobile {4}Measuring without Klaviyo \(1 of 4\) +0 s$/);
    // 1 of 10 runs: 2 baselines and 4 + 4 impact runs (desktop assumed like mobile).
    expect(frame()[2]).toMatch(/ {2}10% {2}about 6 min left$/);
    reporter.finish();
  });

  it('shows no bar for the PDF', () => {
    const {screen, clock, reporter, frame} = live('es', {profiles: ['mobile']});
    reporter.step(strings('es').cli.live.pdf, strings('es').cli.makingPdf);
    expect(frame()).toEqual([expect.stringMatching(/^ {2}. Generando el PDF +0 s$/)]);
    clock.advance(3);
    reporter.finish();
    expect(screen.text()).toBe(row('✓', '', 0, 'PDF listo', '3 s'));
  });

  it('starts a step of no device where the device goes, with its time in line, and never says 0 s', () => {
    const {screen, clock, reporter} = live('es');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 1);
    clock.advance(40);
    reporter.finish();
    reporter.step(strings('es').cli.live.pdf, strings('es').cli.makingPdf);
    clock.advance(0.8);
    reporter.finish();
    const [desktop, pdf] = screen.text().split('\n');
    expect(desktop).toBe(row('✓', 'Escritorio', 13, 'Tienda cargada con Lighthouse', '40 s'));
    expect(pdf).toBe(`  ✓ ${'PDF listo'.padEnd(13 + 52)}${'1 s'.padStart(10)}`);
  });

  it('never draws a line wider than the terminal', () => {
    const {clock, reporter, frame} = live('es', {impact: true, baselineRuns: 3}, 40);
    reporter.gambit({type: 'impact-plan', pieces: 1, runs: 3}, 0);
    reporter.gambit({type: 'impact', piece: 'Rebuy Personalization Engine and Smart Cart', index: 7, of: 12, run: 2, runsPerPiece: 3}, 1);
    clock.advance(75);
    for (const line of frame()) expect([...line].length).toBeLessThanOrEqual(39);
    expect(frame()[0]).toContain('…');
    // Narrower still: one line per step, cut to fit.
    const tiny = live('es', {}, 30);
    tiny.reporter.gambit({type: 'baseline', run: 1, of: 1}, 1);
    expect(tiny.frame()[0]).toMatch(/^ {2}. Escritorio · Cargan… {2}0 s$/);
  });

  it('speaks of the app alone with --app and no --impact', () => {
    let out = '';
    const r = createReporter({write: s => (out += s)}, {t: strings('en'), lang: 'en', profiles: ['mobile'], baselineRuns: 3, impact: true, appOnly: true, live: false});
    r.gambit({type: 'impact-plan', pieces: 1, runs: 3}, 0);
    r.gambit({type: 'impact-plan', pieces: 0, runs: 0}, 0);
    expect(out).toBe('Built for Shopify: measuring again without the app (3 Lighthouse runs, about 2 min).\nBuilt for Shopify: the app is not on this page.\n');
    expect(strings('es').cli.appPlan(1, 1)).toBe('Built for Shopify: midiendo otra vez sin la app (1 medición de Lighthouse, unos 1 min).');
  });

  it('removes its exit and Ctrl+C listeners when done', () => {
    const before = [process.listenerCount('exit'), process.listenerCount('SIGINT')];
    const {reporter} = live('en');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    expect(process.listenerCount('SIGINT')).toBe(before[1]! + 1);
    reporter.finish();
    expect([process.listenerCount('exit'), process.listenerCount('SIGINT')]).toEqual(before);
  });
});

describe('several pages', () => {
  const totalRuns = (r: Reporter) => (r as unknown as {totalRuns(): number | undefined}).totalRuns();

  it('names each page, shows its path under it and leaves out one it cannot find', () => {
    const {screen, clock, reporter, frame} = live('en', {profiles: ['mobile'], pages: ['Home', 'Collection', 'Product']});
    reporter.intro('https://www.example.com/');
    const intro = screen.text().split('\n');
    expect(intro[1]).toMatch(/ {3}example\.com$/);
    expect(intro[2]).toMatch(/ {3}3 pages, mobile$/);
    reporter.page(0, 'https://www.example.com/');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    clock.advance(40);
    reporter.gambit({type: 'analysed'}, 0);
    reporter.page(1, 'https://www.example.com/collections/coffee');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 1);
    clock.advance(10);
    const [step, path, , bar] = frame();
    expect(step).toBe(row(step![2]!, 'Collection', 13, 'Loading the page with Lighthouse', '10 s'));
    expect(path).toBe(`${' '.repeat(17)}/collections/coffee`);
    // One run of three done, the second at 10 of the 40 s the first took.
    expect(bar).toMatch(/ {2}41% {2}about 1 min left$/);
    clock.advance(30);
    reporter.gambit({type: 'analysed'}, 1);
    reporter.missing(2);
    expect(totalRuns(reporter)).toBe(2);
    reporter.finish();
    expect(screen.text().split('\n').slice(5)).toEqual([
      row('✓', 'Home', 13, 'Page loaded with Lighthouse', '40 s'),
      row('✓', 'Collection', 13, 'Page loaded with Lighthouse', '40 s'),
      `${' '.repeat(17)}/collections/coffee`,
      '  ! Product: none of the pages measured links to one, so it is left out.',
    ]);
  });

  it('marks a page it could not measure, leaves out its runs and goes on', () => {
    const {screen, clock, reporter} = live('es', {pages: ['Inicio', 'Colección']});
    reporter.page(0, 'https://example.com/');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    clock.advance(5);
    reporter.failed(0, 'Lighthouse could not load the page: ERRORED_DOCUMENT_REQUEST 404');
    expect(totalRuns(reporter)).toBe(2);
    reporter.page(1, 'https://example.com/collections/cafe');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 2);
    clock.advance(30);
    reporter.gambit({type: 'analysed'}, 2);
    reporter.finish();
    const lines = screen.text().split('\n');
    expect(lines[0]).toBe(row('✗', 'Inicio · Móvil', 25, 'Cargando la página con Lighthouse', '5 s'));
    expect(lines.slice(1, 3).join(' ')).toMatch(/^ {4}Inicio no se pudo medir y queda fuera: Lighthouse could not load the page:/);
    expect(lines).toContain(row('✓', 'Colección · Móvil', 25, 'Página cargada con Lighthouse', '30 s'));
    expect(lines).toContain(`${' '.repeat(29)}/collections/cafe`);
  });

  it('never draws a line wider than a narrow terminal', () => {
    const {clock, reporter, frame} = live('es', {pages: ['Inicio', 'Producto']}, 40);
    reporter.page(1, `https://example.com/products/${'taza-'.repeat(20)}`);
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 3);
    clock.advance(75);
    for (const line of frame()) expect([...line].length).toBeLessThanOrEqual(39);
  });

  it('prints a line per page outside a terminal', () => {
    let out = '';
    const r = createReporter({write: s => (out += s)}, {t: strings('en'), lang: 'en', profiles: ['mobile', 'desktop'], pages: ['Home', 'Product'], baselineRuns: 1, impact: false, live: false});
    r.intro('https://www.example.com/');
    r.page(0, 'https://www.example.com/');
    r.gambit({type: 'baseline', run: 1, of: 1}, 1);
    r.failed(0, 'Lighthouse could not load the page');
    r.missing(1);
    expect(out).toBe(
      [
        'Analysing 2 pages of example.com on mobile and desktop',
        'Home: https://www.example.com/',
        '[Home, desktop] Loading the store with Lighthouse...',
        'Home could not be measured and is left out: Lighthouse could not load the page',
        'Product: none of the pages measured links to one, so it is left out.',
        '',
      ].join('\n'),
    );
  });
});

describe('links and times', () => {
  it('links a saved file so the terminal can open it', () => {
    const file = join(tmpdir(), 'gambit-example.com.html');
    expect(fileLink(file)).toBe(`\x1b]8;;${pathToFileURL(file).href}\x1b\\${file}\x1b]8;;\x1b\\`);
    expect(pathToFileURL(file).href).toMatch(/^file:\/\/\/.*gambit-example\.com\.html$/);
  });

  it('reads as seconds, then minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('0 s');
    expect(formatElapsed(59_999)).toBe('59 s');
    expect(formatElapsed(65_000)).toBe('1 min 5 s');
  });

  it('rounds the time left so it does not flicker', () => {
    expect(formatLeft(-5_000)).toBe('10 s');
    expect(formatLeft(31_000)).toBe('40 s');
    expect(formatLeft(54_000)).toBe('60 s');
    expect(formatLeft(80_000)).toBe('1 min');
    expect(formatLeft(330_000)).toBe('6 min');
  });
});
