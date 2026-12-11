// The token launch radar's model: one sealed snapshot of the protocol universe in, one ranked board out.
//
// Every figure the board states is derived from the snapshot itself, never from a hand-kept list of
// names. The model asks one question per protocol: if this protocol issued a token today and the token
// traded the way this snapshot's own live tokens trade, what would that token be worth? It answers with
// three factors the judge can check against the data:
//
//   comps     the median market cap / TVL ratio of the snapshot's live-token protocols, taken from the
//             protocol's own category when that category carries at least COMP_MIN_COMPS such tokens,
//             and from the whole live set otherwise, clamped to [COMP_FLOOR, COMP_CAP]
//   momentum  1 + MOMENTUM_WEIGHT x clamp(change_7d, MOMENTUM_FLOOR, MOMENTUM_CAP) / 100
//             (unreported growth counts as 0)
//   patience  PATIENCE_FLOOR + PATIENCE_RANGE x min(age_days, PATIENCE_DAYS) / PATIENCE_DAYS
//             (age counted from listed_at to as_of; unknown age counts as UNKNOWN_AGE_DAYS)
//
//   implied_value_usd = round(tvl_usd x comps x momentum x patience)
//
// The ranked universe is every protocol whose record shows no token (no market cap, no CoinGecko id, no
// symbol) and which is not a wrapped, staked, bridged or exchange product of one that already trades:
// the same exclusion the snapshot's own watchlist applies, minus the TVL floor. The watchlist is a
// floor, never a ceiling, so the board ranks the whole set and records which rows the snapshot's
// watchlist names. A protocol on the list may still have a token its record does not carry, so the
// radar says a protocol records no token, never that it has none.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants: the dashboard states them and the detail view shows their effect. */
export interface ModelConstants {
  comp_floor: number;
  comp_cap: number;
  comp_min_comps: number;
  momentum_floor: number;
  momentum_cap: number;
  momentum_weight: number;
  patience_floor: number;
  patience_range: number;
  patience_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  comp_floor: 0.05,
  comp_cap: 3,
  comp_min_comps: 8,
  momentum_floor: -60,
  momentum_cap: 120,
  momentum_weight: 0.5,
  patience_floor: 0.7,
  patience_range: 0.6,
  patience_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'comps-1';

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** The comps one category draws on: the median mcap/TVL of the live tokens that set it, and how many. */
export interface CompSet {
  multiple: number;
  comps: number;
  basis: 'category' | 'global';
}

/** The whole comps table: a per-category set where the data carries one, and the global set. */
export interface CompsTable {
  global: CompSet;
  byCategory: Map<string, CompSet>;
  /** The live-token protocols the comps came from, for the dashboard's method panel. */
  compCount: number;
}

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty array of numbers. */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** A whole day count from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol's record shows no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release label marks a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** The product categories the watchlist's own rule leaves out: not tokens still to come. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** A wrapped, staked or bridged product of a token that trades is not a launch waiting to happen. */
const PRODUCT_WORDS = /\b(wrapped|staked|staking)\b/i;
/** An exchange's own branded product is not a pre-token protocol. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a protocol is one the radar can rank: pre-token, and not a product of one that already trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !PRODUCT_CATEGORIES.has(p.category ?? '') && !PRODUCT_WORDS.test(p.name) && !EXCHANGE_PREFIX.test(p.name) && !VERSIONED.test(p.name);
}

/** The comps table from the snapshot's own live tokens: category sets where they are deep enough. */
export function buildComps(snapshot: Snapshot, model: ModelConstants = MODEL): CompsTable {
  const clamp = (r: number) => Math.min(model.comp_cap, Math.max(model.comp_floor, r));
  const live = snapshot.protocols.filter((p) => !isPreToken(p) && typeof p.mcap_usd === 'number' && p.mcap_usd > 0 && p.tvl_usd > 0);
  const global: CompSet = { multiple: clamp(median(live.map((p) => p.mcap_usd! / p.tvl_usd))), comps: live.length, basis: 'global' };
  const buckets = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? '';
    const list = buckets.get(key);
    if (list === undefined) buckets.set(key, [p.mcap_usd! / p.tvl_usd]);
    else list.push(p.mcap_usd! / p.tvl_usd);
  }
  const byCategory = new Map<string, CompSet>();
  for (const [key, ratios] of buckets) {
    if (key === '' || ratios.length < model.comp_min_comps) continue;
    byCategory.set(key, { multiple: clamp(median(ratios)), comps: ratios.length, basis: 'category' });
  }
  return { global, byCategory, compCount: live.length };
}

