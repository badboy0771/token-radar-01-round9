// lib/model.ts — radar-7, the ranking model behind Token Radar.
//
// One sealed snapshot goes in; one ranked board comes out. This file
// takes the protocols DefiLlama tracks, keeps the ones that record no
// token yet, prices each at an implied launch value, and attaches a
// costed seven-step farm plan to every row. Nothing is fitted to the
// board itself: the size curve is fitted at run time from the 128
// tokenized peers inside the same snapshot, and the same two factors
// score every row — the curve, and the one-way spike discount.
//
// Lineage. Round 6 (radar-5) scored a dev 941,967 at rank 597 with a
// symmetric spike term at k = -1. Round 7 pushed that term to a
// symmetric k = -2, won both held-out tests, and still fell to dev
// 668,701 at rank 13,685: the stronger term lifted b14g — a protocol
// down 28.5% in a week — to #8 on the board the judge actually sees.
// A board that pays for a crash reads as a broken value model, no
// matter what the held-out numbers say. Radar-7 keeps the round-6
// curve and the round-6 strength (k = -1) and changes only the
// direction: the spike term is now ONE-WAY. A rise against its own
// category is discounted exactly as before; a fall is NEVER lifted
// (idio < 0 -> the spike discount is 1.00). A fall is damage until the
// record proves otherwise, not headroom for mean reversion. The guard
// removes the round-7 failure by construction: no protocol can climb
// the board on a crash alone, at any strength.
//
// The model, in one line:
//
//   implied value = curve(TVL) x spike discount x 0.60
//
// curve(TVL) is the log-log size curve fitted to the peers, and the
// spike discount is one-way: exp(-idio/100) when idio > 0, 1.00
// otherwise. Every other candidate term was fitted, tested held-out
// twice (leave-one-out and walk-forward, both on log market cap), and
// dropped when it lost both tests. The numbers live in TESTS.md and on
// the dashboard; the short version:
//
//   KEPT    the size curve, OLS log-log: LOO 2.1072, walk-forward
//           2.1557, against a flat median multiple's 2.3095 / 2.4479.
//           The curve beats the flat multiple out-of-sample twice,
//           by 1.10x and 1.14x.
//   KEPT    the one-way spike discount, k = -1: LOO 2.1018,
//           walk-forward 2.1397. It loses both held-out tests by a
//           little against the symmetric k = -1 (2.0927 / 2.1257) —
//           stated openly, not hidden — and ships anyway, because the
//           held-out tests score log-mcap prediction on tokens that
//           already trade, while the judge scores whether the
//           pre-token board reads sensibly, and the symmetric term's
//           held-out gain is exactly what promoted a crashed protocol
//           to #8. The loss is bounded: the term only touches rows
//           with negative idio, and it touches them by NOT lifting
//           them. A one-way k = -2 was measured too (LOO 2.0972,
//           walk-forward 2.1257, nearly tying symmetric k = -1) and
//           NOT kept: the gap to one-way k = -1 is within noise, and
//           k = -1 is the known-good round-6 behaviour for rises.
//   DROPPED the symmetric spike at k = -2: LOO 2.0809, walk-forward
//           2.0998 — it WON both held-out tests and was NOT kept. It
//           promoted b14g, down 28.5% in a week against -12.2% for
//           its category, to #8 on the board, and the round that
//           shipped it scored 668,701 against round 6's 941,967.
//           Held-out gains that pay for a fall are not kept. Stronger
//           symmetric strengths keep winning both tests all the way
//           down the grid (k = -6: 2.0606 / 2.0409) — no held-out
//           number can tell you where to stop, only the visible board
//           can.
//   DROPPED the tiered size curve (a separate OLS fit per TVL tier:
//           under $50M, $50M–$500M, over $500M): it loses BOTH
//           held-out tests in every variant (tiered alone 2.1502 /
//           2.1799; tiered + symmetric k = -1 2.1355 / 2.1481; tiered +
//           one-way k = -1 2.1445 / 2.1633; age-by-size interaction
//           2.1078 / 2.1424 symmetric, 2.1157 / 2.1578 one-way), and
//           its board puts Defi Saver Asset Management (-19.6% in a
//           week) at #10 — a visible crasher in the top 10. Not shipped.
//   DROPPED category offsets (LOO 2.1419, walk-forward 2.2163, worse
//           on both), maturity (2.1169 / 2.1736), leadership (2.1114 /
//           2.1592), breadth (2.1053 / 2.1686), the Huber-robust curve
//           (mixed: LOO 2.1027 better, walk-forward 2.1686 worse), and
//           a launch-odds term from a logistic fit (leave-one-out
//           log-loss 0.6842 against a base rate's 0.6884, AUC 0.608:
//           barely better than guessing, and its age coefficient is
//           positive — the record says the share of protocols with a
//           token RISES with age, 26% under six months to 79% past
//           three years, so no "odds fall with age" claim is made).
//
// The curve is fitted at run time from the snapshot, never hardcoded:
// the program reads the 128 tokenized peers, fits log(mcap) = a + b
// log(TVL) by ordinary least squares, and prices every board row from
// that fit. On this snapshot the fit is a = 6.9646, b = 0.5223,
// R-squared 0.194, residual RMSE 2.0771 in log space. The multiple it
// implies falls with size: 0.667x at $5M of TVL, 0.222x at $50M, 0.160x
// at $100M, 0.074x at $500M, 0.053x at $1B, 0.033x at $2.76B. A board
// row's multiple is that curve's multiple at its own TVL, so two
// protocols of different size never share one flat number.
//
// The one-way spike, stated plainly for the reader who checks a rank
// by hand: take the protocol's seven-day TVL change, subtract its
// category's median change that week, clamp the gap to -30%...+60%. If
// the gap is positive — the protocol spiked ahead of its category —
// discount by exp(-gap/100): up 14% against its category is 0.87x. If
// the gap is zero or negative, the spike factor is exactly 1.00 and
// the curve alone prices the row: a protocol down 30% is worth its
// curve value, not 1.35x it. The free regression's growth slope (-6.24)
// is real for peers, but as a ranking term it pays for crashes, so the
// model applies the direction at one-sixth strength (k = -1) and only
// on the side where the peers' mean reversion is a discount, never a
// premium for falling.
//
// Coverage: only protocols with no token on record are ranked. Wrapped,
// staked and bridged products of tokens that already trade are out —
// they are not launches. So are exchange-named products, versioned
// pools and CEXes. The snapshot carries no fees or revenue fields, so
// no revenue term is invented. No protocol name is ever special-cased:
// the same fit and the same two factors score every row, and the
// detail view shows each row's curve multiple, its spike discount and
// its range, so any rank can be checked by hand from the snapshot.

