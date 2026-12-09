/**
 * Prepares a release: the next version, the changelog entry and the release pull request.
 *
 *   npm run release -- patch|minor|major|beta [--dry-run]
 *   node scripts/release.ts notes <version>
 *
 * The first form starts from `origin/main`: it makes a `release/v<version>` branch with the new
 * version in package.json and package-lock.json and, for a stable version, the Unreleased changes
 * of CHANGELOG.md under a heading with the version and the date. Then it commits, pushes and opens
 * the pull request with your git identity and your `gh` login, so CI runs as for any change.
 * With --dry-run it only prints the version and the release notes.
 *
 * `notes` prints the release notes of a version: its changelog entry, or the Unreleased changes
 * for a beta. The Tag release workflow uses it once the release pull request is merged.
 *
 * Plain Node (type stripping, Node 22.19 or newer), no dependencies.
 */
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export type Bump = 'patch' | 'minor' | 'major' | 'beta';
export const BUMPS: readonly Bump[] = ['patch', 'minor', 'major', 'beta'];

const REPO_URL = 'https://github.com/Red-King-Software/gambit';
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/;

interface Parsed {
  major: number;
  minor: number;
  patch: number;
  beta?: number;
}

function parse(version: string): Parsed {
  const m = VERSION.exec(version);
  if (!m) throw new Error(`Not a version this script knows: ${version} (expected 1.2.3 or 1.2.3-beta.4).`);
  return {major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), ...(m[4] === undefined ? {} : {beta: Number(m[4])})};
}

export function isPrerelease(version: string): boolean {
  return parse(version).beta !== undefined;
}

/**
 * The version after `current`. From a beta, `patch`, `minor` or `major` release the version the
 * beta was for when it already is that kind of step (0.3.0-beta.2 then `minor` gives 0.3.0), as
 * `npm version` does. `beta` starts the betas of the next minor version, or counts up.
 */
export function nextVersion(current: string, bump: Bump): string {
  const v = parse(current);
  const beta = v.beta !== undefined;
  switch (bump) {
    case 'beta':
      return beta ? `${v.major}.${v.minor}.${v.patch}-beta.${v.beta! + 1}` : `${v.major}.${v.minor + 1}.0-beta.1`;
    case 'patch':
      return beta ? `${v.major}.${v.minor}.${v.patch}` : `${v.major}.${v.minor}.${v.patch + 1}`;
    case 'minor':
      return beta && v.patch === 0 ? `${v.major}.${v.minor}.0` : `${v.major}.${v.minor + 1}.0`;
    case 'major':
      return beta && v.minor === 0 && v.patch === 0 ? `${v.major}.0.0` : `${v.major + 1}.0.0`;
  }
}

