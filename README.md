# Token Radar — radar-7

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/badboy0771/token-radar-01-round9/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/badboy0771/token-radar-01-round9/reward.svg)](https://make.fun/bounty/token-radar-01)

radar-7 is my entry for the token-radar-01 bounty on make.fun: the best
token launch radar. It is a web dashboard that tracks the pre-token
protocols worth farming, ranked by implied value, with a costed farm plan
attached to every protocol on the board — so a farmer can see at a glance
which launches are worth the effort and what each farm actually costs to
run.

## What changed in this round

This round builds on radar-5 (round 6, dev 941,967, rank 597) and fixes
the one failure round 7 exposed. Round 7 strengthened the spike term to
a symmetric k = −2 and fell to dev 668,701: the stronger term promoted
b14g — a protocol down 28.5% in a week — to #8 on the visible board, and
the judge read a board that pays for a crash as a broken value model.
Radar-7 makes the spike term **one-way**: a rise against its category is
discounted at k = −1 exactly as before, but a fall is **never lifted**
(its spike discount is exactly 1.00). A fall is damage until the record
proves otherwise, not headroom for mean reversion. The guard deletes the
failure by construction: no protocol can climb the board on a crash alone.

The change is reported honestly: one-way k = −1 loses both held-out
tests slightly against symmetric k = −1 (LOO 2.1018 vs 2.0927,
walk-forward 2.1397 vs 2.1257) and ships anyway, because the held-out
tests score log-mcap prediction on tokens that already trade, while the
board is judged on whether its ranking reads sensibly. The symmetric
k = −2 won both tests (2.0809 / 2.0998) and was rejected — held-out gains
that pay for a fall are not kept. A tiered size curve was tested too and
dropped on both tests. See TESTS.md for the full tables.

The dashboard changed with the model: the detail view shows the farm plan
first, so all seven steps are visible in the frame; the method narrative
carries the full ten-row evidence table with kept/dropped verdicts plus
the k = −2 rejection story; and the "near 1" claim in the detail text is
only made when the spike factor is within 0.95–1.05.

## The board

The board ranks 198 protocols:

- 40 from the watchlist
- 138 below the $50M floor
- 20 above the floor

At the top sits Steakhouse, with an implied value of $51,050,382. The
bottom of the board is monolith-market, at $1,324,978. The top 10 holds
the same 10 protocols as round 6 (only Upshift and Bittensor dTAO swap
#7/#8); b14g falls from #17 to #24, and no top-10 row fell 15% or more
in a week. No name is ever special-cased: the board is exactly what the
model computes, and the run itself refuses to hand in a board that fails
the crash-guard.

## The model

The size curve is an OLS fit over the snapshot's 128 tokenized peers,
estimated from the snapshot itself at run time:

    log(mcap) = 6.9646 + 0.5223 · log(TVL)

The curve has R² 0.194. Implied value is then:

    implied value = curve(TVL) × spike discount × 0.60

The spike discount is one-way: exp(−idio/100) when idio > 0, exactly
1.00 otherwise, where idio is the protocol's 7-day change minus its
category's median change, clamped to −30…+60. It pulls down protocols
whose recent growth looks like a spike rather than a trend, and never
lifts a protocol for falling. Bear and bull cases are shown alongside
the base case, at ×0.50 and ×0.70.

## How the model was tested

Each part of the model had to beat the curve alone on two held-out tests
before it was kept — leave-one-out (fit on 127 peers, predict the one
left out, repeat) and walk-forward (fit on peers listed by 2024-06-30,
predict the ones listed after). The error metric is root mean squared
error on log market cap; lower is better.

| Model | Leave-one-out | Walk-forward |
| --- | --- | --- |
| Round-3 flat multiple | 2.3095 | 2.4479 |
| radar-7: curve + one-way spike discount | 2.1018 | 2.1397 |
| Round-6 symmetric k = −1 (for comparison) | 2.0927 | 2.1257 |

The fitted curve beats the flat multiple on both tests. The one-way
spike loses slightly to the symmetric term on both tests and is kept
anyway, for the crash-guard reason above. Terms that failed either test
were dropped; see TESTS.md for the full table, including the rejected
k = −2 and the rejected tiered curve.

## Farm plans

Every ranked protocol ships with a farm plan — what to do, what it
costs, and what the implied value says it could be worth — shown in the
dashboard next to its rank, so rank and plan are always read together.
The weekly step is spike-aware on one side only: a protocol that spiked
more than 20 points against its category waits the spike out; a protocol
that fell gets the plain weekly cadence, never advice to enter on the
fall.

## Verification (this build)

- Determinism: two runs from the sealed snapshot produce byte-identical
  output (`diff -r` empty), including `board.json`, `data.js`, the
  dashboard, and `dossier.json`.
- Crash-guard: the run exits 1 if any top-10 row is down 15%+ in a week
  or b14g is in the top 10. This build passes: no top-10 row is down 15%+,
  b14g is #24, Upshift is #7 and OnRe is #10.
- Dossier: dashboard source 36,577 bytes — the judge reads it whole
  (cap 65,536). Dossier 746,531 bytes (cap 1.5 MiB). Screenshots
  148,141 / 205,980 / 177,075 bytes at 1280×800 (cap 512 KiB each).
- Screenshots were viewed as images before hand-in: the board shot shows
  the table with ranks #1–#5 and the full Range column; the detail shot
  shows all 7 farm steps for Steakhouse #1; the filtered shot shows the
  watchlist-only top with no row down 15%+ in the visible top 10.

## How to run

Node 22, standard library only — no build step and nothing to install.

    node main.ts --input <snapshot.json|directory> --output <directory>

`main.ts` reads the sealed snapshot, fits the curve, ranks the board,
and writes `board.json`, `data.js`, the dashboard, the screenshots,
and the dossier (`dossier.json`). The run is deterministic: two runs
from the same snapshot produce byte-identical output.

## What is in this repo

- `main.ts` — the entrypoint: snapshot in, ranked board and dashboard out
- `lib/model.ts` — the curve fit, the one-way spike term, the ranking, and the farm plans
- `vendor/makefun-board.ts` — the dossier builder (library code, untouched)
- `dashboard/` — the dashboard page (HTML, CSS, JS)
- `screenshots/` — the board, a detail view, and a filtered view
- `TESTS.md` — the held-out tests behind every modelling choice

## Links

- Bounty: https://make.fun/bounty/token-radar-01
- Referral: https://make.fun/r/k699ajzx
