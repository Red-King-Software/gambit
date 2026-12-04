#!/usr/bin/env node
/**
 * gambit <store-url> [options]
 * gambit compare <before.json> <after.json> [options]
 */
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {parseArgs} from 'node:util';
import {compareReports, readReport} from './compare.js';
import {normalizeStoreUrl, runGambit, VERSION, type ProgressEvent} from './gambit.js';
import {strings, type Lang} from './i18n.js';
import {renderCompareTerminal} from './report/compare-terminal.js';
import {renderTerminal, useColor} from './report/terminal.js';
import {askFolder, askFormats, parseSaveOption, prepareOutDir, reportBaseName, saveReports, type Ask, type SaveFormat} from './save.js';
import type {FormFactor, Report} from './types.js';

export {reportBaseName};

/** Rough Lighthouse run time, for the impact estimate shown before it starts. */
const SECONDS_PER_RUN = 35;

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
  let outDir: string;
  try {
    outDir = prepareOutDir(values.out ?? process.cwd(), t);
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }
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
        mobile: {type: 'boolean', default: false},
        desktop: {type: 'boolean', default: false},
        lang: {type: 'string', default: 'en'},
        save: {type: 'string'},
        out: {type: 'string'},
        json: {type: 'boolean', default: false},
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

  // Mobile and desktop unless only one is asked for.
  const formFactors: FormFactor[] = values.mobile === values.desktop ? ['mobile', 'desktop'] : values.mobile ? ['mobile'] : ['desktop'];
  let formats: SaveFormat[] | undefined;
  if (values.save !== undefined) {
    const parsedFormats = parseSaveOption(values.save);
    if (!parsedFormats) {
      console.error(t.cli.badSave(values.save));
      return 2;
    }
    formats = parsedFormats;
  }
  // Check the folder now when it is known, so a bad path does not cost a measurement.
  let outDir: string | undefined;
  if (values.out !== undefined || formats) {
    try {
      outDir = prepareOutDir(values.out ?? process.cwd(), t);
    } catch (error) {
      console.error((error as Error).message);
      return 2;
    }
  }
  // Questions only in a real terminal, and never when stdout carries the JSON.
  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY) && !values.json;

  // Progress goes to stderr so `--json > file` stays clean.
  const log = (line: string) => process.stderr.write(`${line}\n`);
  let profile = '';
  const step = (line: string) => log(formFactors.length > 1 ? `[${profile}] ${line.trimStart()}` : line);
  const onProgress = (e: ProgressEvent) => {
    if (e.type === 'baseline') step(t.cli.baseline(e.run, e.of));
    else if (e.type === 'analysed') step(t.cli.analysed);
    else if (e.type === 'impact-plan') step(t.cli.impactPlan(e.pieces, e.runs, Math.max(1, Math.round((e.runs * SECONDS_PER_RUN) / 60))));
    else if (e.type === 'impact') step(t.cli.impact(e.piece, e.index, e.of, e.run, e.runsPerPiece));
  };

  log(t.cli.loading(url, formFactors));
  const reports: Report[] = [];
  try {
    for (const formFactor of formFactors) {
      profile = t.profile[formFactor];
      reports.push(
        await runGambit(url, {
          lang,
          impact: values.impact,
          runs,
          impactTop,
          chromePath: values['chrome-path'],
          formFactor,
          onProgress,
        }),
      );
    }
  } catch (error) {
    console.error(t.cli.failed((error as Error).message));
    if (process.env.GAMBIT_DEBUG) console.error(error);
    return 1;
  }

  // Results first: the summary here, or the JSON for scripts.
  if (values.json) process.stdout.write(`${JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2)}\n`);
  else process.stdout.write(`${renderTerminal(reports, {color: useColor(process.stdout)})}\n`);

  // Then what to save, and where.
  let rl: ReturnType<typeof createInterface> | undefined;
  const ask: Ask = async question => {
    if (!rl) {
      rl = createInterface({input: process.stdin, output: process.stderr});
      // Ctrl+C while asking: save nothing and finish.
      rl.on('SIGINT', () => rl!.close());
    }
    const closed = new Promise<null>(done => rl!.once('close', () => done(null)));
    return Promise.race([rl.question(question), closed]).catch(() => null);
  };
  try {
    if (!formats) {
      if (!interactive) {
        if (!values.json) log(t.cli.saveHint);
        return 0;
      }
      formats = await askFormats(ask, t, log);
    }
    if (!formats.length) return 0;
    outDir ??= (await askFolder(ask, t, log, process.cwd())) ?? undefined;
    if (!outDir) return 0;
    const files = await saveReports(reports, formats, outDir, {chromePath: values['chrome-path'], onPdf: () => log(t.cli.makingPdf)});
    for (const file of files) log(t.cli.saved(file));
    return 0;
  } catch (error) {
    console.error(t.cli.failed((error as Error).message));
    if (process.env.GAMBIT_DEBUG) console.error(error);
    return 1;
  } finally {
    rl?.close();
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
