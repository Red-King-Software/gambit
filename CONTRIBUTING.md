# Contributing to Gambit

Thanks for helping. Issues and pull requests are welcome in English or Spanish.

## Getting started

```sh
npm ci
npm run build
npm test
node dist/cli.js yourstore.com
```

You need Node.js 22.19 or later and Chrome or Chromium.

## Where things are

| Path | What it does |
| --- | --- |
| `src/lighthouse.ts` | Runs Lighthouse and collects requests, main-thread time per URL and the HTML |
| `src/attribute/html.ts` | Reads app blocks, ScriptTags, web pixels and the theme from the HTML |
| `src/attribute/classify.ts` | Decides who owns each URL ([rules](docs/attribution.md)) |
| `src/analyze.ts` | Groups every request and its processor time by owner |
| `src/grade.ts` | Weight of each app or tag and the verdict ([thresholds](docs/thresholds.md)) |
| `src/leftovers.ts` | Possible leftovers |
| `src/impact.ts` | `--impact` estimates |
| `src/report/` | HTML and terminal reports (icons from Phosphor, in `icons.ts`) |
| `src/i18n.ts` | Every visible text, in English and Spanish |

## Rules of thumb

- Attribution changes need real examples. Add the URL pattern to `test/fixtures/store.ts` or
  `test/classify.test.ts`, and check it on a real store (`npm run test:live` or a manual run).
  Use `.test` domains or well-known public URLs in tests, never private store data.
- Leftovers are hints. Phrase them as possible leftovers, never as certainties.
- Every visible text goes through `src/i18n.ts`, in both languages, in plain words. No em dashes.
- The HTML report stays one self-contained file: no external requests, no tracking. Icons come
  from Phosphor; do not draw new ones by hand. Run `npm run test:a11y` after changing it.
- Thresholds change only with data. Explain the measurements in the pull request and update
  `docs/thresholds.md`.
- Update `CHANGELOG.md` when users will notice the change.

## Issues and labels

Every issue has a type (**Bug**, **Feature** or **Task**), an `area:` label for the part of the code
and the milestone of the version it is planned for. Open issues also have a priority:
`priority: high` (do next), `priority: medium` (planned for the coming versions) or
`priority: low` (nice to have). A `status:` label says when an issue waits on something, such as
data from real stores. `bug`, `enhancement` and `documentation` stay as labels for search, and
`good first issue` marks small, well-defined tasks.

## Reporting a security problem

Please do not open a public issue. Report it privately from the repository's Security tab
("Report a vulnerability"). [SECURITY.md](SECURITY.md) explains what to include.

## Versions

Gambit follows [Semantic Versioning](https://semver.org/) and releases soon after changes are
merged, instead of saving them for a big version:

| Version | When |
| --- | --- |
| **Patch** (0.2.1) | Fixes and small changes that keep every option, report and JSON field working as before. |
| **Minor** (0.3.0) | New features. Until 1.0.0, also any change that can break a script: a CLI option or a JSON field renamed or removed, a code that changes. The changelog says so under *Changed*. |
| **Beta** (0.3.0-beta.1) | A bigger feature to try before the stable version. npm publishes it to the `next` tag (`npx @red-king-software/gambit@next`), so `npx` keeps installing the stable one. |
| **Major** (1.0.0, 2.0.0) | 1.0.0 once the CLI options and the JSON format are promised not to break. After that, a major version for any change that breaks them. |

Each planned version has a milestone, and every pull request users will notice adds a line under
*Unreleased* in `CHANGELOG.md`.

## Releasing (maintainers)

1. From a clean checkout, run `npm run release -- patch`, `minor`, `major` or `beta`. It starts
   from `origin/main`, makes the branch `release/v<version>` with the new version in
   `package.json` and `package-lock.json` and, for a stable version, the *Unreleased* changes moved
   under a heading with the version and the date, with the comparison links. Then it commits,
   pushes and opens the release pull request with your git identity and `gh` login. A beta leaves
   the changelog as it is: its notes are the *Unreleased* changes. `npm run release -- minor
   --dry-run` shows the version and the notes without changing anything.
2. Merge the release pull request when CI passes.
3. The Tag release workflow tags the merged commit (`v0.3.0`), publishes the GitHub release with
   the changelog entry as notes (a beta as a pre-release) and starts the Release workflow. Release
   checks that the tag matches `package.json`, runs the checks and publishes to npm with
   provenance.

Publishing a GitHub release by hand, or starting the Release workflow from the Actions tab for a
tag, also publishes it. A version already on npm is not published again.

The workflow publishes with npm trusted publishing: on npmjs.com, the package trusts this
repository's `release.yml` in the `npm` environment, which only runs for `v*` tags. There is no npm
token in the repository. If the workflow file or the environment is renamed, the trusted publisher
on npmjs.com has to be created again, since its fields cannot be changed. Release tags cannot be
moved or deleted, and a published GitHub release keeps its tag and files.

## How the repository is protected (maintainers)

- `main` changes only through squash-merged pull requests with the four CI jobs passing. If the CI
  matrix changes, update the required checks in the "Protect main" ruleset.
- Workflows pin each action to a commit, check out without keeping the token and get a read-only
  token unless a job asks for more. Only actions from GitHub itself may run.
- Dependabot proposes updates weekly, a week after each version comes out. It skips major
  versions of `@types/node`, which move by hand with the supported Node versions. CodeQL scans
  the code and the workflows. Secret scanning blocks pushes that contain a token.
- Workflows from first-time and outside contributors wait for a maintainer's approval.
