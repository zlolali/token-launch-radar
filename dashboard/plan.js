// Launch Ledger's farm plans: what to do and when, what it costs, how long it takes and whether it pays, for one protocol.
(function (root) {
 'use strict';

 var DEFAULTS = { position: 10000, share: 0.08, farmers: 0.25, wage: 15, months: 12 };
 var BRIDGE = 0.001, CARRY = 0.04; // a bridge's fee on what it moves; a deposit's yield elsewhere, for comparison only

 /** What one transaction typically costs on a chain, in dollars: these chains by name, any other at 15 cents. */
 var GAS = {};
 'Ethereum 4.5,Bitcoin 1.2,Tron 0.4,Binance 0.05,Solana 0.01,Sui 0.01,Stellar 0.001,Bittensor 0.02,Base 0.01,Arbitrum 0.02,Optimism 0.01,Unichain 0.005,Linea 0.005,Mantle 0.002,Scroll 0.002,BOB 0.002,Ink 0.002,zkSync Era 0.01,Polygon 0.005,Avalanche 0.02,Berachain 0.02,Monad 0.01,Hyperliquid L1 0.01,Plasma 0.005,Sonic 0.01,Sei 0.001,Flare 0.005,Katana 0.01,Arc 0.01,Plume Mainnet 0.02,Robinhood Chain 0.05'.split(',').forEach((c) => { var at = c.lastIndexOf(' '); GAS[c.slice(0, at)] = +c.slice(at + 1); });
 function gasOf(chain) { return GAS[chain] != null ? GAS[chain] : 0.15; }

 /** A protocol's category picks a family: its action, a second one, a weekly one, and what moving a dollar through it costs. */
 var FAMILIES = [
  ['lend|cdp|collateral', 'Supply {plan} of a major stablecoin to {name} on {chain} and leave it there', 'Borrow a third of it back and repay the same day, then once more: a supply, a borrow and a repay each count', 'a supply, a borrow or a repay', 0],
  ['derivative|basis|leveraged|farm', 'Deposit {plan} as margin on {name} on {chain} and open one small, hedged position', 'Open and close one position a day for a week, both directions: volume is what a margin desk counts', 'a position opened and closed', 0.0006],
  ['rwa', 'Buy {plan} of {name}’s yield-bearing asset on {chain} and hold it', 'Redeem a tenth and buy it back, so both sides of the desk have seen the wallet', 'a buy and a redeem', 0.001],
  ['dex|liquidity', 'Provide {plan} to {name}’s deepest pool on {chain}, half in each side', 'Swap {tenth} through that pool once a day for a week, buying one day and selling the next', 'a swap through that pool', 0.0006],
  ['curator|allocator', 'Deposit {plan} into {name}’s curated allocation on {chain} and keep the receipt token', 'Move {tenth} between two of its curators or strategies, so the deposit is an active choice', 'a deposit or a rebalance', 0],
  ['prediction', 'Fund {plan} on {chain} and take one position in each of {name}’s two largest markets', 'Spread a second {tenth} across three more markets and let one resolve', 'a position in a market', 0],
  ['stak|restak|btc', 'Stake {plan} of the asset {name} takes on {chain} and leave the receipt token untouched', 'Route a second {tenth} through a different validator or strategy it offers', 'a stake or a vote', 0],
  ['payment|card', 'Load {plan} onto {name} on {chain} and keep the balance there', 'Send ten real payments in the first week: usage, not balance, is what a payments programme counts', 'a payment', 0.001],
  ['bridge|wrapper|stable', 'Mint or move {plan} through {name} onto {chain} and leave it there for the hold', 'Move {tenth} back the other way the next day: a bridge counts both directions', 'a transfer', 0.001],
  ['insurance|cover', 'Buy {plan} of cover from {name} on {chain} against a protocol you actually hold', 'Renew it once and add a second, smaller policy', 'a policy bought or renewed', 0.05],
  ['chain|index|governance', 'Bridge {plan} to {chain}, the chain {name} runs on, and hold its gas asset there', 'Use the chain’s own staking, voting or minting once a week', 'a stake, a vote or a mint', 0],
  ['.', 'Deposit {plan} into {name}’s flagship vault on {chain} and keep the receipt token', 'Split a second {tenth} across its next two vaults and claim whatever it offers', 'a deposit or a claim', 0]
 ].map((f) => ({ test: RegExp(f[0], 'i'), core: f[1], more: f[2], weekly: f[3], fee: f[4] }));

 var GROUPS = /\B(?=(\d{3})+(?!\d))/g;
 /** $1,234,567 by the page's own grouping: no locale, so every browser prints the same. */
 function money(n, cents) { return '$' + (cents ? n.toFixed(n < 0.1 ? 3 : 2) : String(Math.round(n)).replace(GROUPS, ',')); }
 var pct = (x) => Math.round(x * 100) + '%';
 var runFor = (days) => days === null ? 'an unrecorded time' : days < 60 ? days + ' days' : days < 365 ? Math.round(days / 30.44) + ' months' : (days / 365).toFixed(1) + ' years';

 /** Eight steps on the protocol's cheapest chain, each with its day, its cost in dollars and in words, its minutes and its transactions. */
 function plan(row, s) {
  var p = row.p, chains = p.chains.length ? p.chains : ['Ethereum'], chain = chains.slice().sort((a, b) => gasOf(a) - gasOf(b))[0], g = gasOf(chain), n = chains.length;
  var f = FAMILIES.filter((f) => f.test.test(p.cat))[0], B = s.position, W = Math.max(1, Math.round(s.months * 52 / 12)), z = money(B), week = B / 10 * f.fee + g;
  var fill = (text) => text.replace('{plan}', z).replace('{tenth}', money(B / 10)).replace('{name}', p.name).replace('{chain}', chain);
  var gas = (k) => money(g * k, true) + ' of gas', fees = (x) => x ? money(x) + ' of fees and ' : '';
  var steps = [
   { when: 'day 0', what: 'Open a fresh wallet for this farm alone and keep its seed phrase offline.', usd: 0, cost: 'nothing', time: '5 min', min: 5, tx: 0 },
   { when: 'day 0', what: 'Fund it with ' + z + ' on ' + chain + (n > 1 ? ', the cheapest of its ' + n + ' chains to act on' : ', the chain it runs on') + '.', usd: B * BRIDGE + g, cost: money(B * BRIDGE) + ' to bridge in and ' + gas(1), time: '10 min', min: 10, tx: 1 },
   { when: 'day 1', what: fill(f.core) + '.', usd: B * f.fee + 2 * g, cost: fees(B * f.fee) + gas(2), time: '15 min', min: 15, tx: 2 },
   { when: 'day 2', what: fill(f.more) + '.', usd: B * f.fee / 2 + 3 * g, cost: fees(B * f.fee / 2) + gas(3), time: '10 min', min: 10, tx: 3 },
   { when: 'weeks 1–' + W, what: 'Make one qualifying action every week: ' + f.weekly + '. Check ' + p.name + '’s own page for a token announcement, and claim only from a link it publishes.', usd: W * week, cost: money(W * week, W * week < 1) + ' in all: ' + fees(B / 10 * f.fee) + gas(1) + ' a week', time: '18 min a week', min: 18 * W, tx: W },
   { when: 'to week ' + W, what: 'Hold for all ' + W + ' weeks, the horizon of its ' + Math.round(row.odds * 100) + '% launch odds: ' + p.name + ' has run ' + runFor(p.age) + ' without a token. Not charged, and left out of the verdict: at ' + pct(CARRY) + ' the position would earn ' + money(B * CARRY * s.months / 12) + ' elsewhere.', usd: 0, cost: z + ' committed, not spent', time: W + ' weeks', min: 0, tx: 0 },
   { when: 'at launch', what: 'When a launch is announced, claim, and write down the wallet, the dates and every transaction hash.', usd: 2 * g, cost: gas(2), time: '15 min', min: 15, tx: 2 },
   { when: 'after', what: 'Unwind the position and bridge home; stay longer only if its odds still say so.', usd: B * (f.fee + BRIDGE) + 2 * g, cost: money(B * (f.fee + BRIDGE)) + ' of fees and ' + gas(2), time: '15 min', min: 15, tx: 2 }
  ];
  steps.chain = chain; steps.gas = g;
  return steps;
 }

 /** Whether the plan pays: what a launch would drop on one position, against the plan's own costs and hours.
  *  Farmers are taken to hold `farmers` of the TVL and to share the drop by what they hold. */
 function economics(row, s) {
  var steps = plan(row, s), p = row.p, B = s.position, sum = (k) => steps.reduce((t, x) => t + x[k], 0);
  var costs = sum('usd'), hours = sum('min') / 60, drop = row.implied * s.share * B / (s.farmers * p.tvl), net = drop - costs, perHour = net / hours;
  return {
   steps: steps, chain: steps.chain, gas: steps.gas, planUsd: B, weeks: Math.max(1, Math.round(s.months * 52 / 12)), txs: sum('tx'), costs: costs, hours: hours,
   drop: drop, net: net, netPerHour: perHour, carry: B * CARRY * s.months / 12,
   verdict: net <= 0 ? 'SKIP' : perHour >= s.wage ? 'FARM' : 'MARGINAL'
  };
 }

 /** The same eight steps as board.json's strings. */
 function farmSteps(row, e) { return e.steps.map((t) => t.when + ': ' + t.what + ' Cost: ' + t.cost + '. Time: ' + t.time + '.'); }

 root.LaunchLedgerPlan = { DEFAULTS: DEFAULTS, FAMILIES: FAMILIES, BRIDGE: BRIDGE, CARRY: CARRY, gasOf: gasOf, money: money, economics: economics, plan: plan, farmSteps: farmSteps };
})(typeof window !== 'undefined' ? window : globalThis);