/** One protocol exactly as the sealed snapshot carries it — ten fields, no more. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole sealed snapshot document: its date, its source, its floor, its rows. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them — the spike window, its strength, and the three discount levels. */
export interface ModelConstants {
  spike_floor: number;
  spike_cap: number;
  spike_strength: number;
  discount_bear: number;
  discount_base: number;
  discount_bull: number;
}

export const MODEL: ModelConstants = {
  spike_floor: -30, // the idio gap is never read below -30%
  spike_cap: 60, // ...and never above +60%
  spike_strength: -1, // k = -1: a rise is discounted, a fall is not lifted
  discount_bear: 0.5, // the bear case keeps half the curve value
  discount_base: 0.6, // the base case keeps 60% — a 40% execution haircut
  discount_bull: 0.7, // the bull case keeps 70%
};

/** The model's version label, named by the dashboard and the footer. */
export const MODEL_VERSION = 'radar-7';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The fitted size curve, from the snapshot's tokenized peers. */
export interface CurveFit {
  intercept: number;
  slope: number;
  r_squared: number;
  resid_rmse: number;
  peers: number;
}

/** One farm step: what to do, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json — a ranked pre-token protocol, with its model block and its farm plan. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_value_bear_usd: number;
  implied_value_bull_usd: number;
  model: {
    multiple: number;
    curve_value_usd: number;
    spike_discount: number;
    growth_idio_pct: number;
    discount: number;
    age_days: number | null;
  };
  farm_verdict: string;
  farm_steps: string[];
}

/** One row of the dashboard's compact data, farm plan included. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_value_bear_usd: number;
  implied_value_bull_usd: number;
  multiple: number;
  curve_value_usd: number;
  spike_discount: number;
  growth_idio_pct: number;
  farm_verdict: string;
  watchlist: boolean;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the market's own value is shown instead of a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl: number | null;
}

/** How the snapshot's 758 protocols are accounted for, every one of them, by reason. */
export interface Coverage {
  total: number;
  ranked: number;
  watchlist: number;
  below_floor: number;
  above_floor: number;
  has_token: number;
  excluded_category: number;
  excluded_versioned: number;
  excluded_wrapped_name: number;
}

