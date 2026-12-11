// Launch Ledger's model, run where it can be read: in this page on every load, and by main.ts when it
// writes board.json. The same bytes, so the board on screen is board.json.
//
//   laneOf        every protocol in the snapshot into exactly one lane, for one stated reason
//   forwardValue  what a launch would be worth: terms added in order, each kept only if it lowers the
//                 out-of-sample miss twice (testValue: leave-one-out and walk-forward)
//   forwardOdds   the chance a protocol records a token, the same discipline scored by Brier (testOdds)
//   launchOdds    the clock: P(token between age a and a + h | none at age a)
//   bootstrap     refits of both fits, so every row carries a range and never a point
//   rangeHonesty  each token left out and banded by the others' residuals: do the ranges hold?
// No protocol is named here: slug, name and category come from the snapshot.
(function (root) {
  'use strict';

  var DAY = 86400000, CATEGORY_SHRINK = 8, BOOTSTRAP = 200, FOLDS = 10;
  var SEED = 20261114; // the snapshot's date: the resamples come out the same on every load

  /* ---------------------------------------------------------------- lanes */

  var PRODUCT_CATEGORIES = { Bridge: 1, 'Canonical Bridge': 1, 'Liquid Staking': 1, 'Liquid Restaking': 1, 'Restaked BTC': 1, CEX: 1 };
  var VERSION_MARKER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  var PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;

  var LANES = [
    { key: 'rank.watch', short: 'watchlist', tone: 'green', label: 'Ranked: on the watchlist' },
    { key: 'rank.offlist', short: 'off the list', tone: 'blue', label: 'Ranked: off the list' },
    { key: 'rank.early', short: 'early', tone: 'amber', label: 'Ranked: early, under the floor' },
    { key: 'token.priced', short: 'token, priced', tone: 'slate', label: 'Token already trades: with a market cap' },
    { key: 'token.nocap', short: 'token, no cap', tone: 'slate', label: 'Token already trades: no cap on record' },
    { key: 'aside.category', short: 'aside: custody', tone: 'red', label: 'Set aside: bridge, staking or exchange custody' },
    { key: 'aside.product', short: 'aside: staking', tone: 'red', label: 'Set aside: a staking product by name' },
    { key: 'aside.version', short: 'aside: release', tone: 'red', label: 'Set aside: a versioned release' }
  ];

  function laneOf(p, snapshot) {
    if (p.token) return p.cap ? 'token.priced' : 'token.nocap';
    if (p.onWatchlist) return 'rank.watch';
    if (PRODUCT_CATEGORIES[p.cat] || PRODUCT_WORD.test(p.name)) return 'aside.' + (PRODUCT_CATEGORIES[p.cat] ? 'category' : 'product');
    if (VERSION_MARKER.test(p.name)) return 'aside.version';
    return p.tvl >= snapshot.floor_usd ? 'rank.offlist' : 'rank.early';
  }
  /** What a ranked protocol could be compared with: never a product, an exchange or a release. */
  function standalone(p) { return !PRODUCT_CATEGORIES[p.cat] && !PRODUCT_WORD.test(p.name) && !VERSION_MARKER.test(p.name); }

  /* ------------------------------------------------------------ numeric kit */

  var abs = Math.abs, exp = Math.exp, log = Math.log;
  function sum(a, f) { var t = 0; for (var i = 0; i < a.length; i++) t += f ? f(a[i]) : a[i]; return t; }
  function mean(a, f) { return a.length ? sum(a, f) / a.length : 0; }
  function numeric(x, y) { return x - y; }
  function median(a) { var s = a.slice().sort(numeric), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function quantile(sorted, q) { var at = (sorted.length - 1) * q, lo = Math.floor(at); return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (at - lo); }
  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function dot(a, b) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i] * b[i]; return t; }

  /** Solves A x = b by Gauss-Jordan with partial pivoting. */
  function solve(A, b) {
    var n = b.length, aug = A.map((row, i) => row.concat([b[i]])), c, r, k, piv, t, f;
    for (c = 0; c < n; c++) {
      piv = c;
      for (r = c + 1; r < n; r++) if (abs(aug[r][c]) > abs(aug[piv][c])) piv = r;
      t = aug[c]; aug[c] = aug[piv]; aug[piv] = t;
      if (abs(aug[c][c]) < 1e-12) continue;
      for (r = 0; r < n; r++) if (r !== c) { f = aug[r][c] / aug[c][c]; if (f) for (k = c; k <= n; k++) aug[r][k] -= f * aug[c][k]; }
    }
    return aug.map((row, i) => abs(row[i]) < 1e-12 ? 0 : row[n] / row[i]);
  }

  /** Least squares, a ridge on every slope; the intercept is free. */
  function ols(X, y, ridge) {
    var k = X[0].length, A = [], b = new Array(k).fill(0), a, c, i, x, w;
    for (a = 0; a < k; a++) A.push(new Array(k).fill(0));
    for (i = 0; i < X.length; i++) {
      x = X[i]; w = y[i];
      for (a = 0; a < k; a++) {
        b[a] += w * x[a];
        for (c = 0; c < k; c++) A[a][c] += x[a] * x[c];
      }
    }
    for (a = 1; a < k; a++) A[a][a] += ridge;
    return solve(A, b);
  }

  function sigmoid(z) { return 1 / (1 + exp(-z)); }

  /** Logistic regression by Newton-Raphson, a ridge on every slope. */
  function logit(X, y, ridge) {
    var k = X[0].length, w = new Array(k).fill(0), g, H, a, c, i, p, r, d, step;
    for (step = 0; step < 30; step++) {
      g = new Array(k).fill(0); H = w.map(() => new Array(k).fill(0));
      for (i = 0; i < X.length; i++) {
        p = sigmoid(dot(w, X[i])); r = p - y[i];
        for (a = 0; a < k; a++) {
          g[a] += r * X[i][a];
          for (c = 0; c < k; c++) H[a][c] += p * (1 - p) * X[i][a] * X[i][c];
        }
      }
      for (a = 1; a < k; a++) H[a][a] += ridge;
      d = solve(H, g.map((v) => -v));
      w = w.map((v, j) => v + d[j]);
      if (Math.max.apply(null, d.map(abs)) < 1e-9) break;
    }
    return w;
  }

  function brier(y, p) { var t = 0, i; for (i = 0; i < y.length; i++) t += (p[i] - y[i]) * (p[i] - y[i]); return y.length ? t / y.length : 0; }
  function auc(y, p) {
    var wins = 0, pairs = 0, i, j;
    for (i = 0; i < y.length; i++) if (y[i]) for (j = 0; j < y.length; j++) if (!y[j]) { pairs++; wins += p[i] > p[j] ? 1 : p[i] === p[j] ? 0.5 : 0; }
    return pairs ? wins / pairs : 0.5;
  }

  /** mulberry32: the same seed gives the same resamples in every browser and in Node. */
  function rng(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function resample(rows, random) { var out = new Array(rows.length); for (var i = 0; i < rows.length; i++) out[i] = rows[Math.floor(random() * rows.length)]; return out; }

  /** FNV-1a over a string, as eight hex digits: the board's fingerprint. */
  function fingerprint(text) {
    var h = 0x811c9dc5, i;
    for (i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  /* ------------------------------------------------------ value if it launches */

  function valueStats(train) {
    var by = {}, lt = mean(train, (c) => c.lt), lch = mean(train, (c) => c.lch);
    train.forEach(function (c) { (by[c.cat] = by[c.cat] || []).push(c.ly - c.lt); });
    return {
      lt: lt, lch: lch, flat: median(train.map((c) => c.ly - c.lt)),
      catDev: function (cat) { var v = by[cat]; return v ? (v.length / (v.length + CATEGORY_SHRINK)) * mean(v) : 0; } // a category's own evidence weighs n of n + 8
    };
  }
  function valueRow(c, st, use) {
    var x = [1];
    if (use.size) x.push(c.lt - st.lt);
    if (use.category) x.push(st.catDev(c.cat));
    if (use.chains) x.push(c.lch - st.lch);
    if (use.growth) x.push(c.growth100);
    if (use.age) x.push(c.ageYears - 1.5);
    if (use.noise) x.push(c.noise);
    return x;
  }
  /** With no term kept this is the flat median multiple; otherwise log cap on the kept terms. */
  function fitValue(train, use) {
    var st = valueStats(train), empty = !use.size && !use.category && !use.chains && !use.growth && !use.age && !use.noise;
    if (empty) return { st: st, b: null, pred: (c) => c.lt + st.flat };
    var b = ols(train.map((c) => valueRow(c, st, use)), train.map((c) => c.ly), 0.01);
    return { st: st, b: b, pred: (c) => dot(b, valueRow(c, st, use)) };
  }

  var VALUE_TERMS = [
    { key: 'size', label: 'size curve in TVL' },
    { key: 'category', label: 'category effect, shrunk' },
    { key: 'chains', label: 'chain count' },
    { key: 'growth', label: '7-day TVL growth' },
    { key: 'age', label: 'age in years' },
    { key: 'noise', label: 'noise', control: true }
  ];

  /** The typical miss: exp of the mean |log error|, so ×2 means the printed value is twice off. */
  function missFactor(errors) { return exp(mean(errors, abs)); }

  /** Leave-one-out over every comp, and walk-forward: the tokens listed earlier price those listed later. */
  function testValue(comps, use) {
    var loo = [], wf = [], i, j, k, fit, sorted, known = comps.filter((c) => c.age !== null).sort((a, b) => b.age - a.age);
    for (i = 0; i < comps.length; i++) loo.push(comps[i].ly - fitValue(comps.filter((_, j2) => j2 !== i), use).pred(comps[i]));
    for (k = known.length >> 1; k < known.length; k += 10) {
      fit = fitValue(known.slice(0, k), use);
      for (j = k; j < Math.min(k + 10, known.length); j++) wf.push(known[j].ly - fit.pred(known[j]));
    }
    sorted = loo.slice().sort(numeric);
    return { loo: missFactor(loo), wf: missFactor(wf), noise: { r10: quantile(sorted, 0.1), r25: quantile(sorted, 0.25), r75: quantile(sorted, 0.75), r90: quantile(sorted, 0.9) } };
  }

  function forwardValue(comps) {
    var kept = {}, rows = [], cur = testValue(comps, kept), i, t, trial, res, ok;
    rows.push({ label: 'flat median multiple', loo: cur.loo, wf: cur.wf, verdict: 'baseline' });
    for (i = 0; i < VALUE_TERMS.length; i++) {
      t = VALUE_TERMS[i]; trial = Object.assign({}, kept); trial[t.key] = true; res = testValue(comps, trial);
      ok = res.loo < cur.loo && res.wf < cur.wf;
      rows.push({ key: t.key, label: t.label, loo: res.loo, wf: res.wf, verdict: t.control ? (ok ? 'passes' : 'fails') : ok ? 'kept' : 'dropped' });
      if (ok && !t.control) { kept = trial; cur = res; }
    }
    var fit = fitValue(comps, kept);
    return { kept: kept, rows: rows, fit: fit, miss: cur, noise: cur.noise, slope: fit.b ? fit.b[1] : 1 };
  }

  /* --------------------------------------------------------------- the odds */

  function oddsStats(train) {
    var by = {}, lt10 = mean(train, (p) => p.lt10), clock = mean(train, (p) => p.clock), lch = mean(train, (p) => p.lch);
    train.forEach(function (p) { var v = by[p.cat] = by[p.cat] || [0, 0]; v[0]++; v[1] += p.token ? 1 : 0; });
    return {
      lt10: lt10, clock: clock, lch: lch, rate: mean(train, (p) => p.token ? 1 : 0),
      catShare: function (cat) { var v = by[cat]; return v ? (v[1] + 2.5) / (v[0] + 5) : 0.5; } // a category's token share, pulled toward one half
    };
  }
  function oddsRow(p, st, use, clock) {
    var x = [1];
    if (use.size) x.push(p.lt10 - st.lt10);
    if (use.clock) x.push((clock === undefined ? p.clock : clock) - st.clock);
    if (use.category) x.push(st.catShare(p.cat) - 0.5);
    if (use.chains) x.push(p.lch - st.lch);
    if (use.growth) x.push(p.growth100);
    if (use.noise) x.push(p.noise);
    return x;
  }
  /** With no term kept this is the base rate; otherwise a logistic fit on the kept terms. */
  function fitOdds(train, use) {
    var st = oddsStats(train), empty = !use.size && !use.clock && !use.category && !use.chains && !use.growth && !use.noise;
    if (empty) return { st: st, w: null, use: use, pred: () => st.rate };
    var w = logit(train.map((p) => oddsRow(p, st, use)), train.map((p) => p.token ? 1 : 0), 0.1);
    return { st: st, w: w, use: use, pred: (p, age) => sigmoid(dot(w, oddsRow(p, st, use, age === undefined ? undefined : log(1 + age) / log(10)))) };
  }

  var ODDS_TERMS = [
    { key: 'size', label: 'log TVL' },
    { key: 'clock', label: 'time with no token, in log age' },
    { key: 'category', label: 'category token share' },
    { key: 'chains', label: 'chain count' },
    { key: 'growth', label: '7-day TVL growth' },
    { key: 'noise', label: 'noise', control: true }
  ];

  /** Ten-fold out of fold, and walk-forward: peers listed earlier price those listed later. */
  function testOdds(peers, use) {
    var order = peers.slice().sort((a, b) => a.slug < b.slug ? -1 : 1), foldOf = {}, said = {}, y = peers.map((p) => p.token ? 1 : 0), f, tr, st, w, k, j, fit, wf = [], known = peers.filter((p) => p.age !== null).sort((a, b) => b.age - a.age);
    order.forEach(function (p, i) { foldOf[p.slug] = i % FOLDS; });
    for (f = 0; f < FOLDS; f++) {
      tr = order.filter((p) => foldOf[p.slug] !== f); st = oddsStats(tr);
      w = logit(tr.map((p) => oddsRow(p, st, use)), tr.map((p) => p.token ? 1 : 0), 0.1);
      order.forEach(function (p) { if (foldOf[p.slug] === f) said[p.slug] = sigmoid(dot(w, oddsRow(p, st, use))); });
    }
    for (k = known.length >> 1; k < known.length; k += 12) {
      fit = fitOdds(known.slice(0, k), use);
      for (j = k; j < Math.min(k + 12, known.length); j++) wf.push(fit.pred(known[j]));
    }
    return { oof: brier(y, peers.map((p) => said[p.slug])), auc: auc(y, peers.map((p) => said[p.slug])), wf: brier(known.slice(known.length >> 1).map((p) => p.token ? 1 : 0), wf) };
  }

  function forwardOdds(peers) {
    var kept = {}, rows = [], cur = testOdds(peers, kept), i, t, trial, res, ok;
    rows.push({ label: 'base rate', oof: cur.oof, auc: cur.auc, wf: cur.wf, verdict: 'baseline' });
    for (i = 0; i < ODDS_TERMS.length; i++) {
      t = ODDS_TERMS[i]; trial = Object.assign({}, kept); trial[t.key] = true; res = testOdds(peers, trial);
      ok = res.oof < cur.oof && res.wf < cur.wf;
      rows.push({ key: t.key, label: t.label, oof: res.oof, auc: res.auc, wf: res.wf, verdict: t.control ? (ok ? 'passes' : 'fails') : ok ? 'kept' : 'dropped' });
      if (ok && !t.control) { kept = trial; cur = res; }
    }
    return { kept: kept, rows: rows, fit: fitOdds(peers, kept), score: cur };
  }

  /** The chance a protocol records a token in the next `days`, having gone `age` days without one. */
  function launchOdds(fit, p, days) {
    if (!fit.use.clock) return clamp(fit.pred(p), 0.001, 0.999); // no clock in the fit: time cannot sharpen the odds
    var now = fit.pred(p, p.ageFit), later = fit.pred(p, p.ageFit + days);
    return clamp((later - now) / (1 - now), 0.001, 0.999);
  }

  /* ------------------------------------------------------- ranges and honesty */

  function bootstrap(comps, peers, rows, value, odds, days) {
    var random = rng(SEED), ranks = rows.map(() => []), chances = rows.map(() => []), b, fv, fo, v, order;
    for (b = 0; b < BOOTSTRAP; b++) {
      fv = fitValue(resample(comps, random), value.kept); fo = fitOdds(resample(peers, random), odds.kept);
      v = rows.map((row) => exp(fv.pred(row.p)) * launchOdds(fo, row.p, days));
      order = v.map((_, i) => i).sort((i, j) => v[j] - v[i] || (rows[i].p.slug < rows[j].p.slug ? -1 : 1));
      rows.forEach(function (row, i) { ranks[i].push(order.indexOf(i) + 1); chances[i].push(launchOdds(fo, row.p, days)); });
    }
    return rows.map(function (_, i) {
      var r = ranks[i].sort(numeric), o = chances[i].sort(numeric);
      return { rankLo: Math.round(quantile(r, 0.1)), rankHi: Math.round(quantile(r, 0.9)), odds25: quantile(o, 0.25), odds75: quantile(o, 0.75) };
    });
  }

  /** A band is the fit plus the noise the fit leaves. Each token is left out and banded by the others'
   *  residuals: the share of real caps inside is what the printed ranges can honestly claim. */
  function rangeHonesty(comps, use) {
    var insideHalf = 0, insideWide = 0;
    comps.forEach(function (c) {
      var train = comps.filter((x) => x !== c), fit = fitValue(train, use), printed = fit.pred(c);
      var resid = train.map((t) => t.ly - fit.pred(t)).sort(numeric);
      if (c.ly >= printed + quantile(resid, 0.25) && c.ly <= printed + quantile(resid, 0.75)) insideHalf++;
      if (c.ly >= printed + quantile(resid, 0.1) && c.ly <= printed + quantile(resid, 0.9)) insideWide++;
    });
    return { middleHalf: insideHalf / comps.length, wide: insideWide / comps.length };
  }

  /* ------------------------------------------------------------------- build */

  function normalize(p, snapshot) {
    var cap = typeof p.mcap_usd === 'number' && p.mcap_usd > 0 ? p.mcap_usd : null;
    var age = p.listed_at ? Math.max(0, Math.floor((Date.parse(snapshot.as_of + 'T00:00:00Z') - Date.parse(p.listed_at + 'T00:00:00Z')) / DAY)) : null;
    var h = fingerprint(p.slug), noise = ((parseInt(h.slice(0, 6), 16) % 2000) / 1000) - 1; // the control term: a coin flip tied to the slug
    return {
      slug: p.slug, name: p.name, cat: p.category || 'Uncategorised', chains: p.chains || [], tvl: p.tvl_usd, cap: cap, age: age,
      token: p.gecko_id !== null || p.symbol !== null || cap !== null, symbol: p.symbol, growth: typeof p.change_7d === 'number' ? p.change_7d : null,
      onWatchlist: snapshot.watchlist.indexOf(p.slug) >= 0, noise: noise, lt: log(p.tvl_usd), lt10: log(p.tvl_usd) / log(10), lch: log(1 + (p.chains || []).length),
      growth100: clamp(typeof p.change_7d === 'number' ? p.change_7d : 0, -60, 120) / 100
    };
  }

  function build(snapshot) {
    var protocols = snapshot.protocols.map((p) => normalize(p, snapshot));
    protocols.forEach(function (p) { p.lane = laneOf(p, snapshot); });
    var lanes = LANES.map(function (l) {
      var members = protocols.filter((p) => p.lane === l.key).sort((a, b) => b.tvl - a.tvl);
      return Object.assign({}, l, { n: members.length });
    });
    // peers are what a ranked protocol could become: the ranked ones, and the standalone that record a
    // token; comps are the peers whose token has a market cap, the only records that can price a launch
    var peers = protocols.filter((p) => standalone(p) && (p.lane.slice(0, 5) === 'rank.' || p.token)), comps = peers.filter((p) => p.cap);
    var medianAge = median(peers.filter((p) => p.age !== null).map((p) => p.age));
    protocols.forEach(function (p) {
      p.ageFit = p.age === null ? medianAge : p.age; // an unrecorded age reads as the median peer's
      p.clock = log(1 + p.ageFit) / log(10); p.ageYears = p.ageFit / 365; p.ly = p.cap ? log(p.cap) : 0;
    });

    var value = forwardValue(comps), odds = forwardOdds(peers), days = 365;
    comps.forEach((p) => { p.comp = true; }); // the page marks these in the ledger
    var rows = protocols.filter((p) => p.lane.slice(0, 5) === 'rank.').map(function (p) {
      var worth = exp(value.fit.pred(p)), chance = launchOdds(odds.fit, p, days);
      return { p: p, lane: p.lane, valueIf: worth, odds: chance, implied: worth * chance };
    }).sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
    var bands = bootstrap(comps, peers, rows, value, odds, days), noise = value.noise;
    rows.forEach(function (row, i) {
      row.rank = i + 1; row.band = bands[i];
      row.low = row.valueIf * exp(noise.r25) * bands[i].odds25; row.high = row.valueIf * exp(noise.r75) * bands[i].odds75;
    });

    var known = peers.filter((p) => p.age !== null), edges = [0, 90, 180, 365, 730, 1095, 100000];
    var clockTable = edges.slice(0, -1).map(function (lo, i) {
      var inBrackets = known.filter((p) => p.age >= lo && p.age < edges[i + 1]);
      return { lo: lo, hi: edges[i + 1], n: inBrackets.length, share: mean(inBrackets, (p) => p.token ? 1 : 0) };
    });

    return {
      protocols: protocols, lanes: lanes, comps: comps, peers: peers, rows: rows,
      counts: {
        all: protocols.length, ranked: rows.length, watch: lanes[0].n, offlist: lanes[1].n, early: lanes[2].n,
        token: lanes[3].n + lanes[4].n, priced: lanes[3].n, nocap: lanes[4].n, aside: lanes[5].n + lanes[6].n + lanes[7].n, comps: comps.length
      },
      value: value, odds: odds,
      honesty: rangeHonesty(comps, value.kept), clock: clockTable
    };
  }

  /** board.json's rows, in board order; `plan` is plan.js, `settings` its defaults unless given. */
  function toBoard(R, plan, settings) {
    return R.rows.map(function (row) {
      var e = plan.economics(row, settings || plan.DEFAULTS), p = row.p;
      return {
        rank: row.rank, slug: p.slug, name: p.name, category: p.cat, chains: p.chains, tvl_usd: p.tvl, change_7d: p.growth, age_days: p.age,
        lane: row.lane, watchlist: p.onWatchlist, implied_value_usd: Math.max(1, Math.round(row.implied)), value_if_launched_usd: Math.round(row.valueIf),
        odds_12m: Math.round(row.odds * 1e4) / 1e4, band: { p25: Math.round(row.low), p75: Math.round(row.high), rank_lo: row.band.rankLo, rank_hi: row.band.rankHi },
        farm_steps: plan.farmSteps(row, e),
        farm: { plan_usd: Math.round(e.planUsd), fees_usd: Math.round(e.fees * 100) / 100, hours: Math.round(e.hours * 10) / 10, gross_usd: Math.round(e.gross * 100) / 100, net_usd: Math.round(e.net * 100) / 100, net_per_hour_usd: Math.round(e.netPerHour * 100) / 100, verdict: e.verdict }
      };
    });
  }

  /** What the page and main.ts compare: eight hex digits over the board's ranks, slugs and values. */
  function boardFingerprint(board) {
    return fingerprint(board.map((r) => r.rank + '|' + r.slug + '|' + r.implied_value_usd + '|' + r.odds_12m + '|' + r.farm.verdict + '\n').join(''));
  }

  root.LaunchLedgerModel = { build: build, toBoard: toBoard, boardFingerprint: boardFingerprint, launchOdds: launchOdds, clamp: clamp };
})(typeof window !== 'undefined' ? window : globalThis);
