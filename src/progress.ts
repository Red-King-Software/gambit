/**
 * Progress while Gambit works.
 *
 * In a terminal: the Gambit logo with the store, then each step in columns (page and device, what
 * it does, how long it has taken), with a spinner on the one that is running and under it a bar
 * with the share of Lighthouse runs done and the time left. Each finished step stays with a tick;
 * with several pages, the path of each one goes under its first step.
 *
 * Anywhere else (CI, a pipe, a log file, TERM=dumb or NO_COLOR): the plain lines Gambit has always
 * printed, one per step, so scripts and logs see no change.
 */
import {pathToFileURL} from 'node:url';
import type {ProgressEvent} from './gambit.js';
import {formatPercent, type Lang, type Step, type Strings} from './i18n.js';
import {pagePath} from './pages.js';
import {LOGO_WIDTH, logoLines} from './report/logo.js';
import type {FormFactor} from './types.js';

/** Rough time of one Lighthouse run, for the --impact plan shown before it starts. */
export const SECONDS_PER_RUN = 35;

export interface ProgressStream {
  isTTY?: boolean;
  columns?: number;
  write(chunk: string): unknown;
}

export interface ReporterOptions {
  t: Strings;
  lang: Lang;
  /** The profiles that will be measured, in order. */
  profiles: FormFactor[];
  /** Names of the pages that will be measured, in order, when there are several. */
  pages?: string[];
  /** Lighthouse runs per page and profile before any --impact runs: --runs, 1 by default. */
  baselineRuns: number;
  /** Runs with apps blocked follow: --impact or --app. */
  impact: boolean;
  /** --app without --impact: the plan speaks of the app alone. */
  appOnly?: boolean;
  /** Logo, spinner and bar (see `canAnimate`), or plain lines. */
  live: boolean;
  /** Clock in milliseconds. Tests pass their own. */
  now?: () => number;
  /** Time between frames; 0 draws only when something changes (tests). */
  frameMs?: number;
}

export interface Reporter {
  /** What is about to be measured: the logo and the store in a terminal, "Analysing ..." elsewhere. */
  intro(url: string): void;
  /** A line that stays. */
  note(line: string): void;
  /**
   * An event from `runGambit` while it measures number `measurement`: the profile number, or with
   * several pages, page number × profiles + profile number.
   */
  gambit(event: ProgressEvent, measurement: number): void;
  /** Several pages: page number `index` is about to be measured at `url`. */
  page(index: number, url: string): void;
  /** Several pages: no link to page number `index` was found, so it is left out. */
  missing(index: number): void;
  /** Several pages: page number `index` could not be measured and is left out. */
  failed(index: number, message: string): void;
  /** Another step, such as making the PDF. `plain` is the line printed outside a terminal. */
  step(step: Step, plain: string): void;
  /** Ends the step that is running and removes the bar. */
  finish(): void;
  /** Marks the step that is running as failed and removes the bar. */
  fail(): void;
}

/** Whether to draw the logo, the spinner and the bar on `stream`. */
export function canAnimate(stream: ProgressStream, env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(stream.isTTY) && env.TERM !== 'dumb' && !('NO_COLOR' in env) && !env.CI;
}

export function createReporter(stream: ProgressStream, options: ReporterOptions): Reporter {
  return options.live ? new LiveReporter(stream, options) : new PlainReporter(stream, options);
}

/** The line before the runs with apps blocked: the --impact plan, or the --app one. */
function planLine(o: ReporterOptions, e: {pieces: number; runs: number}): string {
  if (o.appOnly) return e.pieces ? o.t.cli.appPlan(e.runs, planMinutes(e.runs)) : o.t.cli.appNotOnPage;
  return o.t.cli.impactPlan(e.pieces, e.runs, planMinutes(e.runs));
}

/** Minutes for the --impact plan line. */
export const planMinutes = (runs: number) => Math.max(1, Math.round((runs * SECONDS_PER_RUN) / 60));

