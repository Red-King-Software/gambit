/**
 * Gambit's programmatic API: analyse a store and get a Report.
 */
import {createRequire} from 'node:module';
import {analyze} from './analyze.js';
import {findApp} from './app-check.js';
import {baselineSpread, estimate, impactCandidates, summarize, type RunSummary} from './impact.js';
import {runLighthouse, type RunData, type RunOptions} from './lighthouse.js';
import {findPage, keptParams, normalizeStoreUrl, planPages, withParams, type MeasuredPage, type PageKind} from './pages.js';
import type {AppOnPage, FormFactor, ImpactResult, Piece, Report} from './types.js';

export {normalizeStoreUrl};

const require = createRequire(import.meta.url);
export const VERSION: string = (require('../package.json') as {version: string}).version;

export interface GambitOptions extends RunOptions {
  lang?: 'en' | 'es';
  /** Measure again with each app blocked. */
  impact?: boolean;
  /**
   * Lighthouse runs per measurement: the page, and with impact each blocked app. The report comes
   * from the median run and keeps the score of each run.
   */
  runs?: number;
  /** Only test the N heaviest pieces in the impact pass. */
  impactTop?: number;
  /**
   * Also measure with this app blocked, on its own, whatever `impact` and `impactTop` say: the apps
   * and tags whose name or id match it (src/app-check.ts), blocked together.
   */
  app?: string;
  onProgress?: (event: ProgressEvent) => void;
}

export type ProgressEvent =
  | {type: 'baseline'; run: number; of: number}
  | {type: 'analysed'}
  | {type: 'impact-plan'; pieces: number; runs: number}
  | {type: 'impact'; piece: string; index: number; of: number; run: number; runsPerPiece: number};

export async function runGambit(input: string, options: GambitOptions = {}): Promise<Report> {
  return (await measurePage(input, options)).report;
}

/** `runGambit`, plus the HTML of the page as loaded, where `runPages` looks for the next pages. */
export async function measurePage(input: string, options: GambitOptions = {}): Promise<{report: Report; html: string}> {
  const url = normalizeStoreUrl(input);
  const runs = Math.max(1, Math.floor(options.runs ?? 1));
  const progress = options.onProgress ?? (() => {});

  const baseline: RunData[] = [];
  for (let i = 0; i < runs; i++) {
    progress({type: 'baseline', run: i + 1, of: runs});
    baseline.push(await runLighthouse(url, options));
  }
  // With several runs, attribute and report the median one (by main-thread time).
  const first = [...baseline].sort((a, b) => a.totalMainThreadMs - b.totalMainThreadMs)[Math.floor(baseline.length / 2)]!;
  const analysis = analyze(first);
  progress({type: 'analysed'});

  const warnings: string[] = [...first.warnings];
  if (!first.html) warnings.push('no-html');
  if (!analysis.facts.isShopify) warnings.push('not-shopify');
  else if (analysis.facts.headless) warnings.push('headless');

  // --impact tests each candidate; --app tests the app it names, once, even if it is light. Several
  // pieces that match the app are blocked together, as one test.
  let impact: Report['impact'];
  let app: AppOnPage | undefined;
  if (options.impact || options.app) {
    const summaries: RunSummary[] = baseline.map(summarize);
    const candidates = options.impact ? impactCandidates(analysis.pieces, options.impactTop) : [];
    const matched = options.app ? findApp(analysis.pieces, options.app) : [];
    const alone = matched.length === 1 ? matched[0]! : undefined;
    if (alone && !candidates.includes(alone)) candidates.push(alone);
    const tests: {name: string; patterns: string[]; piece?: Piece}[] = candidates.map(p => ({name: p.name, patterns: p.blockPatterns, piece: p}));
    if (matched.length > 1) tests.push({name: matched.map(p => p.name).join(' + '), patterns: [...new Set(matched.flatMap(p => p.blockPatterns))]});
    progress({type: 'impact-plan', pieces: tests.length, runs: tests.length * runs});
    let together: ImpactResult | undefined;
    for (const [index, test] of tests.entries()) {
      const blocked: RunSummary[] = [];
      for (let r = 0; r < runs; r++) {
        progress({type: 'impact', piece: test.name, index: index + 1, of: tests.length, run: r + 1, runsPerPiece: runs});
        blocked.push(summarize(await runLighthouse(url, {...options, blockedUrlPatterns: test.patterns})));
      }
      const result = estimate(summaries, blocked, test.patterns);
      if (test.piece) test.piece.impact = result;
      else together = result;
    }
    if (options.impact || alone) impact = {runs, baseline: baselineSpread(summaries)};
    if (options.app) {
      const result = alone?.impact ?? together;
      app = {query: options.app, pieces: matched.map(p => ({id: p.id, name: p.name})), ...(result ? {impact: result} : {})};
    }
  }

  const report: Report = {
    tool: {name: 'gambit', version: VERSION, lighthouseVersion: first.lighthouseVersion},
    url,
    finalUrl: first.finalUrl,
    fetchTime: first.fetchTime,
    lang: options.lang ?? 'en',
    formFactor: first.formFactor,
    facts: {
      ...analysis.facts,
      appBlocks: analysis.facts.appBlocks.map(b => ({handle: b.handle, block: b.block})),
    },
    metrics: first.metrics,
    totals: analysis.totals,
    verdict: analysis.verdict,
    pieces: analysis.pieces,
    leftovers: analysis.leftovers,
    themeAndMedia: analysis.themeAndMedia,
    impact,
    ...(baseline.length > 1 ? {scores: baseline.map(r => r.metrics.performanceScore)} : {}),
    ...(app ? {app} : {}),
    warnings,
  };
  return {report, html: first.html};
}

