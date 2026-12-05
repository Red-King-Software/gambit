import {existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {strings} from '../src/i18n.js';
import {askFolder, askFormats, parseSaveAnswer, parseSaveOption, prepareOutDir, reportBaseName, saveReports, unexpandedVariable, type Ask} from '../src/save.js';
import type {Report} from '../src/types.js';
import {report} from './fixtures/report.js';

const en = strings('en');
const es = strings('es');

const temps: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'gambit-save-'));
  temps.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, {recursive: true, force: true});
});

/** Answers the questions in order, then behaves like a closed input. */
function scripted(answers: (string | null)[]): {ask: Ask; asked: string[]} {
  const asked: string[] = [];
  return {
    asked,
    ask: async question => {
      asked.push(question);
      return answers.length ? answers.shift()! : null;
    },
  };
}

const desktop = (lang: 'en' | 'es'): Report => ({...report(lang), formFactor: 'desktop'});

describe('--save', () => {
  it('takes formats separated by commas or spaces, in a fixed order', () => {
    expect(parseSaveOption('html')).toEqual(['html']);
    expect(parseSaveOption('json,html')).toEqual(['html', 'json']);
    expect(parseSaveOption('PDF, json')).toEqual(['pdf', 'json']);
    expect(parseSaveOption('html html')).toEqual(['html']);
  });

  it('takes all', () => {
    expect(parseSaveOption('all')).toEqual(['html', 'pdf', 'json']);
    expect(parseSaveOption('json,all')).toEqual(['html', 'pdf', 'json']);
  });

  it('refuses anything else', () => {
    expect(parseSaveOption('')).toBeNull();
    expect(parseSaveOption('docx')).toBeNull();
    expect(parseSaveOption('html,docx')).toBeNull();
  });
});

describe('the save question', () => {
  it('reads letters, names or nothing', () => {
    expect(parseSaveAnswer('')).toEqual([]);
    expect(parseSaveAnswer('  ')).toEqual([]);
    expect(parseSaveAnswer('n')).toEqual([]);
    expect(parseSaveAnswer('No')).toEqual([]);
    expect(parseSaveAnswer('h')).toEqual(['html']);
    expect(parseSaveAnswer('ph')).toEqual(['html', 'pdf']);
    expect(parseSaveAnswer('h, j')).toEqual(['html', 'json']);
    expect(parseSaveAnswer('hpj')).toEqual(['html', 'pdf', 'json']);
    expect(parseSaveAnswer('pdf')).toEqual(['pdf']);
    expect(parseSaveAnswer('html json')).toEqual(['html', 'json']);
    expect(parseSaveAnswer('all')).toEqual(['html', 'pdf', 'json']);
  });

  it('does not guess', () => {
    expect(parseSaveAnswer('x')).toBeNull();
    expect(parseSaveAnswer('yes')).toBeNull();
    expect(parseSaveAnswer('hx')).toBeNull();
  });

  it('asks again until it understands', async () => {
    const said: string[] = [];
    const {ask, asked} = scripted(['yes', 'hp']);
    expect(await askFormats(ask, en, line => said.push(line))).toEqual(['html', 'pdf']);
    expect(asked).toEqual([en.cli.saveAsk, en.cli.saveAsk]);
    expect(said).toEqual([en.cli.saveInvalid]);
  });

  it('saves nothing when the input closes (Ctrl+C)', async () => {
    expect(await askFormats(scripted([null]).ask, en, () => {})).toEqual([]);
  });
});

