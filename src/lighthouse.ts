/**
 * Runs Lighthouse (mobile profile, or desktop on request) and pulls out what Gambit needs:
 * network requests, main-thread time by URL, inline script positions and the HTML.
 */
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import {LCPNetworkRecord} from 'lighthouse/core/computed/lcp-network-record.js';
import {MainThreadTasks} from 'lighthouse/core/computed/main-thread-tasks.js';
import {NetworkRecords} from 'lighthouse/core/computed/network-records.js';
import {ProcessedNavigation} from 'lighthouse/core/computed/processed-navigation.js';
import {getAttributableURLForTask, getJavaScriptURLs} from 'lighthouse/core/lib/tracehouse/task-summary.js';
import type {LcpInput} from './media.js';
import type {FormFactor, Metrics, NetRecord} from './types.js';

export interface RunOptions {
  chromePath?: string;
  chromeFlags?: string[];
  blockedUrlPatterns?: string[];
  /** Lighthouse profile; mobile by default. */
  formFactor?: FormFactor;
}

/** Main-thread time inside the HTML document, at a position (inline scripts). */
export interface InlineSlice {
  /** 1-based line and column of the script code in the document. */
  line: number;
  column: number;
  ms: number;
}

export interface RunData {
  requestedUrl: string;
  finalUrl: string;
  documentUrl: string;
  fetchTime: string;
  lighthouseVersion: string;
  /** The profile Lighthouse actually used. */
  formFactor: FormFactor;
  html: string;
  records: NetRecord[];
  /** Main-thread time by URL, already multiplied by the CPU slowdown Lighthouse simulates. */
  mainThreadByUrl: Map<string, number>;
  inline: InlineSlice[];
  /** The Largest Contentful Paint element, if Lighthouse found one. */
  lcp?: LcpInput;
  totalMainThreadMs: number;
  metrics: Metrics;
  warnings: string[];
}

interface TaskLike {
  selfTime: number;
  attributableURLs: string[];
  group: {id: string};
  event: {name: string; args?: {data?: {url?: string; lineNumber?: number; columnNumber?: number}}};
  parent?: TaskLike;
}

const LIGHTHOUSE_EVAL = '_lighthouse-eval.js';

/**
 * The only audits Gambit reads: the five metrics, which carry the whole performance score, the LCP
 * breakdown (the label of the largest element) and `charset`, which makes Lighthouse keep the HTML
 * of the page (MainDocumentContent). Lighthouse skips the gatherers that no other audit needs, so
 * a run is faster. The performance score does not change: other audits carry no weight in it.
 */
export const AUDITS = [
  'first-contentful-paint',
  'largest-contentful-paint',
  'total-blocking-time',
  'cumulative-layout-shift',
  'speed-index',
  'lcp-breakdown-insight',
  'charset',
];

function numeric(lhr: {audits: Record<string, {numericValue?: number} | undefined>}, id: string): number | null {
  const v = lhr.audits[id]?.numericValue;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Lighthouse prints source-map warnings straight to the console; keep the terminal clean. */
async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const original = {log: console.log, warn: console.warn, error: console.error};
  const noisy = (args: unknown[]) => typeof args[0] === 'string' && /mapping for|source ?map|\.map\b/i.test(args[0]);
  console.log = (...a: unknown[]) => (noisy(a) ? undefined : original.log(...a));
  console.warn = (...a: unknown[]) => (noisy(a) ? undefined : original.warn(...a));
  console.error = (...a: unknown[]) => (noisy(a) ? undefined : original.error(...a));
  try {
    return await fn();
  } finally {
    Object.assign(console, original);
  }
}

