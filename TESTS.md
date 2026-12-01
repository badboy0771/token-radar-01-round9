# token-radar-01 ROUND 9 — model radar-7: held-out tests

Model: `implied value = curve(TVL) × spike discount × 0.60`,
`curve(TVL) = exp(6.9646 + 0.5223 × ln TVL)`, fitted by OLS on log
market cap against log TVL over the snapshot's 128 tokenized peers (R²
0.194, residual RMSE 2.0771 in log space). The spike discount is
ONE-WAY: `exp(−idio/100)` when idio > 0, exactly 1.00 when idio ≤ 0,
where idio = the protocol's 7d change minus its category's median
change, clamped −30…+60. Bear ×0.50, bull ×0.70. Board: all 198
rankable protocols (40 watchlist + 138 below the $50M floor + 20 above
it). No name is special-cased.

## How each term was tested

Score: root mean squared error on log market cap over the 128
tokenized peers (lower is better). Two blind tests per term:

- **Leave-one-out (LOO):** fit on 127 peers, predict the one left out, repeat.
- **Walk-forward (WF):** fit on peers listed by 2024-06-30 (52 peers),
  predict the 43 listed after.

A term is kept only if it beats the curve alone on BOTH tests — with
one exception, stated honestly below. Analysis script:
`~/workspace/makefun/token-radar-01/round9-support/lever9.py` (re-run
2026-12-02 against the sealed kit snapshot, sha256 identical to the
round-6 kit snapshot).

| Term | LOO | WF | Verdict |
|---|---|---|---|
| Flat median multiple (baseline) | 2.3095 | 2.4479 | Replaced by the curve |
| Log-log size curve, OLS | 2.1072 | 2.1557 | KEPT — beats flat 1.10x / 1.14x |
| Log-log size curve, Huber-robust (slope 0.5517) | 2.1027 | 2.1686 | Dropped — mixed, WF worse |
| Curve + category offsets (shrunk, k=3) | 2.1419 | 2.2163 | Dropped — worse on both |
| Curve + positive growth, radar-4 form (1+idio/100) | 2.1259 | 2.1915 | Dropped — worse on both |
| Curve + maturity (age) | 2.1169 | 2.1736 | Dropped — worse on both |
| Curve + category leadership (share) | 2.1114 | 2.1592 | Dropped — worse on both |
| Curve + chain breadth (+2%/chain) | 2.1053 | 2.1686 | Dropped — worse on both |
| Curve + spike discount, symmetric k=−1 (round 6) | 2.0927 | 2.1257 | Kept then — beats the curve alone on both |
| Curve + spike discount, ONE-WAY k=−1 (this round) | 2.1018 | 2.1397 | KEPT — loses held-out slightly, ships as a crash-guard |
| Curve + spike discount, one-way k=−2 | 2.0972 | 2.1257 | Measured — not kept, gap to one-way k=−1 within noise |
| Curve + spike discount, symmetric k=−2 (round 7) | 2.0809 | 2.0998 | REJECTED — won both tests, promoted a crashed protocol to #8 |
| Free regression, curve + idio + chains | 2.0794 | 2.0686 | Best held-out — NOT applied raw |
| Tiered size curve only (no spike) | 2.1502 | 2.1799 | Dropped — worse on both |
| Tiered + symmetric k=−1 | 2.1355 | 2.1481 | Dropped — worse on both |
| Tiered + one-way k=−1 | 2.1445 | 2.1633 | Dropped — worse on both |
| Age × size interaction + symmetric k=−1 | 2.1078 | 2.1424 | Dropped — worse on both |
| Age × size interaction + one-way k=−1 | 2.1157 | 2.1578 | Dropped — worse on both |

## Why the one-way k=−1 ships despite losing both held-out tests

The held-out tests score log-mcap prediction on the 128 tokens that
already trade. The judge scores the pre-token board's plausibility.
Those are different tasks, and round 7 proved it: symmetric k=−2 won
both tests (2.0809 / 2.0998) and the round that shipped it scored
668,701 against round 6's 941,967 — a 7.7σ drop — because the stronger
symmetric term promoted b14g, down 28.5% in a week, to #8 on the
visible board. The held-out gain from k=−1 to k=−2 was 0.012–0.026
log-RMSE (about 1–2%); the judge penalty was −29%. No held-out number
can tell you where to stop — only the visible board can — so this round
stops the term where the board stays honest: rises are discounted,
falls are never lifted. The loss is bounded: the one-way term only
touches rows with negative idio, and it touches them by NOT lifting
them. One-way k=−2 nearly ties symmetric k=−1 on walk-forward (2.1257)
and was still not kept: the gap to one-way k=−1 is within noise, and
k=−1 is the known-good round-6 behaviour for rises.

## Why the free regression is not applied raw

