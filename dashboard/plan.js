// Launch Ledger's farm plans and their economics: what to do, what it costs, how long it takes and whether
// it pays. Every figure follows from the protocol's own record (category, chains, TVL) and the page's settings.
(function (root) {
  'use strict';

  var DEFAULTS = { sizeMode: 'tvl', sizePct: 0.001, deposit: 10000, share: 0.08, haircut: 0.1, wage: 15, months: 12 };

  /** What a transaction typically costs on a chain, in dollars, as DefiLlama names it. */
  var GAS = { Ethereum: 4.5, Bitcoin: 1.2, Tron: 0.4, Binance: 0.05, Solana: 0.01, Sui: 0.01, Aptos: 0.01, Algorand: 0.001, Stellar: 0.001, Ripple: 0.01, Provenance: 0.01, Noble: 0.01, Bittensor: 0.02, Mezo: 0.02 };
  var CHEAP = /^(Base|Arbitrum|Optimism|Polygon|Unichain|Linea|Sonic|Berachain|Monad|Hyperliquid L1|Ink|Arc|Katana|Plume Mainnet|Flare|Sei|World Chain|Starknet|Sophon|zkSync Era|Etherlink|Aleo|Citrea|RSK|BSquared|CORE|Robinhood Chain|Pharos|Plasma|Avalanche)$/;
  function gasOf(chain) { return GAS[chain] != null ? GAS[chain] : CHEAP.test(chain) ? 0.05 : 0.15; }

  /** A protocol's category picks a family: the core action, and what trading there costs. */
  var FAMILIES = [
    { test: /lend|cdp|collateral/i, core: 'Supply {plan} of a major stablecoin to {name} on {chain} and leave it there.', more: 'Borrow about a third of it back and repay the same day, then do it once more: a supply, a borrow and a repay are three separate touches.', drag: 0 },
    { test: /derivatives|basis|leveraged|interest rate/i, core: 'Deposit {plan} as margin on {name} on {chain} and open one small position, hedged elsewhere so the book is flat.', more: 'Open and close one position a day for a week, both directions: volume is what a margin desk counts.', drag: 0.0006 },
    { test: /rwa/i, core: 'Buy {plan} of {name}’s yield-bearing asset on {chain} and hold it.', more: 'Redeem a tenth and buy it back, so both sides of the desk have seen the wallet.', drag: 0.001 },
    { test: /dex|liquidity|swap/i, core: 'Provide {plan} to {name}’s deepest pool on {chain}, half in each side, and keep the position.', more: 'Swap {tenth} through that pool once a day for a week, buying one day and selling the next.', drag: 0.0006 },
    { test: /prediction/i, core: 'Fund {plan} on {chain} and take one position in each of {name}’s two largest markets.', more: 'Spread a second {tenth} across three more markets and let one resolve.', drag: 0 },
    { test: /stak|restak|btc/i, core: 'Stake {plan} of the asset {name} takes on {chain} and keep the receipt token untouched.', more: 'Route a second {tenth} through a different validator or strategy it offers.', drag: 0 },
    { test: /payment|card/i, core: 'Load {plan} onto {name} on {chain} and keep the balance there.', more: 'Send ten real payments in the first week: usage, not balance, is what a payments programme counts.', drag: 0.001 },
    { test: /bridge|wrapper|stable/i, core: 'Mint or move {plan} through {name} onto {chain} and leave it there for the hold.', more: 'Move {tenth} back the other way the next day: a bridge counts both directions.', drag: 0.001 },
    { test: /insurance|cover/i, core: 'Buy {plan} of cover from {name} on {chain} against a protocol you actually hold.', more: 'Renew it once and add a second, smaller policy.', drag: 0 },
    { test: /chain|index|governance/i, core: 'Bridge {plan} to {chain}, the chain {name} runs on, and hold its gas asset there.', more: 'Use the chain’s own staking, voting or minting once a week.', drag: 0 },
    { test: /./, core: 'Deposit {plan} into {name}’s flagship vault on {chain} and keep the receipt token in the same wallet.', more: 'Split a second {tenth} across its next two vaults and claim whatever it offers.', drag: 0 }
  ];

  var GROUPS = /\B(?=(\d{3})+(?!\d))/g;
  /** $1,234,567 by the page's own grouping: no locale, so every browser prints the same. */
  function money(n, cents) { return '$' + (cents ? n.toFixed(2) : String(Math.round(n)).replace(GROUPS, ',')); }

  /** Whether the plan pays: its size, its fees, its hours, and what the launch would return at the page's settings. */
  function economics(row, s) {
    var p = row.p, chains = p.chains.length ? p.chains : ['Ethereum'], fam, chain, gas, planUsd, weeks, txs, fixed, dragRate, perDollar, gross, fees, hours, net, netPerHour;
    fam = FAMILIES.filter((f) => f.test.test(p.cat))[0];
    chain = chains.slice().sort((a, b) => gasOf(a) - gasOf(b))[0]; gas = gasOf(chain);
    planUsd = s.sizeMode === 'tvl' ? p.tvl * s.sizePct : s.deposit; weeks = Math.max(1, Math.round(s.months * 52 / 12));
    txs = weeks + 6; fixed = txs * gas; dragRate = fam.drag * 1.5; hours = (56 + weeks * 16) / 60;
    perDollar = row.implied * s.share * (1 - s.haircut) / p.tvl; // the share of the launch one dollar of plan would carry
    gross = perDollar * planUsd; fees = fixed + dragRate * planUsd; net = gross - fees; netPerHour = net / hours;
    return {
      family: fam, chain: chain, gas: gas, planUsd: planUsd, weeks: weeks, txs: txs, gross: gross, fees: fees, hours: hours, net: net, netPerHour: netPerHour,
      verdict: net <= 0 ? 'SKIP' : netPerHour >= s.wage ? 'FARM' : 'THIN',
      breakeven: perDollar > dragRate ? (s.wage * hours + fixed) / (perDollar - dragRate) : Infinity // the plan size at which it pays the wage
    };
  }

  /** Eight steps, each costed and timed, from the protocol's family and its cheapest chain. */
  function farmSteps(row, e) {
    var p = row.p, fill = function (text) { return text.replace('{plan}', money(e.planUsd)).replace('{tenth}', money(e.planUsd / 10)).replace('{name}', p.name).replace('{chain}', e.chain); };
    var gas = money(e.gas, true), swap = e.family.drag ? money(e.planUsd * e.family.drag) + ' of pool or protocol fees and ' : '';
    return [
      'Open a fresh wallet that will hold only this farm, and keep its seed phrase offline. Cost: nothing but the address. Time: 5 minutes.',
      'Fund it with ' + money(e.planUsd) + ' on ' + e.chain + ', the cheapest chain ' + p.name + ' runs on. Cost: ' + gas + ' of gas plus any bridge fee. Time: 10 minutes.',
      fill(e.family.core) + ' Cost: ' + swap + gas + ' of gas. Time: 15 minutes.',
      fill(e.family.more) + ' Cost: ' + (e.family.drag ? money(e.planUsd * e.family.drag / 2) + ' of fees and ' : '') + money(e.gas * 2, true) + ' of gas. Time: 10 minutes.',
      'Make one qualifying action every week for ' + e.weeks + ' weeks: a deposit, a borrow, a swap or a vote. Cost: about ' + money(e.gas * e.weeks, true) + ' of gas in all. Time: 13 minutes a week.',
      'Hold for all ' + e.weeks + ' weeks so the position is counted in more than one snapshot, and never let it fall to zero. Cost: the ' + money(e.planUsd) + ' stays committed. Time: ' + e.weeks + ' weeks.',
      'Check ' + p.name + '’s own points or rewards page each week for a token announcement, and claim only from a link it publishes: never pay anyone to claim for you. Cost: nothing. Time: 3 minutes a week.',
      'When a launch is announced, claim, unwind the position and write down the wallet, the dates and every transaction hash. Cost: ' + money(e.gas * 2, true) + ' of gas. Time: 15 minutes.'
    ];
  }

  root.LaunchLedgerPlan = { DEFAULTS: DEFAULTS, FAMILIES: FAMILIES, gasOf: gasOf, economics: economics, farmSteps: farmSteps };
})(typeof window !== 'undefined' ? window : globalThis);
