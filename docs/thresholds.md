# Thresholds

Gambit gives every app and third-party tag a chess annotation and the whole page a verdict. This
document explains the numbers behind them and where they come from. They live in
[`src/grade.ts`](../src/grade.ts).

## What is measured

- **Main-thread time**: for each piece, the time the browser spent on its scripts (parsing,
  compiling, running) and on the work they triggered, as Lighthouse reports it in its mobile
  profile. Lighthouse simulates a mid-range phone with a CPU 4 times slower than the machine
  running the test, so these are "phone milliseconds", not desktop ones.
- **Transferred**: bytes over the network for the piece's requests, compressed, as they arrive.

## Annotations

The annotation is the worse of the two:

| Mark | Name | Main thread | Transferred |
| --- | --- | --- | --- |
| `??` | Blunder | 1000 ms or more | 1000 KB or more |
| `?` | Mistake | 500 ms or more | 500 KB or more |
| `?!` | Inaccuracy | 150 ms or more | 200 KB or more |
| | Good move | less | less |

### Why these numbers

**Lighthouse's own budgets for the whole page.** Lighthouse 13 scores "Minimize main-thread work"
as good when the *whole page* needs about 2 s (2017 ms) and as poor from 4 s, and "Avoid enormous
network payloads" as good up to about 2.6 MB (2667 KiB) and poor from about 3.9 MB (4000 KiB).
One app or tag is only one of many pieces on a page, so:

- **1000 ms** is half of the whole page's good main-thread budget, spent by one piece: a blunder.
- **500 ms** is a quarter of it: a mistake.
- **150 ms** is three of the 50 ms tasks that browsers already treat as "long": an inaccuracy, worth
  a look but not alarming on its own.
- **1000 KB**, **500 KB** and **200 KB** are roughly 37%, 19% and 7% of the good page payload.

**What we measured on real stores.** On 4 December 2026 we ran Gambit on the home pages of
17 public, well-known Shopify stores with Liquid themes (Lighthouse 13.7, mobile profile,
one run each). Across 799 apps and tags:

| Main thread per piece (pieces with any) | Value |
| --- | --- |
| Median | 34 ms |
| 75th percentile | 182 ms |
| 90th percentile | 668 ms |
| 95th percentile | 1406 ms |

| Transferred per piece (pieces with any) | Value |
| --- | --- |
| Median | 17 KB |
| 75th percentile | 58 KB |
| 90th percentile | 198 KB |
| 95th percentile | 334 KB |

Of the pieces that used the main thread at all (481), 71% stayed under 150 ms, 12% reached 500 ms
and 7% reached 1000 ms. Of the pieces that transferred anything (756), 90% stayed under 200 KB.
That is the shape we wanted: the marks point at the few pieces that matter, not at everything on
the page.

The resulting grades were: 641 good moves, 89 inaccuracies, 33 mistakes and 36 blunders.

## Verdict

| Verdict | When |
| --- | --- |
| Checkmate | any blunder, or apps and tags take 32 squares or more (half the board) |
| Check | any mistake, or apps and tags take 16 squares or more (a quarter of the board) |
| Good position | anything else |

Only apps and tags count. The theme, the page, Shopify and the browser are on the board for
context, because they are not something you can uninstall.

On the same stores the verdicts were 14 checkmates and 3 checks. These are large brands with many apps and
marketing tags, and their Lighthouse mobile scores were between 25 and 76, so
a heavy verdict is expected; a smaller store with a few well-built apps should land on check or a
good position. The two headless storefronts in the same batch (where Gambit can only recognise
vendors, not apps) were a check and a good position.

## Caveats

- These figures describe one sample of well-known stores on one day. They are not a benchmark and
  we do not publish per-store results.
- Lighthouse results vary between runs (network, CPU load of the machine running the test). A piece
  near a threshold can change annotation from one run to the next.
- If you have better data, open an issue: the thresholds are meant to be tuned, and changes will be
  noted in the changelog.
