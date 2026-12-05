/**
 * Saving the report after the results are shown: which formats, which folder, and the files.
 *
 * The folder is checked before anything is written (and, with --save or --out, before the store
 * is loaded), so a bad path never costs a measurement.
 */
import {mkdirSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import type {Strings} from './i18n.js';
import {renderHtml} from './report/html.js';
import {writePdf, type PdfOptions} from './report/pdf.js';
import type {FormFactor, Report} from './types.js';

export type SaveFormat = 'html' | 'pdf' | 'json';
export const SAVE_FORMATS: readonly SaveFormat[] = ['html', 'pdf', 'json'];
const LETTERS: Record<string, SaveFormat> = {h: 'html', p: 'pdf', j: 'json'};

/** `gambit-example.com`, with `-desktop` for a desktop-only report. */
export function reportBaseName(url: string, formFactor: FormFactor = 'mobile'): string {
  let host = 'store';
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    /* keep default */
  }
  return `gambit-${host.replace(/[^a-z0-9.-]/gi, '_')}${formFactor === 'desktop' ? '-desktop' : ''}`;
}

const inOrder = (formats: Iterable<SaveFormat>) => SAVE_FORMATS.filter(f => new Set(formats).has(f));

/** `--save html,pdf` or `--save all`. Null when a value is not a format. */
export function parseSaveOption(value: string): SaveFormat[] | null {
  const parts = value
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  if (!parts.length) return null;
  if (parts.some(x => x !== 'all' && !SAVE_FORMATS.includes(x as SaveFormat))) return null;
  return parts.includes('all') ? [...SAVE_FORMATS] : inOrder(parts as SaveFormat[]);
}

/** The answer to the save question: letters (`hp`), names (`html pdf`), or nothing. Null when not understood. */
export function parseSaveAnswer(answer: string): SaveFormat[] | null {
  const a = answer.trim().toLowerCase();
  if (!a || a === 'n' || a === 'no') return [];
  const letters = a.replace(/[\s,]+/g, '');
  if (/^[hpj]+$/.test(letters)) return inOrder([...letters].map(l => LETTERS[l]!));
  return parseSaveOption(a);
}

/** A shell variable the terminal did not replace: `$env:USERPROFILE` (PowerShell) or `%USERPROFILE%` (cmd). */
export function unexpandedVariable(path: string): {typed: string; name: string} | undefined {
  const m = /\$env:([A-Za-z_]\w*)/i.exec(path) ?? /%([A-Za-z_]\w*)%/.exec(path);
  return m ? {typed: m[0], name: m[1]!} : undefined;
}

/** Creates `dir` if needed and checks Gambit can write there. Returns the full path or throws a readable error. */
export function prepareOutDir(dir: string, t: Strings): string {
  const variable = unexpandedVariable(dir);
  if (variable) throw new Error(t.cli.unexpanded(dir, variable.typed, variable.name));
  const path = resolve(dir);
  const fail = (reason: string) => new Error(t.cli.cannotUse(path, reason));
  try {
    mkdirSync(path, {recursive: true});
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST' || code === 'ENOTDIR') throw fail(t.cli.outReason.notFolder);
    if (code === 'EACCES' || code === 'EPERM') throw fail(t.cli.outReason.noWrite);
    throw fail(t.cli.outReason.create);
  }
  if (!statSync(path).isDirectory()) throw fail(t.cli.outReason.notFolder);
  const probe = join(path, `.gambit-${process.pid}-${Date.now()}.tmp`);
  try {
    writeFileSync(probe, '');
    unlinkSync(probe);
  } catch {
    throw fail(t.cli.outReason.noWrite);
  }
  return path;
}

/** Asks one question and returns the answer, or null when the input closes (Ctrl+C, end of input). */
export type Ask = (question: string) => Promise<string | null>;

export async function askFormats(ask: Ask, t: Strings, say: (line: string) => void): Promise<SaveFormat[]> {
  for (;;) {
    const answer = await ask(t.cli.saveAsk);
    if (answer === null) return [];
    const formats = parseSaveAnswer(answer);
    if (formats) return formats;
    say(t.cli.saveInvalid);
  }
}

/** Asks for a folder until one works. Null if the input closes. */
export async function askFolder(ask: Ask, t: Strings, say: (line: string) => void, fallback: string): Promise<string | null> {
  for (;;) {
    const answer = await ask(t.cli.folderAsk(fallback));
    if (answer === null) return null;
    try {
      return prepareOutDir(answer.trim() || fallback, t);
    } catch (error) {
      say((error as Error).message);
    }
  }
}

export interface SaveOptions extends PdfOptions {
  /** Called before the PDF, which takes a few seconds. */
  onPdf?: () => void;
}

/**
 * Writes the chosen formats to `dir` (already checked): one HTML and one PDF with every profile,
 * and one JSON per profile so `gambit compare` reads them as before. Returns the files written.
 */
export async function saveReports(reports: Report[], formats: SaveFormat[], dir: string, options: SaveOptions = {}): Promise<string[]> {
  const first = reports[0]!;
  const url = first.finalUrl || first.url;
  const base = join(dir, reportBaseName(url, reports.length === 1 ? first.formFactor : 'mobile'));
  const files: string[] = [];
  const html = formats.includes('html') || formats.includes('pdf') ? renderHtml(reports) : '';
  if (formats.includes('html')) {
    writeFileSync(`${base}.html`, html);
    files.push(`${base}.html`);
  }
  if (formats.includes('pdf')) {
    options.onPdf?.();
    await writePdf(html, `${base}.pdf`, options);
    files.push(`${base}.pdf`);
  }
  if (formats.includes('json')) {
    for (const r of reports) {
      const file = join(dir, `${reportBaseName(url, r.formFactor)}.json`);
      writeFileSync(file, `${JSON.stringify(r, null, 2)}\n`);
      files.push(file);
    }
  }
  return files;
}
