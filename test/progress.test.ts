import {afterEach, describe, expect, it} from 'vitest';
import type {ProgressEvent} from '../src/gambit.js';
import {strings, type Lang} from '../src/i18n.js';
import {canAnimate, createReporter, formatElapsed, formatLeft, type Reporter, type ReporterOptions} from '../src/progress.js';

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
  const frame = () => (reporter as unknown as {frame(): string[]}).frame().map(l => l.replace(/\x1b\[[0-9;]*m/g, ''));
  return {screen, clock, reporter, frame};
}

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
    r.note('Analysing https://example.com/ on mobile');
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
    expect(two).toContain('[mobile] Loading the store with Lighthouse...\n');
    expect(two).toContain('[desktop] [1/2] without Klaviyo\n');
    expect(two).not.toContain('\x1b');
  });
});

describe('live progress', () => {
  it('shows the running step with its time and a bar, then a tick', () => {
    const {screen, clock, reporter} = live('es');
    reporter.note('Analizando https://example.com/ en móvil y escritorio');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    expect(screen.cursorHidden).toBe(true);
    clock.advance(12);
    reporter.gambit({type: 'analysed'}, 0);
    const lines = screen.text().split('\n');
    expect(lines.slice(0, 2)).toEqual(['Analizando https://example.com/ en móvil y escritorio', '  ✓ Móvil · Tienda cargada con Lighthouse  12 s']);
    // Half the runs done; the bar stays until the desktop run starts.
    expect(lines[2]).toBe(`    ${'━'.repeat(15)}${'─'.repeat(15)}  50 %  quedan unos 20 s`);
    expect(lines).toHaveLength(3);
  });

  it('estimates the time left from the runs already done', () => {
    const {clock, reporter, frame} = live('es');
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    expect(frame()[0]).toMatch(/^ {2}. Móvil · Cargando la tienda con Lighthouse {2}0 s$/);
    // No run has finished: a share of the bar, but no time left yet.
    expect(frame()[1]).toMatch(/^ {4}━*─+ {2}0\s%$/);
    clock.advance(50);
    reporter.gambit({type: 'analysed'}, 0);
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 1);
    clock.advance(20);
    const [step, bar] = frame();
    expect(step).toMatch(/Escritorio · Cargando la tienda con Lighthouse {2}20 s$/);
    // One run of two done, the second at 20 of the 50 s the first took.
    expect(bar).toMatch(/ {2}70\s% {2}quedan unos 30 s$/);
  });

  it('leaves only the finished steps on screen and gives the cursor back', () => {
    const {screen, clock, reporter} = live('en');
    reporter.note('Analysing https://example.com/ on mobile and desktop');
    for (const profile of [0, 1]) {
      reporter.gambit({type: 'baseline', run: 1, of: 1}, profile);
      clock.advance(30 + profile * 10);
      if (profile === 0) reporter.gambit({type: 'analysed'}, profile);
    }
    reporter.finish();
    expect(screen.text()).toBe(
      ['Analysing https://example.com/ on mobile and desktop', '  ✓ Mobile · Store loaded with Lighthouse  30 s', '  ✓ Desktop · Store loaded with Lighthouse  40 s'].join('\n'),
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
    expect(screen.text()).toBe('  ✗ Loading the store with Lighthouse  1 min 5 s');
    expect(screen.cursorHidden).toBe(false);
  });

  it('counts the --impact runs once the plan is known', () => {
    const {clock, reporter, frame} = live('en', {impact: true, baselineRuns: 1});
    reporter.gambit({type: 'baseline', run: 1, of: 1}, 0);
    // How many apps will be tested is not known yet: no bar.
    expect(frame()).toHaveLength(1);
    clock.advance(40);
    reporter.gambit({type: 'analysed'}, 0);
    reporter.gambit({type: 'impact-plan', pieces: 4, runs: 4}, 0);
    reporter.gambit({type: 'impact', piece: 'Klaviyo', index: 1, of: 4, run: 1, runsPerPiece: 1}, 0);
    expect(frame()[0]).toMatch(/Mobile · Measuring without Klaviyo \(1 of 4\) {2}0 s$/);
    // 1 of 10 runs: 2 baselines and 4 + 4 impact runs (desktop assumed like mobile).
    expect(frame()[1]).toMatch(/ {2}10% {2}about 6 min left$/);
    reporter.finish();
  });

  it('shows no bar for the PDF', () => {
    const {screen, clock, reporter, frame} = live('es', {profiles: ['mobile']});
    reporter.step(strings('es').cli.live.pdf, strings('es').cli.makingPdf);
    expect(frame()).toEqual([expect.stringMatching(/^ {2}. Generando el PDF {2}0 s$/)]);
    clock.advance(3);
    reporter.finish();
    expect(screen.text()).toBe('  ✓ PDF listo  3 s');
  });

  it('never draws a line wider than the terminal', () => {
    const {clock, reporter, frame} = live('es', {impact: true, baselineRuns: 3}, 40);
    reporter.gambit({type: 'impact-plan', pieces: 1, runs: 3}, 0);
    reporter.gambit({type: 'impact', piece: 'Rebuy Personalization Engine and Smart Cart', index: 7, of: 12, run: 2, runsPerPiece: 3}, 1);
    clock.advance(75);
    for (const line of frame()) expect([...line].length).toBeLessThanOrEqual(39);
    expect(frame()[0]).toContain('…');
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

describe('times', () => {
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