/** A file path that opens the file when clicked, in terminals that support links (OSC 8). */
export function fileLink(path: string): string {
  return `\x1b]8;;${pathToFileURL(path).href}\x1b\\${path}\x1b]8;;\x1b\\`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** The lines Gambit printed before there was a live view, unchanged; a line more per page. */
class PlainReporter implements Reporter {
  constructor(
    private readonly stream: ProgressStream,
    private readonly o: ReporterOptions,
  ) {}

  intro(url: string): void {
    const {t, pages, profiles} = this.o;
    this.note(pages ? t.cli.loadingPages(hostOf(url), pages.length, profiles) : t.cli.loading(url, profiles));
  }

  note(line: string): void {
    this.stream.write(`${line}\n`);
  }

  gambit(e: ProgressEvent, measurement: number): void {
    const t = this.o.t;
    const line =
      e.type === 'baseline'
        ? t.cli.baseline(e.run, e.of)
        : e.type === 'analysed'
          ? t.cli.analysed
          : e.type === 'impact-plan'
            ? planLine(this.o, e)
            : t.cli.impact(e.piece, e.index, e.of, e.run, e.runsPerPiece);
    const {profiles, pages} = this.o;
    const formFactor = profiles[measurement % profiles.length]!;
    const page = pages?.[Math.floor(measurement / profiles.length)];
    const device = profiles.length > 1 ? t.profile[formFactor] : '';
    const who = page ? [page, device].filter(Boolean).join(', ') : device;
    this.note(who ? `[${who}] ${line.trimStart()}` : line);
  }

  page(index: number, url: string): void {
    // With one page, the first line already gave its address.
    const title = this.o.pages?.[index];
    if (title) this.note(this.o.t.cli.pageLine(title, url));
  }

  missing(index: number): void {
    this.note(this.o.t.cli.noPage(this.o.pages?.[index] ?? ''));
  }

  failed(index: number, message: string): void {
    this.note(this.o.t.cli.pageFailed(this.o.pages?.[index] ?? '', message));
  }

  step(_step: Step, plain: string): void {
    this.note(plain);
  }

  finish(): void {}
  fail(): void {}
}

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const SPINNER_MS = 80;
const BAR_MAX = 40;
/** Columns for the time of a step: "10 min 5 s" fits. */
const TIME_WIDTH = 10;
/** Before a run has finished, the bar assumes this long per run: about what one store took here. */
const FIRST_GUESS_MS = 60_000;
/** A running step fills at most this much of its share of the bar, so the bar never waits full. */
const RUN_CAP = 0.95;

const ESC = '\x1b[';
const HIDE_CURSOR = `${ESC}?25l`;
const SHOW_CURSOR = `${ESC}?25h`;
// Same colours as the summary: readable on light and dark terminals; the brand red for the logo.
const color = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return (s: string) => `${ESC}38;2;${r};${g};${b}m${s}${ESC}39m`;
};
const green = color('#2a8e60');
const amber = color('#a7730f');
const red = color('#de4851');
const brand = color('#c8102e');
const bold = (s: string) => `${ESC}1m${s}${ESC}22m`;
const dim = (s: string) => `${ESC}2m${s}${ESC}22m`;
const visible = (s: string) => [...s.replace(/\x1b\[[0-9;]*m/g, '')].length;
const clip = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, Math.max(0, n - 1)).join('')}…` : s);
const padEnd = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - visible(s)));
const padStart = (s: string, n: number) => ' '.repeat(Math.max(0, n - visible(s))) + s;

/** Plain words over lines of at most `width` columns, each after `indent`. */
function wrap(text: string, width: number, indent: string): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    if (current && indent.length + [...`${current} ${word}`].length > width) {
      lines.push(indent + current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(indent + current);
  return lines;
}

/** 8 s, 52 s, 1 min 5 s. */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** Time left, rounded so it does not flicker: 10 s steps under a minute, then whole minutes. */
export function formatLeft(ms: number): string {
  const s = Math.max(0, ms / 1000);
  if (s < 55) return `${Math.max(10, Math.ceil(s / 10) * 10)} s`;
  return `${Math.max(1, Math.round(s / 60))} min`;
}

interface Running {
  step: Step;
  /** The page and the device, when there are several. */
  who: string;
  start: number;
  /** A Lighthouse run: it counts for the bar and the time left. */
  run: boolean;
  /** A line under the step: the path of the page it loads. */
  detail?: string;
}

class LiveReporter implements Reporter {
  private readonly now: () => number;
  private current: Running | undefined;
  private runsDone = 0;
  private readonly runTimes: number[] = [];
  /** Lighthouse runs of --impact for each measurement, once its plan is known. */
  private readonly impactRuns: (number | undefined)[];
  /** Measurements that finished, and those left out with their page. */
  private readonly completed = new Set<number>();
  private readonly skipped = new Set<number>();
  /** The path to show under the next Lighthouse run. */
  private detail: string | undefined;
  /** Columns for the page and device names; none with one page on one device. */
  private readonly whoWidth: number;
  /** Lines of the live area on screen (the step and the bar). */
  private drawn = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private active = false;
  private readonly onExit = () => this.stream.write(SHOW_CURSOR);
  private readonly onSigint = () => {
    this.stop();
    // Chrome launcher listens too, closes Chrome and exits. Without it, exit as Ctrl+C would.
    if (process.listenerCount('SIGINT') === 0) process.exit(130);
  };

  constructor(
    private readonly stream: ProgressStream,
    private readonly o: ReporterOptions,
  ) {
    this.now = o.now ?? Date.now;
    const measurements = this.measurements();
    this.impactRuns = Array.from({length: measurements}, () => undefined);
    const names = Array.from({length: measurements}, (_, i) => this.who(i));
    this.whoWidth = names.some(Boolean) ? Math.max(...names.map(visible)) + 3 : 0;
  }

  private measurements(): number {
    return (this.o.pages?.length ?? 1) * this.o.profiles.length;
  }

  /** Page and device of a measurement: "Product · Mobile", "Mobile", or nothing with one of each. */
  private who(measurement: number): string {
    const {t, profiles, pages} = this.o;
    const device = profiles.length > 1 ? t.profileTitle[profiles[measurement % profiles.length]!] : '';
    const page = pages?.[Math.floor(measurement / profiles.length)];
    return page ? [page, device].filter(Boolean).join(' · ') : device;
  }

  /** The measurements of page number `index`. */
  private ofPage(index: number): number[] {
    const n = this.o.profiles.length;
    return Array.from({length: n}, (_, i) => index * n + i);
  }

  private width(): number {
    return Math.max(20, (this.stream.columns || 80) - 1);
  }

  intro(url: string): void {
    const t = this.o.t;
    const width = this.width();
    const {pages, profiles} = this.o;
    if (width < LOGO_WIDTH) {
      this.print(pages ? t.cli.loadingPages(hostOf(url), pages.length, profiles) : t.cli.loading(url, profiles));
      return;
    }
    let page = url;
    try {
      const u = new URL(url);
      page = hostOf(url) + (pages ? '' : u.pathname.replace(/\/$/, ''));
    } catch {
      /* keep the URL */
    }
    const what = pages ? `${t.pages.count(pages.length)}, ${t.cli.profiles(profiles)}` : t.cli.profiles(profiles);
    const side = [bold(clip(page, Math.max(10, width - LOGO_WIDTH - 3))), dim(what)];
    this.print(['', ...logoLines({crown: brand, word: bold}, side, width), ''].join('\n'));
  }

  note(line: string): void {
    this.print(line);
  }

  gambit(e: ProgressEvent, measurement: number): void {
    const {t} = this.o;
    const who = this.who(measurement);
    const withRun = (step: Step, extra: string): Step => ({running: `${step.running}${extra}`, done: `${step.done}${extra}`});
    if (e.type === 'baseline') {
      this.start(withRun(this.o.pages ? t.cli.live.loadPage : t.cli.live.load, e.of > 1 ? t.cli.live.runOf(e.run, e.of) : ''), who, true);
    } else if (e.type === 'analysed') {
      this.completed.add(measurement);
      this.end(true);
    } else if (e.type === 'impact-plan') {
      this.impactRuns[measurement] = e.runs;
      const plan = planLine(this.o, e);
      this.print(wrap(who ? `${who}: ${plan}` : plan, this.width(), '    ').map(dim).join('\n'));
    } else {
      const extra = e.runsPerPiece > 1 ? t.cli.live.runOf(e.run, e.runsPerPiece) : '';
      this.start(withRun(t.cli.live.impact(e.piece, e.index, e.of), extra), who, true);
    }
  }

  step(step: Step): void {
    this.start(step, '', false);
  }

  page(_index: number, url: string): void {
    const path = pagePath(url);
    this.detail = path === '/' ? undefined : path;
  }

  missing(index: number): void {
    for (const m of this.ofPage(index)) this.skipped.add(m);
    this.print(wrap(this.o.t.cli.noPage(this.o.pages?.[index] ?? ''), this.width() - 2, '    ').map((line, i) => (i ? line : `  ${amber('!')} ${line.slice(4)}`)).join('\n'));
  }

  failed(index: number, message: string): void {
    this.end(false);
    this.detail = undefined;
    for (const m of this.ofPage(index)) if (!this.completed.has(m)) this.skipped.add(m);
    this.print(wrap(this.o.t.cli.pageFailed(this.o.pages?.[index] ?? '', message), this.width(), '    ').map(dim).join('\n'));
  }

  finish(): void {
    this.end(true);
    this.stop();
  }

  fail(): void {
    this.end(false);
    this.stop();
  }

  /** All Lighthouse runs, or undefined while an --impact plan is not known yet. */
  totalRuns(): number | undefined {
    const baseline = (this.measurements() - this.skipped.size) * this.o.baselineRuns;
    if (!this.o.impact) return baseline;
    const known = this.impactRuns.filter((n): n is number => n !== undefined);
    if (!known.length) return undefined;
    // A measurement whose plan is not known yet is assumed to test as many apps as the last one.
    const guess = known[known.length - 1]!;
    return baseline + this.impactRuns.reduce<number>((sum, n, i) => sum + (this.skipped.has(i) && n === undefined ? 0 : (n ?? guess)), 0);
  }

  /**
   * A step in columns: mark, device, what it does, time on the right. A step of no device in
   * particular (the PDF) starts where the device would, and its time lines up with the others.
   */
  private stepLine(mark: string, who: string, label: string, time: string, strong: boolean): string {
    const width = this.width();
    const labelWidth = Math.min(56, width - 4 - this.whoWidth - TIME_WIDTH);
    const b = strong ? bold : (s: string) => s;
    if (labelWidth < 10) {
      // Too narrow for columns: one line, cut to fit.
      const text = clip(`${who ? `${who} · ` : ''}${label}`, width - 4 - 2 - time.length);
      return `  ${mark} ${b(text)}  ${dim(time)}`;
    }
    const whoWidth = who ? this.whoWidth : 0;
    const textWidth = labelWidth + this.whoWidth - whoWidth;
    return `  ${mark} ${b(padEnd(who, whoWidth))}${b(padEnd(clip(label, textWidth), textWidth))}${dim(padStart(time, TIME_WIDTH))}`;
  }

  /** The path of a page, under its step where the step's text starts. */
  private detailLine(detail: string): string {
    const indent = this.whoWidth + 4 + 10 <= this.width() - TIME_WIDTH ? 4 + this.whoWidth : 4;
    return `${' '.repeat(indent)}${dim(clip(detail, this.width() - indent))}`;
  }

  /** The step line, a blank line and the bar line, as they would be drawn now. */
  frame(): string[] {
    const width = this.width();
    const now = this.now();
    const lines: string[] = [];
    if (this.current) {
      const spin = SPINNER[Math.floor(now / SPINNER_MS) % SPINNER.length]!;
      lines.push(this.stepLine(red(spin), this.current.who, this.current.step.running, formatElapsed(now - this.current.start), true));
      if (this.current.detail) lines.push(this.detailLine(this.current.detail));
    }
    const bar = this.bar(now, width);
    if (bar) {
      if (lines.length) lines.push('');
      lines.push(bar);
    }
    return lines;
  }

  private bar(now: number, width: number): string | undefined {
    const total = this.totalRuns();
    const measuring = this.current ? this.current.run : this.runsDone > 0 && total !== undefined && this.runsDone < total;
    if (!total || !measuring) return undefined;
    const average = this.runTimes.length ? this.runTimes.reduce((a, b) => a + b, 0) / this.runTimes.length : undefined;
    const elapsed = this.current?.run ? now - this.current.start : 0;
    const partial = this.current?.run ? Math.min(elapsed / (average ?? FIRST_GUESS_MS), RUN_CAP) : 0;
    const share = Math.min(1, (this.runsDone + partial) / total);
    const percent = formatPercent(Math.floor(share * 100), this.o.lang);
    const left = average === undefined ? '' : this.o.t.cli.live.left(formatLeft((total - this.runsDone) * average - elapsed));
    const cells = Math.max(10, Math.min(BAR_MAX, width - 2 - 2 - visible(percent) - (left ? 2 + visible(left) : 0)));
    // Half a column at a time: ━ is a whole column, ╸ the left half of one.
    const halves = Math.round(share * cells * 2);
    const full = Math.floor(halves / 2);
    const half = halves % 2;
    const done = red(`${'━'.repeat(full)}${half ? '╸' : ''}`);
    return `  ${done}${dim('━'.repeat(cells - full - half))}  ${bold(percent)}${left ? `  ${dim(left)}` : ''}`;
  }

  private start(step: Step, who: string, run: boolean): void {
    this.end(true);
    this.activate();
    const detail = run ? this.detail : undefined;
    if (run) this.detail = undefined;
    this.current = {step, who, start: this.now(), run, detail};
    this.draw();
  }

  /** Ends the running step: a tick and its time, or a cross when it failed. */
  private end(ok: boolean): void {
    const c = this.current;
    if (!c) return;
    const took = this.now() - c.start;
    this.current = undefined;
    if (c.run && ok) {
      this.runsDone++;
      this.runTimes.push(took);
    }
    // A step that took less than a second reads "1 s", not "0 s".
    const line = this.stepLine(ok ? green('✓') : red('✗'), c.who, ok ? c.step.done : c.step.running, formatElapsed(Math.max(took, 1000)), false);
    this.print(c.detail ? `${line}\n${this.detailLine(c.detail)}` : line);
  }

  /** Writes lines that stay above the live area, then draws the live area again. */
  private print(text: string): void {
    const live = this.active ? this.frame() : [];
    this.stream.write(`${this.clearSequence()}${text}\n${live.join('\n')}`);
    this.drawn = live.length;
  }

  private draw(): void {
    const live = this.frame();
    this.stream.write(`${this.clearSequence()}${live.join('\n')}`);
    this.drawn = live.length;
  }

  /** Moves to the first line of the live area and clears it to the end of the screen. */
  private clearSequence(): string {
    if (!this.drawn) return '';
    return `\r${this.drawn > 1 ? `${ESC}${this.drawn - 1}A` : ''}${ESC}J`;
  }

  private activate(): void {
    if (this.active) return;
    this.active = true;
    this.stream.write(HIDE_CURSOR);
    process.on('exit', this.onExit);
    process.on('SIGINT', this.onSigint);
    const frameMs = this.o.frameMs ?? SPINNER_MS;
    if (frameMs > 0) {
      this.timer = setInterval(() => this.draw(), frameMs);
      this.timer.unref();
    }
  }

  /** Removes the live area and gives the cursor back. */
  private stop(): void {
    if (!this.active) return;
    this.active = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.stream.write(`${this.clearSequence()}${SHOW_CURSOR}`);
    this.drawn = 0;
    process.off('exit', this.onExit);
    process.off('SIGINT', this.onSigint);
  }
}
