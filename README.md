# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zlolali/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zlolali/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Launch Ledger v9**: a token launch radar built from one sealed DefiLlama snapshot. It accounts for all 758 protocols in exactly one lane, ranks the 198 pre-token candidates by fitted launch worth × 12-month launch odds, and prices an 8-step farm plan after fees, gas and 5%/yr T-bill deposit carry with P25–P75 outcome ranges.

The model lives in `dashboard/` (`model.js`, `plan.js`) and runs twice from identical bytes: once in `main.ts` to write `board.json`, and again in the browser on every load. A printed FNV-1a checksum verifies that the live table matches `board.json`.

## The model

**Lanes.** `laneOf()` puts each of the snapshot's 758 protocols in exactly one lane: 198 ranked (40/40 watchlist, 20 off-list ≥$50M TVL, 138 early), 416 already recording a token (128 priced, 288 no cap), and 144 set aside (bridges, CEX, liquid staking, staking/wrapped products, versioned releases — never ranked). No protocol is named in the code.

**Value if it launches.** Log market cap regressed on log TVL (`e^(+8.26 + 0.474×ln(TVL))`) over 75 clean liquid non-product comparables (`cap ≥ $1M`, `0.02×–20× TVL`), selected via strict 2× held-out forward selection (LOO `×2.84`, walk-forward `×1.69`, vs flat multiple `×3.18` / `×3.10`). A Huber IRLS robust refit confirms slope stability (`0.472` vs OLS `0.474`, WF `×1.70`, LOO `×2.83`). Full misses on all 94 non-product comps (`×3.58`) and 34 set-aside priced comps (`×3.53`, P90 `×52`) are disclosed directly on the cover. Over 200 deterministic bootstrap refits, the slope SE is `±0.095` (P10–P90 `0.35–0.57`).

**12-month launch odds.** Logistic survival fit on 509 non-product peers keeping 5 terms that lower both 10-fold out-of-fold and walk-forward Brier: years without a token, log10 TVL, 7-day TVL growth, token family, and shrunk category token share. Out-of-fold 10-fold Brier falls from `0.239` to `0.157` (**AUC `0.842`**) and walk-forward Brier from `0.305` to `0.167` (**AUC `0.802`**), with max 5-band calibration error `7.4%`. Conditional 12-month hazard: `(P(age + 1y) − P(age)) ÷ (1 − P(age))` (floored rows disclose the `0.5%` floor).

**Placebos & range honesty.** Four placebo controls (`slug hash` and `slug length` on both Value and Odds) are all rejected by both held-out tests. Leave-one-out finite-sample conformal bands hold `50.7%` in P25–P75 (target 50%) and `78.7%` in P10–P90 (target 80%).

**Farm plans.** `plan.js` writes 8 dated steps on each protocol's cheapest chain (31 chain gas profiles), deducts transaction fees, gas and 5%/yr T-bill deposit carry, reports gas saved vs Ethereum, P25–P75 net/hour ranges, a `NEVER FARM` worst-rows callout, and `FARM` / `MARGINAL` / `SKIP` verdicts (`107 FARM · 25 MARGINAL · 66 SKIP` at defaults: `$10,000`, `8%` drop, `12 wk`, `$25/h` wage).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Node.js 22.18+ (standard library only). Deterministic byte-for-byte across Node 22 and Node 26.

```
main.ts                 reads snapshot.json, builds board.json, data.js and dossier.json
dashboard/index.html    evidence-first cover shell & five-criteria source guide
dashboard/model.js      lanes, value & odds fits, Huber check, 2x held-out ablation, bootstrap, calibration
dashboard/plan.js       8-step chain-aware farm plans, T-bill carry hurdle & P25-P75 economics
dashboard/view.js       evidence-first cover, live inspector, synced chips, 3-tab sorting, 758 drawers
dashboard/ledger.css    warm-paper, ink & deep-teal editorial layout
vendor/makefun-board.ts sealed dossier builder from the competition kit
screenshots/            1-board.png (evidence-first cover), 2-detail.png, 3-filtered.png
```

A protocol on the board records no token on DefiLlama: that is the record, never proof. Nothing here is advice.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
