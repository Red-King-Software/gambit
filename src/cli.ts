#!/usr/bin/env node
/**
 * gambit <store-url> [options]
 * gambit compare <before.json> <after.json> [options]
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {compareReports, readReport} from './compare.js';
import {normalizeStoreUrl, runGambit, VERSION, type ProgressEvent} from './gambit.js';
import {strings, type Lang} from './i18n.js';
import {renderCompareTerminal} from './report/compare-terminal.js';
import {renderHtml} from './report/html.js';
import {renderTerminal, useColor} from './report/terminal.js';
import type {FormFactor} from './types.js';

/** Rough Lighthouse run time, for the impact estimate shown before it starts. */
const SECONDS_PER_RUN = 35;

export function reportBaseName(url: string, formFactor: FormFactor = 'mobile'): string {
  let host = 'store';
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    /* keep default */
  }
  return `gambit-${host.replace(/[^a-z0-9.-]/gi, '_')}${formFactor === 'desktop' ? '-desktop' : ''}`;
}

function compare(paths: string[], values: {lang?: string; json?: boolean; out?: string}): number {
  const lang: Lang = values.lang === 'es' ? 'es' : 'en';
  const t = strings(lang);
  if (paths.length !== 2) {
    console.error(t.compare.usage);
    return 2;
  }
  let comparison;
  try {
    comparison = compareReports(readReport(paths[0]!, lang), readReport(paths[1]!, lang), VERSION);
  } catch (error) {
    console.error(t.cli.failed((error as Error).message));
    return 1;
  }
  const outDir = resolve(values.out ?? process.cwd());
  mkdirSync(outDir, {recursive: true});
  const file = join(outDir, `${reportBaseName(comparison.after.url).replace(/^gambit-/, 'gambit-compare-')}.json`);
  const jsonText = `${JSON.stringify(comparison, null, 2)}\n`;
  writeFileSync(file, jsonText);
  if (values.json) process.stdout.write(jsonText);
  else process.stdout.write(`${renderCompareTerminal(comparison, {color: useColor(process.stdout), lang})}\n`);
  process.stderr.write(`${t.compare.saved(file)}\n`);
  return 0;
}

async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        impact: {type: 'boolean', default: false},
        'impact-top': {type: 'string'},
        runs: {type: 'string'},
        desktop: {type: 'boolean', default: false},
        lang: {type: 'string', default: 'en'},
        out: {type: 'string'},
        json: {type: 'boolean', default: false},
        'no-html': {type: 'boolean', default: false},
        'chrome-path': {type: 'string'},
        help: {type: 'boolean', short: 'h', default: false},
        version: {type: 'boolean', short: 'v', default: false},
      },
    });
  } catch (error) {
    console.error((error as Error).message);
    console.error(strings('en').cli.help);
    return 2;
  }
  const {values, positionals} = parsed;
  const lang: Lang = values.lang === 'es' ? 'es' : 'en';
  const t = strings(lang);

  if (values.version) {
    console.log(VERSION);
    return 0;
  }
  if (values.lang !== 'en' && values.lang !== 'es') {
    console.error(`--lang must be "en" or "es"`);
    return 2;
  }
  if (positionals[0] === 'compare' && !values.help) return compare(positionals.slice(1), values);
  if (values.help || positionals.length !== 1) {
    (values.help ? console.log : console.error)(t.cli.help);
    return values.help ? 0 : 2;
  }

  let url: string;
  try {
    url = normalizeStoreUrl(positionals[0]!);
  } catch {
    console.error(t.cli.failed(`"${positionals[0]}" is not a valid address`));
    return 2;
  }
  const toInt = (v: string | undefined, name: string): number | undefined => {
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} must be a whole number of 1 or more`);
    return n;
  };
  let runs: number | undefined;
  let impactTop: number | undefined;
  try {
    runs = toInt(values.runs, 'runs');
    impactTop = toInt(values['impact-top'], 'impact-top');
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }

  // Progress goes to stderr so `--json > file` stays clean.
  const log = (line: string) => process.stderr.write(`${line}\n`);
  const onProgress = (e: ProgressEvent) => {
    if (e.type === 'baseline') log(t.cli.baseline(e.run, e.of));
    else if (e.type === 'analysed') log(t.cli.analysed);
    else if (e.type === 'impact-plan') log(t.cli.impactPlan(e.pieces, e.runs, Math.max(1, Math.round((e.runs * SECONDS_PER_RUN) / 60))));
    else if (e.type === 'impact') log(t.cli.impact(e.piece, e.index, e.of, e.run, e.runsPerPiece));
  };

  log(t.cli.loading(url));
  try {
    const report = await runGambit(url, {
      lang,
      impact: values.impact,
      runs,
      impactTop,
      chromePath: values['chrome-path'],
      formFactor: values.desktop ? 'desktop' : 'mobile',
      onProgress,
    });

    const outDir = resolve(values.out ?? process.cwd());
    mkdirSync(outDir, {recursive: true});
    const base = join(outDir, reportBaseName(report.finalUrl || url, report.formFactor));
    const jsonText = `${JSON.stringify(report, null, 2)}\n`;
    writeFileSync(`${base}.json`, jsonText);
    const writeHtml = !values['no-html'];
    if (writeHtml) writeFileSync(`${base}.html`, renderHtml(report));

    if (values.json) {
      process.stdout.write(jsonText);
    } else {
      process.stdout.write(renderTerminal(report, {color: useColor(process.stdout)}));
      process.stdout.write('\n');
    }
    if (writeHtml) log(t.cli.saved(`${base}.html`));
    log(t.cli.saved(`${base}.json`));
    return 0;
  } catch (error) {
    console.error(t.cli.failed((error as Error).message));
    if (process.env.GAMBIT_DEBUG) console.error(error);
    return 1;
  }
}

main(process.argv.slice(2)).then(
  code => {
    process.exitCode = code;
  },
  error => {
    console.error(error);
    process.exitCode = 1;
  },
);