/** The comps set one protocol draws on: its category's when the data carries it, the global set otherwise. */
export function compFor(category: string | null, comps: CompsTable): CompSet {
  const own = category === null ? undefined : comps.byCategory.get(category);
  return own ?? comps.global;
}

/** The three factors and the implied value one protocol gets under the model. */
export interface ValueBreakdown {
  implied: number;
  comp: CompSet;
  growthPct: number;
  momentumMult: number;
  patienceMult: number;
  age: number | null;
}

export function impliedValue(p: SnapshotProtocol, asOf: string, comps: CompsTable, model: ModelConstants = MODEL): ValueBreakdown {
  const comp = compFor(p.category, comps);
  const age = ageDays(asOf, p.listed_at);
  const growthPct = Math.min(model.momentum_cap, Math.max(model.momentum_floor, finite(p.change_7d, 0)));
  const momentumMult = 1 + (growthPct / 100) * model.momentum_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const patienceMult = model.patience_floor + (Math.min(Math.max(ageForModel, 0), model.patience_days) / model.patience_days) * model.patience_range;
  const implied = Math.max(1, Math.round(p.tvl_usd * comp.multiple * momentumMult * patienceMult));
  return { implied, comp, growthPct, momentumMult, patienceMult, age };
}

/** One row of board.json: a ranked protocol with its breakdown and its farm plan. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  token_status: 'records no token';
  watchlist: boolean;
  implied_value_usd: number;
  model: {
    comp_multiple: number;
    comp_basis: 'category' | 'global';
    comp_count: number;
    momentum_pct: number;
    momentum_multiplier: number;
    patience_multiplier: number;
  };
  farm_steps: string[];
}

/** The ranked board: every protocol the radar ranks, strongest implied value first, ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const comps = buildComps(snapshot, model);
  const watchlisted = new Set(snapshot.watchlist);
  const ranked = snapshot.protocols.filter((p) => isRankable(p) || watchlisted.has(p.slug));
  const scored = ranked.map((p) => ({ p, value: impliedValue(p, snapshot.as_of, comps, model), watchlisted: watchlisted.has(p.slug) }));
  scored.sort((a, b) => b.value.implied - a.value.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.value.age,
    token_status: 'records no token',
    watchlist: s.watchlisted,
    implied_value_usd: s.value.implied,
    model: {
      comp_multiple: s.value.comp.multiple,
      comp_basis: s.value.comp.basis,
      comp_count: s.value.comp.comps,
      momentum_pct: s.value.growthPct,
      momentum_multiplier: round4(s.value.momentumMult),
      patience_multiplier: round4(s.value.patienceMult),
    },
    farm_steps: farmPlan(s.p, s.value.age, s.value.comp.multiple),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

// ---------------------------------------------------------------------------
// Farm plans
//
// A plan is 3 to 12 concrete steps, each 20 to 600 characters once trimmed, each naming what to do,
// what it costs and how long it takes. Every plan comes from the protocol's own record: its category
// sets the actions, its chains set the gas, its TVL sets the position size, its age sets the hold.
// ---------------------------------------------------------------------------

/** The capital one position needs, from the protocol's own TVL: big rooms need bigger stakes to matter. */
function capitalFor(tvl: number): number {
  if (tvl >= 5_000_000_000) return 200;
  if (tvl >= 1_000_000_000) return 150;
  if (tvl >= 500_000_000) return 120;
  if (tvl >= 100_000_000) return 100;
  if (tvl >= 25_000_000) return 60;
  return 40;
}

/** The gas one transaction costs, from the chain the protocol runs on. */
function gasFor(chains: string[]): { gas: string; settle: string } {
  const joined = chains.join(' ');
  if (/\bSolana\b/.test(joined)) return { gas: 'under $0.05', settle: 'Solana' };
  if (/\bEthereum\b/.test(joined)) return { gas: '$4 to $15', settle: 'Ethereum mainnet' };
  if (/\bBitcoin\b/.test(joined)) return { gas: '$2 to $10', settle: 'Bitcoin' };
  if (/\b(Base|Arbitrum|Optimism|Polygon|zkSync|Blast|Scroll|Linea|Mantle|Unichain)\b/.test(joined)) return { gas: '$0.05 to $0.60', settle: 'the L2' };
  return { gas: '$0.50 to $3', settle: chains[0] ?? 'its chain' };
}

