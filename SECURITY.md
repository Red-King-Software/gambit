# Security policy

## Reporting a vulnerability

Please do not open a public issue, discussion or pull request for a security problem.

Report it privately from the repository's **Security** tab, with **Report a vulnerability**. Only
the maintainers can read the report. Include what you ran, what happened and, if you can, a
minimal example (a store URL or a saved Lighthouse result).

We will confirm that we received it, keep you informed while we work on a fix, and credit you in
the release notes unless you prefer otherwise.

## Supported versions

Fixes go into the latest release. Gambit is at 0.x, so there are no long-term support branches:
update to the latest version to get them.

## What counts

Gambit loads a web page in Chrome and writes reports from what the page sends back, so the store
being measured is untrusted input. Examples of what we want to hear about:

- Anything from a store that ends up running as code in the HTML report (the report must escape
  everything that comes from the page).
- A way for a page, a URL or a command line value to run commands or write files outside the
  report paths on the machine running Gambit.
- A published package that does not match this repository (the npm package is published with
  provenance from GitHub Actions; `npm audit signatures` checks it).

Problems in Lighthouse or Chrome themselves should go to those projects.
