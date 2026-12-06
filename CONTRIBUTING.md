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

## Labels

Issues use a `type`-style label (`bug`, `enhancement`, `documentation`...), an `area:` label for
the part of the code, and sometimes a `priority:` or `status:` label. `good first issue` marks
small, well-defined tasks.

## Reporting a security problem

Please do not open a public issue. Report it privately from the repository's Security tab
("Report a vulnerability"). [SECURITY.md](SECURITY.md) explains what to include.

## Releasing (maintainers)

1. In a pull request, set the new version with `npm version 0.2.0 --no-git-tag-version` and move
   the changes in `CHANGELOG.md` under a heading with that version and the date. Check that
   `npm version` left `publishConfig` in `package.json`: it can drop it.
2. After it is merged, publish a GitHub release from `main` with the tag `v0.2.0` and the
   changelog entry as notes. A version with a suffix (`0.2.0-beta.1`) is a pre-release.
3. The Release workflow checks that the tag matches `package.json`, runs the checks and publishes
   to npm with provenance. Pre-releases go to the `next` tag.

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