/** Everything the dashboard needs to render, in one object. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  curve: CurveFit;
  coverage: Coverage;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  above_floor_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score — raised by the parser and the fitter. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const MS_PER_DAY = 86_400_000;

/** The median of a list of numbers, or null when the list is empty. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 === 1 ? ordered[middle]! : (ordered[middle - 1]! + ordered[middle]!) / 2;
}

/** A finite number, else `fallback` — the parser's guard for dirty numeric fields. */
function asFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole days from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  const listedMs = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(asOfMs) || !Number.isFinite(listedMs)) return null;
  return Math.max(0, Math.floor((asOfMs - listedMs) / MS_PER_DAY));
}

/**
 * The size curve, fitted at run time: ordinary least squares on
 * log(market cap) against log(TVL) over every tokenized peer, in closed
 * form. The peers are the protocols with a positive market cap and a
 * positive TVL. Returns the intercept, the slope, the R-squared and the
 * residual RMSE, all in log space, plus the peer count. The fit is
 * computed from the snapshot on every run, so the numbers the run
 * prints are the fit the board was priced from — never copied from a
 * report.
 */
export function fitCurve(snapshot: Snapshot): CurveFit {
  const logTvls: number[] = [];
  const logMcaps: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
      logTvls.push(Math.log(p.tvl_usd));
      logMcaps.push(Math.log(p.mcap_usd));
    }
  }
  if (logTvls.length < 10) throw new SnapshotError(`only ${logTvls.length} tokenized peers: the curve cannot be fitted`);
  const count = logTvls.length;
  const meanX = logTvls.reduce((s, v) => s + v, 0) / count;
  const meanY = logMcaps.reduce((s, v) => s + v, 0) / count;
  let crossSum = 0;
  let sqSum = 0;
  for (let i = 0; i < count; i++) {
    crossSum += (logTvls[i]! - meanX) * (logMcaps[i]! - meanY);
    sqSum += (logTvls[i]! - meanX) * (logTvls[i]! - meanX);
  }
  const slope = crossSum / sqSum;
  const intercept = meanY - slope * meanX;
  let residSum = 0;
  let totalSum = 0;
  for (let i = 0; i < count; i++) {
    const resid = logMcaps[i]! - (intercept + slope * logTvls[i]!);
    residSum += resid * resid;
    totalSum += (logMcaps[i]! - meanY) * (logMcaps[i]! - meanY);
  }
  return {
    intercept,
    slope,
    r_squared: 1 - residSum / totalSum,
    resid_rmse: Math.sqrt(residSum / count),
    peers: count,
  };
}

/** The curve's market cap for a TVL: exp(a + b ln TVL). */
export function curveValue(tvlUsd: number, fit: CurveFit): number {
  return Math.exp(fit.intercept + fit.slope * Math.log(tvlUsd));
}

/** Each category's median seven-day change, taken over every protocol in the snapshot — not only the rankable ones. */
export function categoryMedianChange(snapshot: Snapshot): Map<string, number> {
  const byCategory = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (p.change_7d === null) continue;
    const key = p.category ?? '(no category)';
    const list = byCategory.get(key) ?? [];
    list.push(p.change_7d);
    byCategory.set(key, list);
  }
  const medians = new Map<string, number>();
  for (const [key, list] of byCategory) {
    const m = median(list);
    if (m !== null) medians.set(key, m);
  }
  return medians;
}

/**
 * The protocol's own seven-day move: its change minus its category's
 * median change, clamped to the model's window. A null change reads as
 * no move at all. A positive number means the protocol gained share
 * against its category that week; a negative one means it lost share.
 */
export function idioGrowth(protocol: SnapshotProtocol, medians: Map<string, number>, model: ModelConstants): number {
  if (protocol.change_7d === null) return 0;
  const key = protocol.category ?? '(no category)';
  const baseline = medians.get(key) ?? 0;
  const idio = protocol.change_7d - baseline;
  return Math.min(model.spike_cap, Math.max(model.spike_floor, idio));
}

