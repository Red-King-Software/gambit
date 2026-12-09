import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {bumpLockfile, bumpPackageJson, nextVersion, releaseChangelog, releaseNotes, today, unreleased} from '../scripts/release.js';

const CHANGELOG = `# Changelog

Intro.

## [Unreleased]

### Added

- A theme and media section.

### Fixed

- Shopify videos are store content.

## [0.2.0] - 2026-12-06

### Added

- Several pages.

## [0.1.0] - 2026-12-05

First version.

[Unreleased]: https://github.com/Red-King-Software/gambit/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/Red-King-Software/gambit/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Red-King-Software/gambit/releases/tag/v0.1.0
`;

describe('nextVersion', () => {
  it('counts up patch, minor and major versions', () => {
    expect(nextVersion('0.2.0', 'patch')).toBe('0.2.1');
    expect(nextVersion('0.2.1', 'minor')).toBe('0.3.0');
    expect(nextVersion('0.3.4', 'major')).toBe('1.0.0');
  });

  it('starts the betas of the next minor version and counts them up', () => {
    expect(nextVersion('0.2.1', 'beta')).toBe('0.3.0-beta.1');
    expect(nextVersion('0.3.0-beta.1', 'beta')).toBe('0.3.0-beta.2');
  });

  it('releases the version a beta was for', () => {
    expect(nextVersion('0.3.0-beta.2', 'minor')).toBe('0.3.0');
    expect(nextVersion('0.3.0-beta.2', 'patch')).toBe('0.3.0');
    expect(nextVersion('1.0.0-beta.3', 'major')).toBe('1.0.0');
    expect(nextVersion('0.3.0-beta.2', 'major')).toBe('1.0.0');
  });

  it('refuses versions it does not know', () => {
    expect(() => nextVersion('0.0.0-stage', 'patch')).toThrow(/Not a version/);
    expect(() => nextVersion('v0.2.0', 'patch')).toThrow(/Not a version/);
  });
});

describe('version files', () => {
  it('changes only the version in package.json and keeps its formatting', () => {
    const text = readFileSync('package.json', 'utf8');
    const out = bumpPackageJson(text, '9.9.9');
    expect(JSON.parse(out).version).toBe('9.9.9');
    expect(JSON.parse(out).publishConfig).toEqual(JSON.parse(text).publishConfig);
    expect(out.replace('"9.9.9"', `"${JSON.parse(text).version}"`)).toBe(text);
  });

  it('changes the two root versions of package-lock.json, not those of dependencies', () => {
    const text = readFileSync('package-lock.json', 'utf8');
    const out = bumpLockfile(text, '9.9.9');
    const lock = JSON.parse(out);
    expect([lock.version, lock.packages[''].version]).toEqual(['9.9.9', '9.9.9']);
    expect(out.split('"9.9.9"').length - 1).toBe(2);
    expect(JSON.stringify(lock.packages['node_modules/lighthouse'])).toBe(JSON.stringify(JSON.parse(text).packages['node_modules/lighthouse']));
  });
});

describe('changelog', () => {
  it('moves the Unreleased changes under the version and the date', () => {
    const out = releaseChangelog(CHANGELOG, '0.3.0', '2026-12-10');
    expect(out).toContain(`## [Unreleased]

## [0.3.0] - 2026-12-10

### Added

- A theme and media section.

### Fixed

- Shopify videos are store content.

## [0.2.0] - 2026-12-06`);
    expect(unreleased(out)).toBe('');
  });

  it('updates the comparison links', () => {
    const out = releaseChangelog(CHANGELOG, '0.3.0', '2026-12-10');
    expect(out).toContain(`[Unreleased]: https://github.com/Red-King-Software/gambit/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/Red-King-Software/gambit/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Red-King-Software/gambit/compare/v0.1.0...v0.2.0`);
  });

  it('refuses an empty release, a version twice and a beta', () => {
    const released = releaseChangelog(CHANGELOG, '0.3.0', '2026-12-10');
    expect(() => releaseChangelog(released, '0.3.1', '2026-12-11')).toThrow(/nothing under Unreleased/);
    expect(() => releaseChangelog(CHANGELOG, '0.2.0', '2026-12-11')).toThrow(/already has 0\.2\.0/);
    expect(() => releaseChangelog(CHANGELOG, '0.3.0-beta.1', '2026-12-11')).toThrow(/Betas/);
  });

  it('gives the notes of a version, and the Unreleased changes for a beta', () => {
    expect(releaseNotes(CHANGELOG, '0.2.0')).toBe('### Added\n\n- Several pages.\n');
    expect(releaseNotes(CHANGELOG, '0.1.0')).toBe('First version.\n');
    const beta = releaseNotes(CHANGELOG, '0.3.0-beta.1');
    expect(beta).toMatch(/^A preview of the next version, published to npm's `next` tag/);
    expect(beta).toContain('- A theme and media section.\n\n### Fixed');
    expect(() => releaseNotes(CHANGELOG, '0.4.0')).toThrow(/no changes for 0\.4\.0/);
  });

  it('reads the real changelog', () => {
    const text = readFileSync('CHANGELOG.md', 'utf8');
    expect(releaseNotes(text, '0.2.0')).toMatch(/^### Added\n\n- Several pages of one store in a run\./);
    expect(releaseNotes(text, '0.1.0').length).toBeGreaterThan(100);
  });

  it('dates a release in the maintainer’s time zone', () => {
    expect(today(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