describe('the output folder', () => {
  it('creates it, nested, and leaves nothing behind', () => {
    const dir = join(tempDir(), 'a', 'b');
    expect(prepareOutDir(dir, en)).toBe(dir);
    expect(existsSync(dir)).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('refuses a file', () => {
    const file = join(tempDir(), 'report.txt');
    writeFileSync(file, 'x');
    expect(() => prepareOutDir(file, en)).toThrow(`Cannot save in "${file}": it is a file, not a folder.`);
    expect(() => prepareOutDir(join(file, 'inside'), es)).toThrow('es un archivo, no una carpeta');
  });

  it('explains a variable the terminal did not replace, in both shells', () => {
    expect(unexpandedVariable('$env:USERPROFILE\\Desktop\\gambit')).toEqual({typed: '$env:USERPROFILE', name: 'USERPROFILE'});
    expect(unexpandedVariable('%USERPROFILE%\\Desktop')).toEqual({typed: '%USERPROFILE%', name: 'USERPROFILE'});
    expect(unexpandedVariable('C:\\Users\\me\\Desktop')).toBeUndefined();
    expect(unexpandedVariable('reports/100%')).toBeUndefined();
    // The case from issue 36: PowerShell syntax typed in cmd.
    const typed = '$env:USERPROFILE\\Desktop\\gambit';
    expect(() => prepareOutDir(typed, en)).toThrow('In the Command Prompt (cmd) write %USERPROFILE%; in PowerShell, $env:USERPROFILE.');
    expect(() => prepareOutDir(typed, es)).toThrow('%USERPROFILE%');
  });

  it('asks again until a folder works, with Enter for the default', async () => {
    const base = tempDir();
    const file = join(base, 'taken');
    writeFileSync(file, 'x');
    const said: string[] = [];
    const {ask, asked} = scripted([file, '']);
    expect(await askFolder(ask, en, line => said.push(line), base)).toBe(base);
    expect(asked).toEqual([en.cli.folderAsk(base), en.cli.folderAsk(base)]);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('it is a file, not a folder');
  });

  it('gives up when the input closes', async () => {
    expect(await askFolder(scripted([null]).ask, en, () => {}, tempDir())).toBeNull();
  });
});

describe('saving', () => {
  it('names files after the store, with -desktop for desktop', () => {
    expect(reportBaseName('https://www.example-store.com/')).toBe('gambit-example-store.com');
    expect(reportBaseName('https://example-store.com/', 'desktop')).toBe('gambit-example-store.com-desktop');
    expect(reportBaseName('not a url')).toBe('gambit-store');
  });

  it('adds the page path for any page but the home page, or -pages for several', () => {
    expect(reportBaseName('https://example-store.com/products/blue-mug/')).toBe('gambit-example-store.com-products-blue-mug');
    expect(reportBaseName('https://example-store.com/en-us/collections/all', 'desktop')).toBe('gambit-example-store.com-en-us-collections-all-desktop');
    expect(reportBaseName('https://example-store.com/products/caf%C3%A9')).toBe('gambit-example-store.com-products-cafe');
    expect(reportBaseName('https://example-store.com/products/%E6%9D%AF')).toBe('gambit-example-store.com-products');
    expect(reportBaseName(`https://example-store.com/products/${'a'.repeat(100)}`)).toBe(`gambit-example-store.com-products-${'a'.repeat(51)}`);
    expect(reportBaseName('https://example-store.com/products/mug', 'mobile', {pages: true})).toBe('gambit-example-store.com-pages');
    expect(reportBaseName('https://example-store.com/', 'desktop', {pages: true})).toBe('gambit-example-store.com-pages-desktop');
  });

  it('writes one HTML with every page and one JSON per page, named after the page asked for', async () => {
    const dir = tempDir();
    const page = (path: string, finalPath = path): Report => ({...report('en'), url: `https://example-store.com${path}`, finalUrl: `https://www.example-store.com${finalPath}`});
    const reports = [page('/'), page('/collections/coffee'), page('/products/mug', '/products/mug?variant=1')];
    const files = await saveReports(reports, ['html', 'json'], dir);
    expect(files.map(f => f.slice(dir.length + 1))).toEqual([
      'gambit-example-store.com-pages.html',
      'gambit-example-store.com.json',
      'gambit-example-store.com-collections-coffee.json',
      'gambit-example-store.com-products-mug.json',
    ]);
    expect(readFileSync(files[0]!, 'utf8')).toContain('id="panel-all"');
    expect(JSON.parse(readFileSync(files[3]!, 'utf8')).url).toBe('https://example-store.com/products/mug');
  });

  it('writes one HTML with both profiles and one JSON per profile', async () => {
    const dir = tempDir();
    const reports = [report('en'), desktop('en')];
    const files = await saveReports(reports, ['html', 'json'], dir);
    const base = reportBaseName(reports[0]!.finalUrl || reports[0]!.url);
    expect(files).toEqual([join(dir, `${base}.html`), join(dir, `${base}.json`), join(dir, `${base}-desktop.json`)]);
    const html = readFileSync(files[0]!, 'utf8');
    expect(html).toContain('id="panel-mobile"');
    expect(html).toContain('id="panel-desktop"');
    // Each JSON is a single report, so `gambit compare` reads it as before.
    expect(JSON.parse(readFileSync(files[1]!, 'utf8')).formFactor).toBe('mobile');
    expect(JSON.parse(readFileSync(files[2]!, 'utf8')).formFactor).toBe('desktop');
  });

  it('names a desktop-only report -desktop', async () => {
    const dir = tempDir();
    const files = await saveReports([desktop('en')], ['html'], dir);
    expect(files[0]).toMatch(/-desktop\.html$/);
    expect(readFileSync(files[0]!, 'utf8')).not.toContain('class="tabs"');
  });

  it('writes nothing when nothing is chosen', async () => {
    const dir = tempDir();
    expect(await saveReports([report('en')], [], dir)).toEqual([]);
    expect(readdirSync(dir)).toEqual([]);
  });
});