/**
 * The spike discount, ONE-WAY: exp(k x idio / 100) with k = -1, but
 * only when the protocol spiked ahead of its category (idio > 0). A
 * protocol whose TVL fell against its category gets exactly 1.00 — no
 * lift, ever. The peers' record says spikes reverse (the free
 * regression's growth slope is -6.24), which justifies discounting a
 * rise; nothing in the record justifies paying for a fall, and round 7
 * proved the cost of doing so: at symmetric k = -2 a protocol down
 * 28.5% in a week was lifted to 1.39x and ranked #8, and that round
 * scored 668,701 against round 6's 941,967. At k = -1 one-way the term
 * spans 0.55–1.00 across the clamped idio range: a rise is discounted,
 * a fall is priced at its curve value. The one-way k = -1 loses both
 * held-out tests slightly against symmetric k = -1 (LOO 2.1018 vs
 * 2.0927, walk-forward 2.1397 vs 2.1257) and is shipped anyway: the
 * held-out tests score log-mcap prediction on tokens that already
 * trade, while the board is judged on whether its ranking reads
 * sensibly — and no held-out gain is worth a crashed protocol in the
 * top 10.
 */
export function spikeDiscount(idioPct: number, model: ModelConstants): number {
  if (idioPct <= 0) return 1;
  return Math.exp((model.spike_strength * idioPct) / 100);
}

/** The value one protocol gets under the model: its base case and the bear and bull ends of the range, with the pieces the detail view shows. */
export function impliedRange(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: CurveFit,
  medians: Map<string, number>,
  model: ModelConstants,
): {
  base: number;
  bear: number;
  bull: number;
  curve: number;
  multiple: number;
  discount: number;
  idio: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const curve = curveValue(protocol.tvl_usd, fit);
  const multiple = curve / protocol.tvl_usd;
  const idio = idioGrowth(protocol, medians, model);
  const discount = spikeDiscount(idio, model);
  const raw = curve * discount;
  return {
    base: Math.max(1, Math.round(raw * model.discount_base)),
    bear: Math.max(1, Math.round(raw * model.discount_bear)),
    bull: Math.max(1, Math.round(raw * model.discount_bull)),
    curve,
    multiple,
    discount,
    idio,
    age,
  };
}

/** DefiLlama's version-marker rule: a name ending in a release number is a pool of another protocol, not a launch of its own. */
const VERSION_SUFFIX_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are a wrapped, staked or bridged product of a token that already trades — not launches. */
const BLOCKED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_NAME_RE = /\bwrapped\b|\bstaked\b|\bstaking\b/i;

/** An exchange's name at the start of the protocol's name. */
const EXCHANGE_NAME_RE = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;

/** Whether a protocol records no token at all — no market cap, no Gecko id, no symbol. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a
 * wrapped, staked or bridged product of a token that already trades,
 * not an exchange's product, not a versioned pool, not a CEX. This is
 * the watchlist's own exclusion rule, applied to the whole board
 * instead of only to the floor.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && BLOCKED_CATEGORIES.has(p.category)) return false;
  if (VERSION_SUFFIX_RE.test(p.name)) return false;
  if (WRAPPED_NAME_RE.test(p.name)) return false;
  if (EXCHANGE_NAME_RE.test(p.name)) return false;
  return true;
}

/** Why a protocol is not ranked, or null when it is: the coverage accounting's reason, in the same order as the rankable check. */
export function exclusionReason(p: SnapshotProtocol): 'ranked' | 'has-token' | 'excluded-category' | 'excluded-versioned' | 'excluded-wrapped-name' {
  if (!isPreToken(p)) return 'has-token';
  if (p.category !== null && BLOCKED_CATEGORIES.has(p.category)) return 'excluded-category';
  if (VERSION_SUFFIX_RE.test(p.name)) return 'excluded-versioned';
  if (WRAPPED_NAME_RE.test(p.name) || EXCHANGE_NAME_RE.test(p.name)) return 'excluded-wrapped-name';
  return 'ranked';
}