/** Replaces the first `count` `"version": "..."` fields, keeping the file's formatting. */
function setVersion(text: string, version: string, count: number): string {
  let left = count;
  const out = text.replace(/("version":\s*")[^"]*(")/g, (match, open: string, close: string) => (left-- > 0 ? `${open}${version}${close}` : match));
  if (left > 0) throw new Error('A version field is missing.');
  return out;
}

/** package.json with a new version. Everything else stays as it is, publishConfig included. */
export function bumpPackageJson(text: string, version: string): string {
  return setVersion(text, version, 1);
}

/** package-lock.json with a new version: the top-level field and the root package's. */
export function bumpLockfile(text: string, version: string): string {
  const out = setVersion(text, version, 2);
  const lock = JSON.parse(out) as {version?: string; packages?: Record<string, {version?: string}>};
  if (lock.version !== version || lock.packages?.['']?.version !== version) throw new Error('package-lock.json does not have the usual layout.');
  return out;
}

const UNRELEASED = /^## \[Unreleased\][^\n]*\n/m;
const SECTION = /^## \[/m;

/** The text under a `## [...]` heading, up to the next one or the link references. */
function sectionBody(changelog: string, heading: RegExp): string | undefined {
  const start = heading.exec(changelog);
  if (!start) return undefined;
  const rest = changelog.slice(start.index + start[0].length);
  const next = SECTION.exec(rest);
  const links = /^\[[^\]]+\]: /m.exec(rest);
  const end = Math.min(next?.index ?? rest.length, links?.index ?? rest.length);
  return rest.slice(0, end).trim();
}

/** The Unreleased changes, trimmed; empty if there are none. */
export function unreleased(changelog: string): string {
  return sectionBody(changelog, UNRELEASED) ?? '';
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The changelog with the Unreleased changes under `## [version] - date`, an empty Unreleased
 * section above them, and the comparison links updated.
 */
export function releaseChangelog(changelog: string, version: string, date: string): string {
  if (isPrerelease(version)) throw new Error('Betas keep their changes under Unreleased until the stable version.');
  if (new RegExp(`^## \\[${escapeRegExp(version)}\\]`, 'm').test(changelog)) throw new Error(`CHANGELOG.md already has ${version}.`);
  const changes = unreleased(changelog);
  if (!changes) throw new Error('There is nothing under Unreleased in CHANGELOG.md.');
  const heading = UNRELEASED.exec(changelog)!;
  const bodyStart = heading.index + heading[0].length;
  const bodyEnd = bodyStart + changelog.slice(bodyStart).indexOf(changes) + changes.length;
  let out = `${changelog.slice(0, bodyStart)}\n## [${version}] - ${date}\n\n${changes}${changelog.slice(bodyEnd)}`;

  const link = /^\[Unreleased\]: (\S+)\/compare\/(v[^.\s]+\.[^.\s]+\.[^.\s]+)\.\.\.HEAD$/m.exec(out);
  if (!link) throw new Error('CHANGELOG.md has no [Unreleased] comparison link.');
  const [line] = link;
  const base = link[1]!;
  const previous = link[2]!;
  out = out.replace(line, `[Unreleased]: ${base}/compare/v${version}...HEAD\n[${version}]: ${base}/compare/${previous}...v${version}`);
  return out;
}

/** Release notes: the changelog entry of a stable version, or the Unreleased changes for a beta. */
export function releaseNotes(changelog: string, version: string): string {
  const body = isPrerelease(version) ? unreleased(changelog) : sectionBody(changelog, new RegExp(`^## \\[${escapeRegExp(version)}\\][^\\n]*\\n`, 'm'));
  if (!body) throw new Error(`CHANGELOG.md has no changes for ${version}.`);
  const preview = isPrerelease(version) ? `A preview of the next version, published to npm's \`next\` tag: \`npx @red-king-software/gambit@next\`.\n\n` : '';
  return `${preview}${body}\n`;
}

/** Today's date as YYYY-MM-DD, in the maintainer's time zone. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// --- Command line ------------------------------------------------------------

function run(command: string, args: string[], options: {quiet?: boolean} = {}): string {
  return execFileSync(command, args, {encoding: 'utf8', stdio: options.quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'pipe', 'inherit']}).trim();
}

function prepare(bump: Bump, dryRun: boolean): void {
  if (run('git', ['status', '--porcelain'])) throw new Error('Commit or put away your changes first: the release starts from a clean checkout.');
  run('git', ['fetch', '--quiet', '--tags', 'origin', 'main']);
  const current = (JSON.parse(run('git', ['show', 'origin/main:package.json'])) as {version: string}).version;
  const version = nextVersion(current, bump);
  if (run('git', ['tag', '--list', `v${version}`])) throw new Error(`The tag v${version} already exists.`);
  const changelog = run('git', ['show', 'origin/main:CHANGELOG.md']);
  const released = isPrerelease(version) ? changelog : releaseChangelog(`${changelog}\n`, version, today());
  const notes = releaseNotes(released, version);

  console.log(`${current} → ${version}${isPrerelease(version) ? ' (beta, npm tag "next")' : ''}\n`);
  console.log(notes);
  if (dryRun) {
    console.log('Dry run: nothing changed.');
    return;
  }

  const branch = `release/v${version}`;
  run('git', ['switch', '--quiet', '--create', branch, 'origin/main']);
  writeFileSync('package.json', bumpPackageJson(readFileSync('package.json', 'utf8'), version));
  writeFileSync('package-lock.json', bumpLockfile(readFileSync('package-lock.json', 'utf8'), version));
  if (!isPrerelease(version)) writeFileSync('CHANGELOG.md', released);
  run('git', ['commit', '--quiet', '--all', '--message', `Release ${version}`]);
  run('git', ['push', '--quiet', '--set-upstream', 'origin', branch]);
  const body = [
    `Version ${version}${isPrerelease(version) ? ', a beta: npm publishes it to the `next` tag and the GitHub release is a pre-release' : ''}.`,
    '',
    'When this is merged, the Tag release workflow tags the commit, publishes the GitHub release with these notes and starts the Release workflow, which publishes to npm.',
    '',
    '---',
    '',
    notes,
  ].join('\n');
  const url = run('gh', ['pr', 'create', '--base', 'main', '--head', branch, '--title', `Release ${version}`, '--label', 'area: release', '--body', body]);
  console.log(url);
}

function main(argv: string[]): void {
  const [command, arg] = argv.filter(a => !a.startsWith('--'));
  if (command === 'notes' && arg) {
    process.stdout.write(releaseNotes(readFileSync('CHANGELOG.md', 'utf8'), arg));
    return;
  }
  if (BUMPS.includes(command as Bump)) {
    prepare(command as Bump, argv.includes('--dry-run'));
    return;
  }
  throw new Error(`Usage: npm run release -- ${BUMPS.join('|')} [--dry-run]\n       node scripts/release.ts notes <version>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