export interface PagesOptions extends Omit<GambitOptions, 'formFactor' | 'onProgress'> {
  /** Devices to measure each page on, in order (default: mobile). */
  formFactors?: FormFactor[];
  /** Find a collection and a product page from the first address. */
  discover?: boolean;
  /** Each event of each measurement: number `measurement` is page × devices + device. */
  onProgress?: (event: ProgressEvent, measurement: number) => void;
  onPage?: (event: PageEvent) => void;
}

export type PageEvent =
  /** About to measure page number `index` (of the plan) at `url`. */
  | {type: 'page'; index: number; url: string}
  /** No link to a page of this kind on the pages measured: it is skipped. */
  | {type: 'missing'; index: number; kind: PageKind}
  /** Lighthouse could not measure it: the other pages go on. */
  | {type: 'failed'; index: number; url: string; error: Error};

/**
 * Measures several pages of one store, each on every device asked for. A page that cannot be
 * found or measured is skipped and the others go on; with one page, or when none can be
 * measured, the error is thrown as `runGambit` would.
 */
export async function runPages(inputs: string[], options: PagesOptions = {}): Promise<Report[]> {
  const plan = planPages(inputs, options.discover ?? false);
  const formFactors = options.formFactors?.length ? options.formFactors : (['mobile'] as FormFactor[]);
  const onPage = options.onPage ?? (() => {});
  const reports: Report[] = [];
  const measured: MeasuredPage[] = [];
  const taken = new Set(plan.flatMap(p => (p.url ? [p.url] : [])));
  // Pages found on the store keep the theme preview of the address given (`preview_theme_id`).
  const kept = keptParams(plan[0]?.url ?? '');
  let firstError: Error | undefined;

  for (const [index, page] of plan.entries()) {
    const found = page.url ?? findPage(page.kind, measured, taken);
    if (!found) {
      onPage({type: 'missing', index, kind: page.kind});
      continue;
    }
    const url = page.url ?? withParams(found, kept);
    taken.add(found).add(url);
    onPage({type: 'page', index, url});
    for (const [device, formFactor] of formFactors.entries()) {
      try {
        const {report, html} = await measurePage(url, {...options, formFactor, onProgress: e => options.onProgress?.(e, index * formFactors.length + device)});
        reports.push(report);
        if (device === 0) measured.push({html, finalUrl: report.finalUrl, shopify: !report.warnings.includes('not-shopify')});
      } catch (error) {
        if (plan.length === 1) throw error;
        firstError ??= error as Error;
        onPage({type: 'failed', index, url, error: error as Error});
        break;
      }
    }
  }
  if (!reports.length) throw firstError ?? new Error('No page could be measured');
  return reports;
}