export async function runLighthouse(url: string, options: RunOptions = {}): Promise<RunData> {
  const chrome = await chromeLauncher.launch({
    chromePath: options.chromePath,
    chromeFlags: ['--headless=new', '--no-first-run', '--disable-extensions', ...(options.chromeFlags ?? [])],
  });
  try {
    const result = await quietly(() =>
      lighthouse(url, {
        port: chrome.port,
        logLevel: 'error',
        output: 'json',
        onlyAudits: AUDITS,
        // Only the report of Lighthouse shows it, and it takes more than a second.
        disableFullPageScreenshot: true,
        blockedUrlPatterns: options.blockedUrlPatterns,
      }, options.formFactor === 'desktop' ? desktopConfig : undefined),
    );
    if (!result) throw new Error('Lighthouse returned no result.');
    const {lhr, artifacts} = result;
    if (lhr.runtimeError) {
      throw new Error(`Lighthouse could not load the page: ${lhr.runtimeError.code} ${lhr.runtimeError.message}`);
    }

    const context = {computedCache: new Map(), settings: lhr.configSettings} as never;
    const tasks = (await MainThreadTasks.request(artifacts.Trace, context)) as unknown as TaskLike[];
    const networkRecords = await NetworkRecords.request(artifacts.DevtoolsLog, context);
    const jsUrls = getJavaScriptURLs(networkRecords);
    const settings = lhr.configSettings;
    const multiplier = settings.throttlingMethod === 'simulate' ? (settings.throttling?.cpuSlowdownMultiplier ?? 1) : 1;
    const documentUrl = artifacts.URL?.mainDocumentUrl ?? lhr.finalDisplayedUrl;

    const mainThreadByUrl = new Map<string, number>();
    const inline: InlineSlice[] = [];
    let total = 0;
    for (const task of tasks) {
      if (task.attributableURLs.includes(LIGHTHOUSE_EVAL)) continue;
      const attributed = getAttributableURLForTask(task as never, jsUrls);
      const ms = task.selfTime * multiplier;
      if (!ms) continue;
      total += ms;
      if (attributed === documentUrl) {
        const position = inlinePosition(task, documentUrl);
        if (position) {
          inline.push({...position, ms});
          continue;
        }
      }
      mainThreadByUrl.set(attributed, (mainThreadByUrl.get(attributed) ?? 0) + ms);
    }

    const records: NetRecord[] = networkRecords
      .filter(r => !r.url.startsWith('data:'))
      .map(r => ({
        url: r.url,
        resourceType: r.resourceType ?? 'Other',
        statusCode: r.statusCode,
        failed: Boolean(r.failed),
        transferSize: r.transferSize ?? 0,
        initiatorUrl: r.initiatorRequest?.url ?? initiatorFromStack(r.initiator),
        frameId: r.frameId,
        target: r.sessionTargetType,
      }));

    const lcp = await largestPaint(artifacts, context, lhr.audits['lcp-breakdown-insight']?.details);
    const score = lhr.categories.performance?.score;
    return {
      requestedUrl: lhr.requestedUrl ?? url,
      finalUrl: lhr.finalDisplayedUrl,
      documentUrl,
      fetchTime: lhr.fetchTime,
      lighthouseVersion: lhr.lighthouseVersion,
      formFactor: lhr.configSettings.formFactor === 'desktop' ? 'desktop' : 'mobile',
      html: (artifacts as {MainDocumentContent?: string}).MainDocumentContent ?? '',
      records,
      mainThreadByUrl,
      inline,
      ...(lcp ? {lcp} : {}),
      totalMainThreadMs: total,
      metrics: {
        performanceScore: typeof score === 'number' ? Math.round(score * 100) : null,
        fcp: numeric(lhr, 'first-contentful-paint'),
        lcp: numeric(lhr, 'largest-contentful-paint'),
        tbt: numeric(lhr, 'total-blocking-time'),
        cls: numeric(lhr, 'cumulative-layout-shift'),
        speedIndex: numeric(lhr, 'speed-index'),
      },
      warnings: (lhr.runWarnings ?? []).map(String),
    };
  } finally {
    await chrome.kill();
  }
}

/**
 * The element Chrome painted as the Largest Contentful Paint: image or text (from the trace), the
 * image it loaded (Lighthouse matches the paint to its request) and a short label (from the LCP
 * breakdown insight). Undefined when the trace has no LCP.
 */
async function largestPaint(artifacts: {Trace: unknown; DevtoolsLog: unknown}, context: never, details: unknown): Promise<LcpInput | undefined> {
  try {
    const navigation = (await ProcessedNavigation.request(artifacts.Trace as never, context)) as unknown as {
      largestContentfulPaintEvt?: {args?: {data?: {type?: string}}};
    };
    const event = navigation.largestContentfulPaintEvt;
    if (!event) return undefined;
    const record = (await LCPNetworkRecord.request({trace: artifacts.Trace, devtoolsLog: artifacts.DevtoolsLog} as never, context).catch(() => undefined)) as
      | {url?: string}
      | undefined;
    const type = event.args?.data?.type;
    const label = lcpLabel(details);
    return {
      type: type === 'text' || (type !== 'image' && !record?.url) ? 'text' : 'image',
      ...(record?.url ? {url: record.url} : {}),
      ...(label ? {label} : {}),
    };
  } catch {
    return undefined;
  }
}

/** The node label of the LCP element, from the details of `lcp-breakdown-insight`. */
function lcpLabel(details: unknown): string | undefined {
  const items = (details as {items?: {type?: string; nodeLabel?: string}[]} | undefined)?.items ?? [];
  const label = items.find(i => i?.type === 'node')?.nodeLabel?.replace(/\s+/g, ' ').trim();
  return label || undefined;
}

/** Position of the inline script a task belongs to, from the nearest event that has one. */
function inlinePosition(task: TaskLike, documentUrl: string): {line: number; column: number} | undefined {
  for (let node: TaskLike | undefined = task; node; node = node.parent) {
    const data = node.event?.args?.data;
    if (data?.url === documentUrl && typeof data.lineNumber === 'number' && data.lineNumber > 0) {
      return {line: data.lineNumber, column: data.columnNumber ?? 1};
    }
  }
  return undefined;
}

/** Scripts inserted by other scripts carry the parent's URL in the initiator stack. */
function initiatorFromStack(initiator: unknown): string | undefined {
  const stack = (initiator as {stack?: {callFrames?: {url?: string}[]; parent?: unknown}} | undefined)?.stack;
  for (let s: typeof stack | undefined = stack; s; s = s.parent as typeof stack) {
    const url = s.callFrames?.find(f => f.url)?.url;
    if (url) return url;
  }
  return undefined;
}