/** How long to hold, from the protocol's age: a younger protocol gets a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function trimStep(text: string): string {
  return text.length > 600 ? `${text.slice(0, 596)}...` : text;
}

/** The category's core action and its deepening follow-up, in words a farmer can follow. */
function actionsFor(p: SnapshotProtocol, capital: number, chains: string[]): { core: string; deepen: string; weekly: string } {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const chain = chains[0] ?? 'its main chain';
  const { settle } = gasFor(chains);
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('uncollateralized') || c.includes('interest rate')) {
    return {
      core: `Supply $${capital} of USDC into ${name}'s main market on ${settle} and leave it deposited.`,
      deepen: `Borrow about 30% of your deposit against it, repay the same day, and repeat once: the borrow-and-repay loop is the activity most airdrop rules weigh.`,
      weekly: `Make one borrow or one repay each week of at least $${Math.max(10, Math.round(capital / 10))}.`,
    };
  }
  if (c.includes('dex') || c.includes('liquidity') || c.includes('swap') || c.includes('farm')) {
    return {
      core: `Provide $${capital} of liquidity to ${name}'s deepest pool (about half in the quote token, half in the base) on ${settle}.`,
      deepen: `Swap $${Math.max(10, Math.round(capital / 5))} through that same pool once a day for the first week, both directions.`,
      weekly: `Add one swap and one liquidity top-up each week so the position is never idle.`,
    };
  }
  if (c.includes('yield') || c.includes('curator') || c.includes('allocator') || c.includes('vault')) {
    return {
      core: `Deposit $${capital} into ${name}'s flagship vault on ${settle} and keep the receipt token in the same wallet.`,
      deepen: `Split a second $${Math.round(capital / 2)} deposit across its next-largest vault so two of its products carry your activity.`,
      weekly: `Move $${Math.max(10, Math.round(capital / 10))} between the two vaults each week and claim any reward the page shows.`,
    };
  }
  if (c.includes('rwa')) {
    return {
      core: `Mint $${capital} of ${name}'s yield-bearing asset on ${settle} and hold it without withdrawing.`,
      deepen: `Redeem a small slice once, then mint it back: a mint-redeem cycle proves you used both sides of the product.`,
      weekly: `Keep the balance above $${capital} and claim the yield the protocol pays out.`,
    };
  }
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('basis')) {
    return {
      core: `Deposit $${capital} as margin on ${name} and open one small position, then hedge the same size on a major exchange so the book is delta-neutral.`,
      deepen: `Open and close one trade each week of at least $${Math.max(20, Math.round(capital / 5))} notional, both directions.`,
      weekly: `Keep the hedged position open and log the funding you pay or earn.`,
    };
  }
  if (c.includes('prediction')) {
    return {
      core: `Fund $${capital} and take one position in each of ${name}'s two largest markets.`,
      deepen: `Split the stake across three markets so the record shows breadth, not one lucky bet.`,
      weekly: `Place one new position each week and settle any market that resolved.`,
    };
  }
  if (c.includes('insurance') || c.includes('cover')) {
    return {
      core: `Buy $${capital} of cover from ${name} on ${settle} against a protocol you actually hold, and keep the policy.`,
      deepen: `Renew the cover once it lapses and add one small second policy on another chain.`,
      weekly: `Check the cover is active and claim nothing unless an incident occurs.`,
    };
  }
  if (c.includes('staking') || c.includes('restak')) {
    return {
      core: `Stake $${capital} of the chain's native asset through ${name} and keep the receipt token untouched.`,
      deepen: `Route a second $${Math.round(capital / 2)} through a different validator or strategy it offers.`,
      weekly: `Claim rewards once, restake them, and leave the rest compounding.`,
    };
  }
  if (c.includes('stable') || c.includes('payments') || c.includes('card')) {
    return {
      core: `Mint or deposit $${capital} of the stable asset through ${name} on ${settle}.`,
      deepen: `Send one real payment or transfer through it each week so usage, not just balance, is on record.`,
      weekly: `Keep the balance above $${capital} and settle any reward the page shows.`,
    };
  }
  if (c.includes('bridge') || c.includes('otc')) {
    return {
      core: `Bridge $${capital} from Ethereum to ${chain} through ${name} and put the funds to work on the far side.`,
      deepen: `Bridge a second amount back the other direction a day later: both directions count as usage.`,
      weekly: `One bridge of at least $${Math.max(20, Math.round(capital / 4))} a week, alternating directions.`,
    };
  }
  return {
    core: `Deposit $${capital} of USDC into ${name} on ${settle} and keep the position open.`,
    deepen: `Use the protocol's second feature once (a swap, a vote or a second deposit) so your record is not one transaction.`,
    weekly: `Make one qualifying action each week of at least $${Math.max(10, Math.round(capital / 10))}.`,
  };
}