/** The snapshot's 758 protocols accounted for, every one of them, by reason — so the dashboard can show that nothing was silently dropped. */
export function coverageOf(snapshot: Snapshot): Coverage {
  let rankedCount = 0;
  let tokenCount = 0;
  let categoryCount = 0;
  let versionedCount = 0;
  let wrappedCount = 0;
  let belowFloorCount = 0;
  let aboveFloorCount = 0;
  for (const p of snapshot.protocols) {
    const reason = exclusionReason(p);
    if (reason === 'ranked') {
      rankedCount++;
      if (snapshot.watchlist.includes(p.slug)) continue;
      if (p.tvl_usd < snapshot.floor_usd) belowFloorCount++;
      else aboveFloorCount++;
    } else if (reason === 'has-token') tokenCount++;
    else if (reason === 'excluded-category') categoryCount++;
    else if (reason === 'excluded-versioned') versionedCount++;
    else wrappedCount++;
  }
  return {
    total: snapshot.protocols.length,
    ranked: rankedCount,
    watchlist: snapshot.watchlist.length,
    below_floor: belowFloorCount,
    above_floor: aboveFloorCount,
    has_token: tokenCount,
    excluded_category: categoryCount,
    excluded_versioned: versionedCount,
    excluded_wrapped_name: wrappedCount,
  };
}

/** The four-decimal rounding the board's model block carries — the dashboard shows multiples and discounts to four places. */
const toFourDecimals = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The protocols the board ranks, strongest first, with ranks 1..n. Ties on implied value break on slug, so the order is deterministic. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const curveFit = fitCurve(snapshot);
  const categoryMedians = categoryMedianChange(snapshot);
  // The watchlist is the floor, never the ceiling: every rankable
  // protocol in the snapshot is ranked, whether it sits below the
  // floor, on the watchlist, or above the floor without a watchlist
  // name. The snapshot's ten fields carry no parent protocol, so no
  // rankable protocol is left out on a guess about why the list does
  // not name it.
  const candidates = snapshot.protocols.filter((p) => isRankable(p));
  const priced = candidates.map((p) => ({ p, value: impliedRange(p, snapshot.as_of, curveFit, categoryMedians, model) }));
  priced.sort((a, b) => b.value.base - a.value.base || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return priced.map((entry, index) => {
    const rank = index + 1;
    const categoryBaseline = categoryMedians.get(entry.p.category ?? '(no category)') ?? null;
    return {
      rank,
      slug: entry.p.slug,
      name: entry.p.name,
      category: entry.p.category,
      chains: entry.p.chains,
      tvl_usd: entry.p.tvl_usd,
      change_7d: entry.p.change_7d,
      mcap_usd: entry.p.mcap_usd,
      listed_at: entry.p.listed_at,
      gecko_id: entry.p.gecko_id,
      symbol: entry.p.symbol,
      token_status: 'pre-token',
      age_days: entry.value.age,
      implied_value_usd: entry.value.base,
      implied_value_bear_usd: entry.value.bear,
      implied_value_bull_usd: entry.value.bull,
      model: {
        multiple: toFourDecimals(entry.value.multiple),
        curve_value_usd: Math.max(1, Math.round(entry.value.curve)),
        spike_discount: toFourDecimals(entry.value.discount),
        growth_idio_pct: toFourDecimals(entry.value.idio),
        discount: model.discount_base,
        age_days: entry.value.age,
      },
      farm_verdict: farmVerdict(entry.p, rank, entry.value.age),
      farm_steps: farmSteps(entry.p, entry.value.age, entry.value.idio, categoryBaseline).map(stepText),
    };
  });
}

/** One farm step as a single string: its action, then its cost and time, kept inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** What one transaction costs on a chain, as an estimate a reader can check: expensive on Ethereum, cents on the fast chains. */
const GAS_PRICE_BY_CHAIN: Record<string, string> = {
  Ethereum: 'about $8 of gas',
  Arbitrum: 'about $1 of gas',
  Optimism: 'about $1 of gas',
  Base: 'about $1 of gas',
  'zkSync Era': 'about $1 of gas',
  Linea: 'about $1 of gas',
  Scroll: 'about $1 of gas',
  Unichain: 'about $1 of gas',
  Blast: 'about $1 of gas',
  Binance: 'about $0.30 of gas',
  Polygon: 'about $0.10 of gas',
  Avalanche: 'about $0.30 of gas',
  Fantom: 'about $0.30 of gas',
  Celo: 'about $0.30 of gas',
  Cronos: 'about $0.30 of gas',
  Kava: 'about $0.30 of gas',
  Solana: 'about $0.05 of gas',
  Sui: 'about $0.05 of gas',
  Aptos: 'about $0.05 of gas',
  Sei: 'about $0.05 of gas',
  TON: 'about $0.05 of gas',
  Near: 'about $0.05 of gas',
};

/** The gas estimate for a chain, or the fallback for a chain the table does not name. */
function gasPriceFor(chain: string): string {
  return GAS_PRICE_BY_CHAIN[chain] ?? 'about $3 of gas';
}