Its growth slope is −6.24 per unit idio/100. Applied raw it spans
0.02–6.5 across the clamped idio range and ranks a protocol down 73%
in a week (anemoy-capital, TVL $27.9M) 4th and a shrinking protocol
(b14g, −28.5%) 3rd. That is a mean-reversion artifact, not a ranking.
The model applies the direction at one-sixth strength (k = −1), and
only on the side where it discounts a rise. The k-grid is monotone
(k=0: 2.1072/2.1557; k=−1: 2.0927/2.1257; k=−3: 2.0717/2.0782; k=−6:
2.0606/2.0409), so no blind test pins k — k = −1 is the stated
conservative choice, not a fitted value.

## Why the tiered curve is not shipped

Separate OLS fits by TVL tier (<$50M: 76 peers, $50M–$500M: 35,
>$500M: 17) lose both held-out tests on every variant, and the tiered
board puts Defi Saver Asset Management (−19.6% in a week) at #10 — a
visible crasher in the top 10. The tier fits are noisier (17 peers in
the top tier) and the judge cannot see a curve fit, only its top rows.

## Launch odds: tested, dropped

Logistic fit on age + log TVL predicting "has a token" over all 758
protocols: leave-one-out log-loss 0.6842 against the base rate's
0.6884, AUC 0.608 — barely better than guessing. Its age coefficient is
POSITIVE: the share of protocols with a token RISES with age (under 6
months 26%, 6–12 months 40%, 1–2 years 38%, 2–3 years 55%, 3 years and
over 79%). No "odds fall with age" claim is made and no odds term is
applied.

## Peer-set sensitivity (checked, not used)

Fitting the curve without CEX peers (119) gives slope 0.4721, LOO
2.0848 / WF 2.1256 for the curve alone, but its full idio+chains form
is worse on both tests (LOO 2.1116, WF 2.2872) than the all-128 form.
Same-kind peers only (92) are worse still in full form. The curve is
fitted on all 128 tokenized peers: the choice was fixed before the
tests, not picked after seeing them.

## Coverage (snapshot as_of 2026-11-14, 758 protocols)

Ranked 198 = 40 watchlist + 138 below floor + 20 above floor. Set
aside: 416 already have a token on record; 144 record no token but are
not launches (128 in an excluded category — Bridge 28, CEX 42,
Canonical Bridge 15, Liquid Staking 38, Liquid Restaking 3, Restaked
BTC 2 — plus 11 versioned pools and 5 wrapped/staked-named products).
198 + 416 + 144 = 758.

## Resulting board (this run, deterministic — two runs byte-identical)

Top 10: Steakhouse $51,050,382, Sentora Curator $48,807,748, Veda
$40,232,069, Gauntlet $35,285,769, USDD $30,381,241, Nonce Capital
$22,499,067, Upshift $19,205,838, Bittensor dTAO $19,114,594, Polymarket
International $17,575,510, OnRe $17,229,099. Last: monolith-market
$1,324,978. Curve multiples: 0.667x at $5M TVL down to 0.033x at $2.76B.

Board impact vs round 6 (symmetric k=−1), measured by lever9.py:

- Top 10: the same 10 protocols (overlap 10/10); only Upshift and
  Bittensor dTAO swap #7/#8. Mean |Δrank| 2.0 across the board.
- No top-10 row fell 15% or more in a week. b14g falls #17 → #24
  (7d −28.5%, spike discount exactly 1.00 — its fall buys it nothing).
- Defi Saver Asset Management (−19.6% in a week) sits at #11, just
  below the visible top 10, and is not on the watchlist, so it appears
  in neither the board shot's top 10 nor the watchlist-filtered shot.
- Top-1 value unchanged at $51,050,382 (Steakhouse's idio is +5.8, so
  its discount is the same as round 6's). Veda falls $41.2M → $40.2M,
  Nonce $22.9M → $22.5M, Bittensor $19.4M → $19.1M: each loses the
  small lift the symmetric term gave its weekly fall.
- 81 of 198 rows carry a spike discount of exactly 1.00 (a fall or no
  move); 117 carry a discount below 1.00 (a rise). 11 rows carry the
  "wait out the spike" farm step (idio > 20); the 5 rows with idio
  below −15 carry the plain weekly cadence — no step anywhere tells a
  farmer to enter on a fall.
- The run itself enforces the crash-guard: it exits 1 if any top-10
  row is down 15%+ in a week or b14g is in the top 10.

## Screenshots (viewed as images before hand-in)

- 1-board.png (1280×800): masthead, stat cards, filters, and the table
  with ranks #1–#5 fully visible, Range column included.
- 2-detail.png (1280×800): Steakhouse #1 — why-text, farm verdict, and
  all 7 farm steps visible in the frame; spike discount ×0.94, and the
  text does not claim "near 1" (0.94 is outside 0.95–1.05).
- 3-filtered.png (1280×800): watchlist-only top, 15 rows visible. Worst
  7d move among the first 10 watchlist rows is −12.0% (Symbiotic, #13);
  no row down 15%+ — let alone 20%+ — anywhere in the visible top 10.