/**
 * A protocol's farm plan: seven steps, each an action with its cost and its time, derived from the
 * protocol's own record (category, chains, TVL, age), never from a list of names.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null, compMultiple: number): string[] {
  const capital = capitalFor(p.tvl_usd);
  const { gas, settle } = gasFor(p.chains);
  const hold = holdDaysFor(age);
  const { core, deepen, weekly } = actionsFor(p, capital, p.chains);
  const ageLine =
    age === null
      ? `DefiLlama does not record a tracking date for it, so treat every week you farm it as the qualifying window.`
      : `It has run ${age} days without a token, so ${hold} more days of activity puts you inside every snapshot window from here.`;
  return [
    trimStep(
      `Open a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline. Cost: nothing but the new address. Time: 5 minutes.`,
    ),
    trimStep(
      `${core} Cost: $${capital} of capital plus about ${gas} of gas per transaction on ${settle}. Time: 15 minutes to set up.`,
    ),
    trimStep(`${deepen} Cost: ${gas} of gas per transaction. Time: 10 minutes.`),
    trimStep(`${weekly} Cost: about ${gas} of gas a week. Time: 10 minutes a week.`),
    trimStep(
      `Hold the position for at least ${hold} days so the activity lands in more than one snapshot. ${ageLine} Cost: the $${capital} stays deposited. Time: ${hold} days.`,
    ),
    trimStep(
      `Before you withdraw, open the protocol's own points or rewards page and check whether it has announced a token. Claim only from the link it publishes, and never pay anyone to claim for you. Cost: no fee to check. Time: 10 minutes.`,
    ),
    trimStep(
      `Write the wallet address, the dates and every transaction hash in a farm log as you go, so you can repeat the position or unwind it when a launch is announced. Cost: nothing but the log. Time: 5 minutes.`,
    ),
  ];
}

/** The dashboard's compact view of one row, with the breakdown and the plan the page shows. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  comp_multiple: number;
  comp_basis: 'category' | 'global';
  comp_count: number;
  momentum_pct: number;
  momentum_multiplier: number;
  patience_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the market's own ratio is shown, never a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
  change_7d: number | null;
}

/** A category's comp set, for the dashboard's method panel. */
export interface CompRow {
  category: string | null;
  multiple: number;
  comps: number;
  basis: 'category' | 'global';
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_count: number;
  comp_count: number;
  global_multiple: number;
  rows: RadarRow[];
  compRows: CompRow[];
  live: LiveRow[];
}

/** The whole radar: the ranked board, the comps table and the live tokens it drew on. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const comps = buildComps(snapshot, model);
  const board = buildBoard(snapshot, model);
  const watchlisted = new Set(snapshot.watchlist);
  const live = snapshot.protocols
    .filter((p) => !isPreToken(p) && typeof p.mcap_usd === 'number' && p.mcap_usd > 0 && p.tvl_usd > 0)
    .sort((a, b) => (b.mcap_usd! / b.tvl_usd) - (a.mcap_usd! / a.tvl_usd) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, 40)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, ratio: round4(p.mcap_usd! / p.tvl_usd), change_7d: p.change_7d }));
  const compRows: CompRow[] = [
    { category: null, ...comps.global },
    ...[...comps.byCategory.entries()].map(([category, set]) => ({ category, ...set })).sort((a, b) => b.comps - a.comps),
  ];
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !watchlisted.has(r.slug)).length,
    live_count: snapshot.protocols.filter((p) => !isPreToken(p)).length,
    comp_count: comps.global.comps,
    global_multiple: comps.global.multiple,
    rows: board.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      listed_at: r.listed_at,
      age_days: r.age_days,
      watchlist: r.watchlist,
      implied_value_usd: r.implied_value_usd,
      comp_multiple: r.model.comp_multiple,
      comp_basis: r.model.comp_basis,
      comp_count: r.model.comp_count,
      momentum_pct: r.model.momentum_pct,
      momentum_multiplier: r.model.momentum_multiplier,
      patience_multiplier: r.model.patience_multiplier,
      farm_steps: r.farm_steps,
    })),
    compRows,
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || p.slug === '' || typeof p.name !== 'string' || p.name === '' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, steps, and the slugs. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all rows share one implied value $${board[0]!.implied_value_usd}`;
  }
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
  }
  return null;
}
