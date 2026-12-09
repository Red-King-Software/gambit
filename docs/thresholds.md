# Thresholds

Gambit gives every app and third-party tag a weight (very heavy, heavy, a bit heavy or light) and
the whole page a verdict (apps are too heavy, heavy or light). It also rates the page numbers as
good, needs work or poor. This document explains the numbers behind them and where they come from.
They live in [`src/grade.ts`](../src/grade.ts) and [`src/report/summary.ts`](../src/report/summary.ts).

## What is measured

- **Processor time** (Lighthouse calls it main-thread time): for each app or tag, the time the
  browser spent on its scripts (parsing, compiling, running) and on the work they triggered, as
  Lighthouse reports it in its mobile profile. Lighthouse simulates a mid-range phone with a
  processor 4 times slower than the machine running the test, so these are "phone milliseconds",
  not desktop ones.
- **Data**: bytes over the network for its requests, compressed, as they arrive.

## Weight of an app or tag

The weight is the worse of the two:

| Weight | JSON `grade` | Processor time | Data |
| --- | --- | --- | --- |
| Very heavy | `very-heavy` | 1000 ms or more | 1000 KB or more |
| Heavy | `heavy` | 500 ms or more | 500 KB or more |
| A bit heavy | `a-bit-heavy` | 150 ms or more | 200 KB or more |
| Light | `light` | less | less |

### Why these numbers

Lighthouse 13 scores "Minimize main-thread work"
as good when the *whole page* needs about 2 s (2017 ms) and as poor from 4 s, and "Avoid enormous
network payloads" as good up to about 2.6 MB (2667 KiB) and poor from about 3.9 MB (4000 KiB).
One app or tag is only one of many things on a page, so:

- **1000 ms** is half of the whole page's good processor budget, spent by one app or tag: very
  heavy.
- **500 ms** is a quarter of it: heavy.
- **150 ms** is three of the 50 ms tasks that browsers already treat as "long": a bit heavy, worth
  a look but not alarming on its own.
- **1000 KB**, **500 KB** and **200 KB** are roughly 37%, 19% and 7% of the good page payload.

### What we measured on real stores

On 4 December 2026 we ran Gambit on the home pages of
17 public, well-known Shopify stores with Liquid themes (Lighthouse 13.7, mobile profile,
one run each). Across 799 apps and tags:

| Processor time per app or tag (those with any) | Value |
| --- | --- |
| Median | 34 ms |
| 75th percentile | 182 ms |
| 90th percentile | 668 ms |
| 95th percentile | 1406 ms |

| Data per app or tag (those with any) | Value |
| --- | --- |
| Median | 17 KB |
| 75th percentile | 58 KB |
| 90th percentile | 198 KB |
| 95th percentile | 334 KB |

Of the apps and tags that used any processor time (481), 71% stayed under 150 ms, 12% reached
500 ms and 7% reached 1000 ms. Of those that downloaded anything (756), 90% stayed under 200 KB.
That is the shape we wanted: the weights point at the few that matter, not at everything on the
page.

The resulting weights were: 641 light, 89 a bit heavy, 33 heavy and 36 very heavy.

## Verdict

| Verdict | JSON `verdict` | When |
| --- | --- | --- |
| Apps are too heavy | `too-heavy` | any very heavy app or tag, or apps and tags take 50% of the processor time or more |
| Apps are heavy | `heavy` | any heavy one, or apps and tags take 25% of the processor time or more |
| Apps are light | `light` | anything else |

Only apps and tags count. The theme, the page, Shopify and the browser are in the report for
context, because they are not something you can uninstall.

The share is a whole percent: the processor time of all apps and tags together, rounded so that it
and the rest of the page add up to 100. It is the number the report shows, and the JSON keeps it
as `totals.appsPercent`, so the verdict never disagrees with what you read.

