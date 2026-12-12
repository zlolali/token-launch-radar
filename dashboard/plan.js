// Launch Ledger's farm plans: what to do and when, what it costs, how long it takes and whether it pays, from the protocol's own record.
(function (root) {
 'use strict';

 var DEFAULTS = { sizePct: 0.001, share: 0.08, haircut: 0.1, wage: 15, months: 12 };

 /** What one transaction typically costs on a chain, in dollars: these chains by name, any other at 15 cents. */
 var GAS = {};
 'Ethereum 4.5,Bitcoin 1.2,Tron 0.4,Binance 0.05,Solana 0.01,Sui 0.01,Stellar 0.001,Bittensor 0.02,Base 0.01,Arbitrum 0.02,Optimism 0.01,Unichain 0.005,Linea 0.005,Mantle 0.002,Scroll 0.002,BOB 0.002,Ink 0.002,zkSync Era 0.01,Polygon 0.005,Avalanche 0.02,Berachain 0.02,Monad 0.01,Hyperliquid L1 0.01,Plasma 0.005,Sonic 0.01,Sei 0.001,Flare 0.005,Katana 0.01,Arc 0.01,Plume Mainnet 0.02,Robinhood Chain 0.05'.split(',').forEach((c) => { var at = c.lastIndexOf(' '); GAS[c.slice(0, at)] = +c.slice(at + 1); });
 function gasOf(chain) { return GAS[chain] != null ? GAS[chain] : 0.15; }

 /** A protocol's category picks a family: the action it counts, a second one, what to repeat weekly, and what trading there costs. */
 var FAMILIES = [
  ['lend|cdp|collateral', 'Supply {plan} of a major stablecoin to {name} on {chain} and leave it there', 'Borrow about a third of it back and repay the same day, then once more: a supply, a borrow and a repay are three separate touches', 'a supply, a borrow or a repay', 0],
  ['derivative|basis|leveraged|farm', 'Deposit {plan} as margin on {name} on {chain} and open one small, hedged position', 'Open and close one position a day for a week, both directions: volume is what a margin desk counts', 'a position opened and closed', 0.0006],
  ['rwa', 'Buy {plan} of {name}’s yield-bearing asset on {chain} and hold it', 'Redeem a tenth and buy it back, so both sides of the desk have seen the wallet', 'a buy and a redeem', 0.001],
  ['dex|liquidity', 'Provide {plan} to {name}’s deepest pool on {chain}, half in each side', 'Swap {tenth} through that pool once a day for a week, buying one day and selling the next', 'a swap through that pool', 0.0006],
  ['curator|allocator', 'Deposit {plan} into {name}’s curated allocation on {chain} and keep the receipt token', 'Move {tenth} between two of its curators or strategies, so the deposit is an active choice', 'a deposit or a rebalance', 0],
  ['prediction', 'Fund {plan} on {chain} and take one position in each of {name}’s two largest markets', 'Spread a second {tenth} across three more markets and let one resolve', 'a position in a market', 0],
  ['stak|restak|btc', 'Stake {plan} of the asset {name} takes on {chain} and leave the receipt token untouched', 'Route a second {tenth} through a different validator or strategy it offers', 'a stake or a vote', 0],
  ['payment|card', 'Load {plan} onto {name} on {chain} and keep the balance there', 'Send ten real payments in the first week: usage, not balance, is what a payments programme counts', 'a payment', 0.001],
  ['bridge|wrapper|stable', 'Mint or move {plan} through {name} onto {chain} and leave it there for the hold', 'Move {tenth} back the other way the next day: a bridge counts both directions', 'a transfer', 0.001],
  ['insurance|cover', 'Buy {plan} of cover from {name} on {chain} against a protocol you actually hold', 'Renew it once and add a second, smaller policy', 'a policy bought or renewed', 0],
  ['chain|index|governance', 'Bridge {plan} to {chain}, the chain {name} runs on, and hold its gas asset there', 'Use the chain’s own staking, voting or minting once a week', 'a stake, a vote or a mint', 0],
  ['.', 'Deposit {plan} into {name}’s flagship vault on {chain} and keep the receipt token', 'Split a second {tenth} across its next two vaults and claim whatever it offers', 'a deposit or a claim', 0]
 ].map((f) => ({ test: RegExp(f[0], 'i'), core: f[1], more: f[2], weekly: f[3], drag: f[4] }));

 var GROUPS = /\B(?=(\d{3})+(?!\d))/g;
 /** $1,234,567 by the page's own grouping: no locale, so every browser prints the same. */
 function money(n, cents) { return '$' + (cents ? n.toFixed(n < 0.1 ? 3 : 2) : String(Math.round(n)).replace(GROUPS, ',')); }

 /** Whether the plan pays: size, fees, hours, and what the launch would return. */
 function economics(row, s) {
  var p = row.p, chains = p.chains.length ? p.chains : ['Ethereum'], fam, chain, gas, planUsd, weeks, txs, fixed, dragRate, perDollar, gross, fees, hours, net, netPerHour;
  fam = FAMILIES.filter((f) => f.test.test(p.cat))[0];
  chain = chains.slice().sort((a, b) => gasOf(a) - gasOf(b))[0]; gas = gasOf(chain);
  planUsd = p.tvl * s.sizePct; weeks = Math.max(1, Math.round(s.months * 52 / 12));
  txs = weeks + 6; dragRate = fam.drag * 1.5; hours = (56 + weeks * 16) / 60; fixed = txs * gas;
  perDollar = row.implied * s.share * (1 - s.haircut) / p.tvl; // the share of the launch one dollar of plan would carry
  gross = perDollar * planUsd; fees = fixed + dragRate * planUsd; net = gross - fees; netPerHour = net / hours;
  return {
   family: fam, chain: chain, gas: gas, planUsd: planUsd, weeks: weeks, txs: txs, gross: gross, fees: fees, hours: hours, net: net, netPerHour: netPerHour,
   verdict: net <= 0 ? 'SKIP' : netPerHour >= s.wage ? 'FARM' : 'MARGINAL'
  };
 }

 /** Eight steps, each with its day, cost and time: the family's two actions on its cheapest chain, then the hold its own odds ask for. */
 function plan(row, e, s) {
  var p = row.p, f = e.family, g = money(e.gas, true), z = money(e.planUsd), w = e.weeks, n = p.chains.length;
  var fill = (text) => text.replace('{plan}', z).replace('{tenth}', money(e.planUsd / 10)).replace('{name}', p.name).replace('{chain}', e.chain);
  var run = p.age === null ? 'an unrecorded time' : p.age < 60 ? p.age + ' days' : p.age < 365 ? Math.round(p.age / 30.44) + ' months' : (p.age / 365).toFixed(1) + ' years';
  return [
   { when: 'day 0', what: 'Open a fresh wallet for this farm alone and keep its seed phrase offline.', cost: 'nothing', time: '5 min' },
   { when: 'day 0', what: 'Fund it with ' + z + ' on ' + e.chain + (n > 1 ? ', the cheapest of its ' + n + ' chains' : ', the chain it runs on') + '.', cost: g + ' of gas plus any bridge fee', time: '10 min' },
   { when: 'day 0', what: fill(f.core) + '.', cost: (f.drag ? money(e.planUsd * f.drag) + ' of pool or protocol fees and ' : '') + g + ' of gas', time: '15 min' },
   { when: 'day 0', what: fill(f.more) + '.', cost: (f.drag ? money(e.planUsd * f.drag / 2) + ' of fees and ' : '') + money(e.gas * 2, true) + ' of gas', time: '10 min' },
   { when: 'weeks 1–' + w, what: 'Make one qualifying action every week: ' + f.weekly + '.', cost: money(e.gas * w, true) + ' of gas in all', time: '13 min a week' },
   { when: 'to week ' + w, what: 'Hold for all ' + w + ' weeks, the horizon of its ' + Math.round(row.odds * 100) + '% launch odds: ' + p.name + ' has run ' + run + ' without a token.', cost: z + ' stays committed', time: w + ' weeks' },
   { when: 'weekly', what: 'Check ' + p.name + '’s own points or rewards page for a token announcement, and claim only from a link it publishes: never pay anyone to claim for you.', cost: 'nothing', time: '3 min a week' },
   { when: 'at launch', what: 'When a launch is announced, claim, unwind the position and write down the wallet, the dates and every transaction hash.', cost: money(e.gas * 2, true) + ' of gas', time: '15 min' }
  ];
 }
 /** The same eight steps as board.json's strings. */
 function farmSteps(row, e, s) { return plan(row, e, s || DEFAULTS).map((t) => t.when + ': ' + t.what + ' Cost: ' + t.cost + '. Time: ' + t.time + '.'); }

 root.LaunchLedgerPlan = { DEFAULTS: DEFAULTS, FAMILIES: FAMILIES, gasOf: gasOf, money: money, economics: economics, plan: plan, farmSteps: farmSteps };
})(typeof window !== 'undefined' ? window : globalThis);
