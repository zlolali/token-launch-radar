# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zlolali/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zlolali/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Launch Ledger**: a token launch radar built from one sealed DefiLlama snapshot. It sorts every protocol into a lane, prices the launch of each one that records no token, gives that launch a chance, multiplies the two into an implied value, and hands each row a farm plan that says what to do, when, and what it costs.

The model lives in the dashboard (`dashboard/model.js`, `dashboard/plan.js`) and is run twice by the same bytes: once by `main.ts` to write `board.json`, and again by the page on every load. A fingerprint printed on the page is checked against the one `main.ts` wrote, so the board on screen is `board.json`.

## The model

**Lanes.** `laneOf` puts each of the snapshot's 758 protocols in exactly one lane: 198 are ranked (40 on the watchlist, 20 more that clear the floor, 138 early ones under it), 416 already record a token, and 144 are set aside as a bridge, a staking product, an exchange or a later release. The rules read category and name patterns only; no protocol is named in the code.

**Peers and comparables.** A ranked protocol is compared with what it could become: the 442 standalone protocols that are ranked or already record a token. The 92 of them whose token has a market cap are the only records that can price a launch.

**Value if it launches.** Log market cap regressed on size, with more terms offered one at a time (category effect, chain count, 7-day TVL growth, age). A term is kept only if it lowers the typical miss in both a leave-one-out test and a walk-forward test, by a hundredth at least. On this snapshot only the size curve survives (cap ∝ TVL^0.39): the median miss falls from ×4.65 to ×3.27, and from ×4.52 to ×2.11 walk-forward. A median, because a few tokens sit far from any curve.

**The chance it launches.** A logistic fit on the peers: does a protocol record a token, given how long it has run without one (the clock), its size, its category's token share, its chain count, its 7-day growth, the clock's bend, and whether a family of its name already records a token (the first word of its name, matched against the snapshot's own protocols that record a token). The same discipline applies, scored by ten-fold out-of-fold Brier and a walk-forward Brier. Six of the eight terms tried are kept: 0.184 against 0.248 for the base rate alone, 0.175 against 0.288 walk-forward, AUC 0.79, and 71% of peers called right where the base rate calls 55%. The 12-month chance is the clock's: `(P(age + 365d) − P(age)) ÷ (1 − P(age))`.

**Control.** A noise term derived from the slug's hash is offered to both fits. It must fail both tests, and on this snapshot it does.

**Implied value and its range.** `implied value = value if it launches × chance it launches`. Every row carries a range rather than a point: the fit's residuals, refit 200 times over resampled peers, plus each token left out and banded by the others. The page prints how often real caps land inside those bands (47% in the middle half, 77% in the wide one) rather than claiming a certainty the data does not have.

**Farm plans.** A protocol's category picks a family of actions; its chains pick the cheapest one to act on, from what a transaction costs on 31 named chains. Each row gets eight steps, each with its day, its cost and its time, and an economics line: plan size, what the launch would return, fees, hours, and a verdict against a wage: `FARM`, `MARGINAL` or `SKIP`. At the default plan (0.1% of TVL, 8% of the launch for users less a 10% haircut, a $15 wage) 24 of the 198 rows pay the wage.

## The page

`dashboard/index.html` loads `data.js` (the snapshot and the fingerprint) and four files of its own: `model.js`, `plan.js`, `view.js` and `ledger.css`. No framework and no network.

- **Cover**: five cards with the model's own record, then the lanes as one bar with the largest set-aside protocols named, a line of checks the page computes about itself, and three panels: the formula term by term with the clock beneath it, every term tried against both tests, and the size curve drawn over the 92 tokens it is fitted on.
- **Three tabs**: `Board` (198 ranked), `Tokens` (416 whose token already trades, each showing what the curve prints against its real cap) and `Set aside` (144, each with its reason).
- **Table**: TVL, 7-day change, time with no token, launch odds, value if launched, implied value with its range and net an hour. Every header sorts; name, category and chain filter; verdict chips keep the rows that pay.
- **Detail**: each protocol's drawer works its implied value out term by term, shows the figure every term read and the tokens nearest in size, then the eight steps as a table (when, what to do, cost, time) and the economics at the reader's settings.
- **Pins and compare**: tick rows and press `Compare`: the pinned rows are shown together with the best figure in each column shaded.
- **Farm sandbox**: the horizon, the plan size and the wage re-price and re-rank the board live; `board.json` always holds the 12-month board at the default plan.
- Every choice lives in the URL, so a filtered view, a detail view or a comparison can be linked.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Node.js 22.18 or later, standard library only. The program writes `board.json`, the dashboard's `data.js`, its `dashboard/` and `screenshots/`, and the judge's `dossier.json` to the output directory, byte for byte the same on every run. Open `out/dashboard/index.html` in a browser to read the board.

```
main.ts                 reads the snapshot, runs the model, writes the output
dashboard/model.js      lanes, the two fits and their tests, ranges, board.json's rows
dashboard/plan.js       farm plans and their economics
dashboard/view.js       the page
dashboard/ledger.css    the page's palette and layout
vendor/makefun-board.ts the dossier library the kit ships
screenshots/            the board, a detail view, a filtered view and a comparison
```

A protocol on the board records no token on DefiLlama: that is the record, never proof. The implied value is the model's own estimate from that record, not a market price and not a promise of an airdrop. Nothing here is advice.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