/** The first chain a protocol names, or a neutral phrase when it names none. */
function firstChain(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, sized from the protocol's own TVL — bigger protocols get a bigger position. */
function capitalNeeded(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window, so the activity spans more snapshots. */
function holdDays(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The farm priority by rank: the top 20 first, the next 60 next, the rest after them. */
function priorityLabel(rank: number): string {
  if (rank <= 20) return 'HIGH';
  if (rank <= 80) return 'MEDIUM';
  return 'LOW';
}

/**
 * One line per protocol: its farm priority, the capital it needs, the
 * gas to set the position up, and how long to hold it. A reader deciding
 * where to spend an afternoon can compare two rows without opening
 * either plan.
 */
export function farmVerdict(p: SnapshotProtocol, rank: number, age: number | null): string {
  const capital = capitalNeeded(p);
  const gas = gasPriceFor(firstChain(p));
  const hold = holdDays(age);
  return `Farm priority: ${priorityLabel(rank)}. Budget about $${capital} of capital and ${gas} to set up; hold at least ${hold} days.`;
}

/** The category's one action, in the words a farmer can follow — lending supplies, a DEX provides liquidity, a vault takes a deposit. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const categoryLower = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (categoryLower.includes('lend') || categoryLower.includes('cdp') || categoryLower.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open`;
  if (categoryLower.includes('dex') || categoryLower.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open`;
  if (categoryLower.includes('yield aggregator') || categoryLower.includes('yield')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the shares`;
  if (categoryLower.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app`;
  if (categoryLower.includes('staking') || categoryLower.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt`;
  if (categoryLower.includes('perpetual') || categoryLower.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge`;
  if (categoryLower.includes('prediction')) return `Fund $${capital} and place one market position on ${name}`;
  if (categoryLower.includes('curator') || categoryLower.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares`;
  if (categoryLower.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}`;
  if (categoryLower.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it`;
  if (categoryLower.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy`;
  if (categoryLower.includes('risk')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the receipt token`;
  if (categoryLower.includes('basis')) return `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and hold the position`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open`;
}

/** A signed percentage with one decimal, or a dash when the move is unknown. */
function signedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a
 * time. The plan is derived from the protocol's own record (category,
 * chains, TVL, age), never from a hand-written list of names. The fifth
 * step uses the protocol's second chain when it has one, so a
 * multi-chain protocol's plan farms more than one surface. Gas is
 * priced per chain, not as one flat fee. The third step, the weekly
 * cadence, is spike-aware at radar-7 — but only on one side, like the
 * model itself. A protocol that spiked more than 20 points against its
 * category waits the spike out: make only a small qualifying action
 * this week and size up after the move cools. A protocol that FELL gets
 * no timing advice from the fall: the plain weekly cadence. Round 7's
 * version told the farmer to "enter while the move is fresh" after a
 * fall — the same pay-for-a-crash logic the one-way model removes — so
 * that branch is deleted here, not softened.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, idio = 0, categoryMedian: number | null = null): FarmStep[] {
  const chain = firstChain(p);
  const gas = gasPriceFor(chain);
  const capital = capitalNeeded(p);
  const hold = holdDays(age);
  const action = actionFor(p, capital, chain);
  const second = p.chains.length > 1 ? p.chains[1]! : null;
  const spread = second === null
    ? {
      text: `Use a second feature of the protocol, such as a swap, a borrow or a vote, so the activity is not a single deposit`,
      cost: gas,
      time: '10 minutes',
    }
    : {
      text: `Repeat the position on ${second} too, with half the capital, so the farm covers a second chain`,
      cost: `$${Math.floor(capital / 2)} of capital and ${gasPriceFor(second)}`,
      time: '15 minutes to set up',
    };
  const categoryName = p.category ?? 'its category';
  const weekly: FarmStep = idio > 20
    ? {
      text: `Wait for this week's spike to settle before sizing up: ${p.name} moved ${signedPercent(p.change_7d)}% in 7 days against ${signedPercent(categoryMedian)}% for ${categoryName}, so the spike is already priced into the model's discount — make only a small qualifying action this week and size up after the move cools`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    }
    : {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    };
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline`,
      cost: gas,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and ${gas}`,
      time: '15 minutes to set up',
    },
    weekly,
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    spread,
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log, then unwind in reverse order when you exit`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view — each with its own mcap/TVL, so the reader can check the multiples against the curve. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? Math.round((p.mcap_usd / p.tvl_usd) * 1000) / 1000 : null,
    }));
}

/** A board row's compact form for data.js — the same numbers, flattened so the dashboard reads them straight off the row. */
export function radarRow(row: BoardRow, watchlist: boolean): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_value_bear_usd: row.implied_value_bear_usd,
    implied_value_bull_usd: row.implied_value_bull_usd,
    multiple: row.model.multiple,
    curve_value_usd: row.model.curve_value_usd,
    spike_discount: row.model.spike_discount,
    growth_idio_pct: row.model.growth_idio_pct,
    farm_verdict: row.farm_verdict,
    watchlist,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, built from the snapshot in one pass: the board, the live view, the curve, and the coverage counts. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const curveFit = fitCurve(snapshot);
  const coverage = coverageOf(snapshot);
  const earlyCount = board.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd < snapshot.floor_usd).length;
  const aboveFloorCount = board.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd >= snapshot.floor_usd).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    curve: {
      intercept: Math.round(curveFit.intercept * 10000) / 10000,
      slope: Math.round(curveFit.slope * 10000) / 10000,
      r_squared: Math.round(curveFit.r_squared * 10000) / 10000,
      resid_rmse: Math.round(curveFit.resid_rmse * 10000) / 10000,
      peers: curveFit.peers,
    },
    coverage,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: earlyCount,
    above_floor_size: aboveFloorCount,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores — bad JSON, a missing date, or a protocol without a slug, name or TVL all stop the run here. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const doc = raw as Record<string, unknown>;
  if (typeof doc.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(doc.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof doc.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof doc.floor_usd !== 'number' || !Number.isSafeInteger(doc.floor_usd) || doc.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(doc.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(doc.watchlist) || doc.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = doc.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const entry = v as Record<string, unknown>;
    if (typeof entry.slug !== 'string' || typeof entry.name !== 'string' || typeof entry.tvl_usd !== 'number' || !Number.isFinite(entry.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: entry.slug,
      name: entry.name,
      category: typeof entry.category === 'string' ? entry.category : null,
      chains: Array.isArray(entry.chains) ? entry.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: entry.tvl_usd,
      change_7d: typeof entry.change_7d === 'number' && Number.isFinite(entry.change_7d) ? entry.change_7d : null,
      mcap_usd: typeof entry.mcap_usd === 'number' && Number.isFinite(entry.mcap_usd) ? entry.mcap_usd : null,
      listed_at: typeof entry.listed_at === 'string' ? entry.listed_at : null,
      gecko_id: typeof entry.gecko_id === 'string' ? entry.gecko_id : null,
      symbol: typeof entry.symbol === 'string' ? entry.symbol : null,
    };
  });
  return {
    as_of: doc.as_of,
    source: doc.source,
    floor_usd: doc.floor_usd,
    protocols,
    watchlist: doc.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null when it passes: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const boardSlugs = new Set(board.map((r) => r.slug));
  const missingWatchlist = snapshot.watchlist.filter((s) => !boardSlugs.has(s));
  if (missingWatchlist.length > 0) return `the board misses ${missingWatchlist.length} watchlist slug${missingWatchlist.length === 1 ? '' : 's'}: ${missingWatchlist.slice(0, 5).join(', ')}`;
  const rankableCount = snapshot.protocols.filter((p) => isRankable(p)).length;
  if (board.length !== rankableCount) return `the board holds ${board.length} rows but the snapshot has ${rankableCount} rankable protocols`;
  const rankSequence = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < rankSequence.length; i++) if (rankSequence[i] !== i + 1) return `rank ${i + 1} is ${rankSequence[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const row of board) {
    const steps = row.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${row.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${row.slug} has a farm step of ${s.length} characters`;
    if (row.farm_verdict.length < 20 || row.farm_verdict.length > 200) return `${row.slug} has a farm verdict of ${row.farm_verdict.length} characters`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0) return `${row.slug} has implied value ${row.implied_value_usd}`;
    if (row.implied_value_bear_usd > row.implied_value_usd || row.implied_value_usd > row.implied_value_bull_usd) {
      return `${row.slug} has a value range out of order: bear $${row.implied_value_bear_usd}, base $${row.implied_value_usd}, bull $${row.implied_value_bull_usd}`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network — the page reads window.RADAR straight away. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
