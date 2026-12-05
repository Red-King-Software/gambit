// Draws the link preview images (public/og.png and public/og-es.png) with Chrome.
// Run it from site/ after changing the texts: `node scripts/og.mjs`. It uses chrome-launcher from
// Gambit's own dependencies (npm ci in the repository root) to find Chrome, or CHROME_PATH.
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {Launcher} from 'chrome-launcher';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const font = weight =>
  pathToFileURL(
    join(site, 'node_modules', '@fontsource', 'instrument-sans', 'files', `instrument-sans-latin-${weight}-normal.woff2`),
  ).href;
const crown = readFileSync(join(site, '..', 'docs', 'crown.svg'), 'utf8');
const shot = name => pathToFileURL(join(site, '..', 'docs', 'screenshots', name)).href;

const TEXT = {
  en: {
    file: 'og.png',
    title: 'Find out which apps slow down your Shopify store',
    command: 'npx @red-king-software/gambit yourstore.com',
    shot: shot('report-summary.png'),
    foot: 'Free and open source · MIT',
  },
  es: {
    file: 'og-es.png',
    title: 'Descubre qué apps hacen lenta tu tienda Shopify',
    command: 'npx @red-king-software/gambit tutienda.com',
    shot: shot('report-summary.es.png'),
    foot: 'Gratis y de código abierto · MIT',
  },
};

const page = t => `<!doctype html>
<html><head><meta charset="utf-8"><style>
@font-face{font-family:IS;font-weight:400;src:url(${font(400)}) format('woff2')}
@font-face{font-family:IS;font-weight:600;src:url(${font(600)}) format('woff2')}
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden}
body{background:#e6e9ee;color:#111317;font-family:IS,sans-serif;position:relative}
.text{position:absolute;left:72px;top:64px;width:560px}
.brand{display:flex;align-items:center;gap:14px;font-weight:600;font-size:34px;letter-spacing:-.01em}
.brand svg{width:44px;height:auto}
h1{margin-top:56px;font-size:62px;line-height:1.04;letter-spacing:-.03em;font-weight:600}
.cmd{position:absolute;left:72px;bottom:96px;background:#111317;color:#f2f3f5;border-radius:12px;padding:18px 22px;
  font:500 23px ui-monospace,'Cascadia Mono',Consolas,monospace;white-space:nowrap}
.cmd span{color:#8d95a3;margin-right:12px}
.foot{position:absolute;left:72px;bottom:52px;color:#4f5663;font-size:20px}
.shot{position:absolute;left:690px;top:64px;width:640px;border:1px solid #c2c9d3;border-radius:14px;overflow:hidden;
  box-shadow:0 24px 48px -24px rgb(17 19 23 / .35)}
.shot img{display:block;width:100%}
</style></head><body>
<div class="text"><div class="brand">${crown}<span>Gambit</span></div><h1>${t.title}</h1></div>
<div class="shot"><img src="${t.shot}" alt=""></div>
<div class="cmd"><span>$</span>${t.command}</div>
<div class="foot">${t.foot}</div>
</body></html>`;

const chrome = process.env.CHROME_PATH || Launcher.getInstallations()[0];
if (!chrome) throw new Error('Chrome not found: set CHROME_PATH.');
const tmp = mkdtempSync(join(tmpdir(), 'gambit-og-'));
try {
  for (const t of Object.values(TEXT)) {
    const html = join(tmp, `${t.file}.html`);
    writeFileSync(html, page(t));
    execFileSync(chrome, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--allow-file-access-from-files',
      `--user-data-dir=${join(tmp, 'profile')}`,
      '--window-size=1200,630',
      '--virtual-time-budget=2000',
      `--screenshot=${join(site, 'public', t.file)}`,
      pathToFileURL(html).href,
    ], {stdio: 'ignore'});
    console.log(`public/${t.file}`);
  }
} finally {
  rmSync(tmp, {recursive: true, force: true});
}