On the same stores the verdicts were 14 "too heavy" and 3 "heavy". These are large brands with many
apps and marketing tags, and their Lighthouse mobile scores were between 25 and 76, so a heavy
verdict is expected; a smaller store with a few well-built apps should land on "heavy" or "light".
The two headless storefronts in the same batch (where Gambit can only recognise vendors, not apps)
were one "heavy" and one "light".

## Page numbers

The summary rates four page numbers with the limits Lighthouse uses in its own scoring: "good"
where Lighthouse gives 0.9 or more, "poor" past its median (0.5).

| Number | Good | Needs work | Poor |
| --- | --- | --- | --- |
| Speed score | 90 or more | 50 to 89 | under 50 |
| Until the main content shows (LCP) | up to 2.5 s | up to 4 s | more than 4 s |
| Time the page cannot respond (TBT) | up to 200 ms | up to 600 ms | more than 600 ms |
| Data downloaded (whole page) | up to 2667 KB | up to 4000 KB | more than 4000 KB |

With `--desktop`, LCP and TBT use Lighthouse's desktop limits; the score and the data limits are
the same:

| Number (desktop) | Good | Needs work | Poor |
| --- | --- | --- | --- |
| Until the main content shows (LCP) | up to 1.2 s | up to 2.4 s | more than 2.4 s |
| Time the page cannot respond (TBT) | up to 150 ms | up to 350 ms | more than 350 ms |

The weight of each app and the verdict do not change with `--desktop`. They were set from mobile
measurements, where processor time is multiplied by the simulated 4x slowdown; the desktop profile
does not slow the processor down, so the same app uses roughly a quarter of the time and fewer
apps cross the limits. We have not measured enough desktop runs to set separate limits.

## Comparing two reports

`gambit compare` puts two reports of the same page side by side. Each report is usually one
Lighthouse load, and two loads of the same page with nothing changed already differ. To size that
noise we loaded 17 of the stores above twice, 20 to 30 minutes apart, on the same machine and
network, with the mobile profile, and compared the two loads of each store. We have not measured
this noise for `--desktop` yet.

| Number | Typical difference (median) | 9 of 10 stores within | Margin Gambit uses |
| --- | --- | --- | --- |
| Speed score | 2 points | 10 points | 10 points |
| Until the main content shows (LCP) | 14% | 46% | 50% |
| Time the page cannot respond (TBT) | 26% | 66% | 70% |
| Data downloaded | 0.7% | 2.7% | 5% |
| Processor time | 10% | 22% | 25% |
| Share of apps and tags | 1.4 points | 2.6 points | 5 points |

Percentages are of the value in the first report. The share of apps and tags could only be checked
on the scripts found by URL in both loads, so its margin is rounded up further. Two of the 17
stores downloaded 16% and 20% more data on the second load, so a change in data larger than the
margin can still come from the store itself (a rotating banner, a video).

For each app or tag that loaded in both reports, the margin is 50 ms or 30% of its processor time
before, whichever is larger. Of the 311 apps and tags found in both loads, 303 (97%) stayed within
it.

`--impact` with one run per measurement uses the same 25% of processor time to decide whether a
gain is within noise. With `--runs 3` or more it uses the spread between the baseline runs instead.

A change is shown as "within noise" when it is no bigger than the margin. That does not mean
nothing changed: it means one load of each is not enough to tell. Make both reports on the same
machine and network, and repeat them if the result matters.

## Theme and media files

The *Theme and media* section weighs each file of the theme's code and each image, video and font
with the same limits as an app or tag: 150, 500 and 1000 ms of processor time, or 200, 500 and
1000 KB of data. They are a starting point. Whether a single image, video or font needs limits of
its own is still to be checked on real stores (issue #65). The section never changes the verdict.

## Caveats

- These figures describe one sample of well-known stores on one day. They are not a benchmark and
  we do not publish per-store results.
- Lighthouse results vary between runs (network, CPU load of the machine running the test). An app
  near a threshold can change weight from one run to the next.
- If you have better data, open an issue: the thresholds are meant to be tuned, and changes will be
  noted in the changelog.
