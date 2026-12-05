// The screenshots and the crown live in docs/ for the README. The site copies them before it
// builds, so there is one copy of each in the repository.
import {copyFileSync, mkdirSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const docs = join(site, '..', 'docs');
const shots = join(site, 'src', 'assets', 'screenshots');

mkdirSync(shots, {recursive: true});
for (const file of readdirSync(join(docs, 'screenshots'))) {
  if (file.endsWith('.png')) copyFileSync(join(docs, 'screenshots', file), join(shots, file));
}
mkdirSync(join(site, 'public'), {recursive: true});
copyFileSync(join(docs, 'crown.svg'), join(site, 'public', 'favicon.svg'));
