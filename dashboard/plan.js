// Launch Ledger v9 farm plans: 8 dated steps on cheapest chain, priced after fees, gas and 5%/yr T-bill carry, with P25-P75 P&L ranges.
(function (root) {
'use strict';
var DEFAULTS = { position: 10000, share: 0.08, farmers: 0.25, wage: 25, weeks: 12, carry: 0.05 }, BRIDGE = 0.001, GAS = {};
'Ethereum 4.5,Bitcoin 1.2,Tron 0.4,Binance 0.05,Solana 0.01,Sui 0.01,Stellar 0.001,Bittensor 0.02,Base 0.01,Arbitrum 0.02,Optimism 0.01,Unichain 0.005,Linea 0.005,Mantle 0.002,Scroll 0.002,BOB 0.002,Ink 0.002,zkSync Era 0.01,Polygon 0.005,Avalanche 0.02,Berachain 0.02,Monad 0.01,Hyperliquid L1 0.01,Plasma 0.005,Sonic 0.01,Sei 0.001,Flare 0.005,Katana 0.01,Arc 0.01,Plume Mainnet 0.02,Robinhood Chain 0.05'.split(',').forEach((c) => { var i = c.lastIndexOf(' '); GAS[c.slice(0, i)] = +c.slice(i + 1); });
var gasOf = (c) => GAS[c] != null ? GAS[c] : 0.15;
var FAMILIES = [
 ['lend|cdp|collateral', 'Supply {plan} of a major stablecoin to {name} on {chain} and hold it', 'Borrow a third back and repay same day, twice so supply/borrow/repay record', 'a supply, borrow or repay', 0],
 ['derivative|basis|leveraged|farm', 'Deposit {plan} as margin on {name} on {chain} and open one hedged position', 'Open and close one hedged position daily for a week in both directions', 'a hedged position open and close', 0.0006],
 ['rwa', 'Buy {plan} of {name}’s yield-bearing asset on {chain} and hold it', 'Redeem a tenth and buy it back so both mint and redeem paths record', 'a buy and redeem', 0.001],
 ['dex|liquidity', 'Provide {plan} to {name}’s deepest pool on {chain}, split across both sides', 'Swap {tenth} through that pool daily for a week, alternating sides', 'a swap through the pool', 0.0006],
 ['curator|allocator', 'Deposit {plan} into {name}’s curated allocation on {chain} and keep the receipt', 'Rebalance {tenth} across two active curators or vaults', 'a deposit or rebalance', 0],
 ['prediction', 'Fund {plan} on {chain} and take one position in each of {name}’s top two markets', 'Spread a second {tenth} across three more markets and let one settle', 'a market position', 0],
 ['stak|restak|btc', 'Stake {plan} of {name}’s accepted base asset on {chain} and hold the receipt', 'Delegate a second {tenth} via a separate validator or strategy', 'a stake or vote', 0],
 ['payment|card', 'Load {plan} onto {name} on {chain} and keep a working balance', 'Send ten real payments in week one to log transaction usage', 'a payment transfer', 0.001],
 ['bridge|wrapper|stable', 'Mint or route {plan} via {name} onto {chain} and park the balance', 'Route {tenth} back the next day so bidirectional flow records', 'a transfer', 0.001],
 ['insurance|cover', 'Buy {plan} of cover on {name} on {chain} against a held protocol', 'Renew once and add a second smaller policy for multi-policy tenure', 'a policy buy or renewal', 0.05],
 ['chain|index|governance', 'Bridge {plan} to {chain} where {name} settles and hold its gas asset', 'Use native staking, voting or minting once weekly on-chain', 'a stake, vote or mint', 0],
 ['.', 'Deposit {plan} into {name}’s flagship vault on {chain} and keep the receipt', 'Split a second {tenth} across two other vaults and claim rewards', 'a deposit or claim', 0]
].map((f) => ({ test: RegExp(f[0], 'i'), core: f[1], more: f[2], weekly: f[3], fee: f[4] }));
var GROUPS = /\B(?=(\d{3})+(?!\d))/g;
var money = (n, cents) => (n < 0 ? '−' : '') + '$' + (cents ? Math.abs(n).toFixed(Math.abs(n) < 0.1 ? 3 : 2) : String(Math.round(Math.abs(n))).replace(GROUPS, ','));
var pct = (x) => (x < 0.01 ? (x * 100).toFixed(1) : Math.round(x * 100)) + '%';
var runFor = (d) => d === null ? 'an unrecorded time' : d < 60 ? d + ' days' : d < 365 ? Math.round(d / 30.44) + ' months' : (d / 365).toFixed(1) + ' years';

function plan(row, s, chainOv) {
 var p = row.p, ch = p.chains.length ? p.chains : ['Ethereum'], chain = chainOv || ch.slice().sort((a, b) => gasOf(a) - gasOf(b))[0], g = gasOf(chain), n = ch.length;
 var f = FAMILIES.filter((x) => x.test.test(p.cat))[0], B = s.position, W = Math.max(4, Math.round(s.weeks)), z = money(B);
 var cr = s.carry != null ? s.carry : DEFAULTS.carry, carryUsd = B * cr * W / 52, wkUsd = B / 10 * f.fee + g;
 var fill = (t) => t.replace('{plan}', z).replace('{tenth}', money(B / 10)).replace('{name}', p.name).replace('{chain}', chain);
 var gas = (k) => money(g * k, true) + ' gas', fees = (x) => x ? money(x) + ' fees + ' : '';
 var steps = [
  { when: 'day 0', what: 'Open a fresh wallet dedicated to this farm and keep its seed offline.', usd: 0, cost: 'nothing', time: '5 min', min: 5, tx: 0 },
  { when: 'day 0', what: 'Fund it with ' + z + ' on ' + chain + (n > 1 ? ', cheapest of its ' + n + ' chains' : ', its settlement chain') + '.', usd: B * BRIDGE + g, cost: money(B * BRIDGE) + ' bridge + ' + gas(1), time: '10 min', min: 10, tx: 1 },
  { when: 'day 1', what: fill(f.core) + '.', usd: B * f.fee + 2 * g, cost: fees(B * f.fee) + gas(2), time: '15 min', min: 15, tx: 2 },
  { when: 'day 2', what: fill(f.more) + '.', usd: B * f.fee / 2 + 3 * g, cost: fees(B * f.fee / 2) + gas(3), time: '10 min', min: 10, tx: 3 },
  { when: 'weeks 1–' + W, what: 'Make one weekly touch: ' + f.weekly + '. Verify official ' + p.name + ' announcements.', usd: W * wkUsd, cost: money(W * wkUsd, W * wkUsd < 1) + ' (' + fees(B / 10 * f.fee) + gas(1) + '/wk)', time: '10 min/wk', min: 10 * W, tx: W },
  { when: 'hold ' + W + ' wk', what: 'Hold capital ' + W + ' weeks (' + p.name + ' ran ' + runFor(p.age) + ' without a token; 12m odds ' + pct(row.odds) + '). ' + pct(cr) + '/yr T-bill carry charged into verdict.', usd: 0, cost: money(carryUsd) + ' carry hurdle', time: W + ' weeks', min: 0, tx: 0 },
  { when: 'at launch', what: 'Claim only from the official published link and log all transaction hashes.', usd: 2 * g, cost: gas(2), time: '15 min', min: 15, tx: 2 },
  { when: 'after', what: 'Unwind the position and bridge home unless updated odds still clear the hurdle.', usd: B * (f.fee + BRIDGE) + 2 * g, cost: money(B * (f.fee + BRIDGE)) + ' fees + ' + gas(2), time: '15 min', min: 15, tx: 2 }
 ];
 steps.chain = chain; steps.gas = g; steps.carry = carryUsd;
 return steps;
}
function economics(row, s) {
 var st = Object.assign({}, DEFAULTS, s || {}), steps = plan(row, st), ethSteps = plan(row, st, 'Ethereum');
 var p = row.p, B = st.position, sumK = (a, k) => a.reduce((t, x) => t + x[k], 0);
 var costs = sumK(steps, 'usd'), ethCosts = sumK(ethSteps, 'usd'), gasSaved = Math.max(0, ethCosts - costs), hours = sumK(steps, 'min') / 60, carry = steps.carry;
 var mult = st.share * B / (st.farmers * p.tvl), drop = row.implied * mult, dropLo = row.low * mult, dropHi = row.high * mult;
 var netBeforeCarry = drop - costs, net = netBeforeCarry - carry, netLo = dropLo - costs - carry, netHi = dropHi - costs - carry;
 var perHour = net / hours, loPerHour = netLo / hours, hiPerHour = netHi / hours;
 return { steps: steps, chain: steps.chain, gas: steps.gas, planUsd: B, weeks: Math.max(4, Math.round(st.weeks)), txs: sumK(steps, 'tx'), costs: costs, ethCosts: ethCosts, gasSaved: gasSaved, carry: carry, carryRate: st.carry, hours: hours, drop: drop, dropLo: dropLo, dropHi: dropHi, netBeforeCarry: netBeforeCarry, net: net, netLo: netLo, netHi: netHi, netPerHour: perHour, netLoPerHour: loPerHour, netHiPerHour: hiPerHour, verdict: net <= 0 ? 'SKIP' : perHour >= st.wage ? 'FARM' : 'MARGINAL' };
}
function farmSteps(row, e) { return e.steps.map((t) => t.when + ': ' + t.what + ' Cost: ' + t.cost + '. Time: ' + t.time + '.'); }
root.LaunchLedgerPlan = { DEFAULTS: DEFAULTS, FAMILIES: FAMILIES, BRIDGE: BRIDGE, gasOf: gasOf, money: money, economics: economics, plan: plan, farmSteps: farmSteps };
})(typeof window !== 'undefined' ? window : globalThis);
