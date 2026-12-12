# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zlolali/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zlolali/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Launch Ledger**: a token launch radar built from one sealed DefiLlama snapshot. It sorts every protocol into a lane, prices the launch of each one that records no token, gives that launch a chance, multiplies the two into an implied value, and hands each row a farm plan that says what to do, when, and what it costs.

The model lives in the dashboard (`dashboard/model.js`, `dashboard/plan.js`) and is run twice by the same bytes: once by `main.ts` to write `board.json`, and again by the page on every load. A fingerprint printed on the page is checked against the one `main.ts` wrote, so the board on screen is `board.json`.

## The model

**Lanes.** `laneOf` puts each of the snapshot's 758 protocols in exactly one lane: 198 are ranked (40 on the watchlist, 20 more that clear the floor, 138 early ones under it), 416 already record a token, and 144 are set aside as an exchange, a bridge, a staking product or a later release, which is what the snapshot's own watchlist rule does with them. The rules read category and name patterns only; no protocol is named in the code. Ranked by TVL alone, 17 of the first 20 protocols that record no token would be the ones set aside.

**Peers and comparables.** A ranked protocol is compared with what it could become: the 442 standalone protocols that are ranked or already record a token. The 92 of them whose token has a market cap are the only records that can price a launch.

**Value if it launches.** Log market cap regressed on size, with more terms offered one at a time (category effect, chain count, 7-day TVL growth, age). A term is kept only if it lowers the typical miss in both a leave-one-out test and a walk-forward test, by 1% at least, as a share of the miss. On this snapshot only the size curve survives (cap ∝ TVL^0.39): the median miss falls from ×4.65 to ×3.27, and from ×4.52 to ×2.11 walk-forward. A median, because a few tokens sit far from any curve. Over 200 refits on resampled tokens the curve's slope runs from 0.25 to 0.54, and the page says so.

**The chance it launches.** A logistic fit on the peers: does a protocol record a token, given how long it has run without one (the clock), its size, its category's token share, its chain count, its 7-day growth, the clock's bend, and whether a family of its name already records a token (the first word of its name, matched against the snapshot's own protocols that record a token). The same selection, one function for both fits, scored by ten-fold out-of-fold Brier and a walk-forward Brier. Six of the seven terms tried are kept: 0.184 against 0.248 for the base rate alone, 0.175 against 0.288 walk-forward. Out of fold, the odds mean what they say: peers the fit scored near 31% had a token 42% of the time, and no band of them is off by more than 11 points. The 12-month chance is the clock's: `(P(age + 365d) − P(age)) ÷ (1 − P(age))`.

**Control.** A noise term derived from the slug's hash is offered to both fits. It must fail both tests, and on this snapshot it does.

**Implied value and its range.** `implied value = value if it launches × chance it launches`. Every row carries a range rather than a point: the fit's residuals, refit 200 times over resampled peers, plus each token left out and banded by the others. The page prints how often real caps land inside those bands (47% in the middle half, 77% in the wide one) rather than claiming a certainty the data does not have.

**Farm plans.** A protocol's category picks a family of actions; its chains pick the cheapest one to act on, from what a transaction costs on 31 named chains. Each row gets eight steps, from a fresh wallet to the unwind, and each step says the dollars it moves, its fees and gas, its minutes and its transactions; `economics` totals them and asks whether the plan pays. What a launch would drop on the position is the implied value times the share that goes to users, times the position's share of what farmers are taken to hold. At the defaults (a $10,000 position, 8% to users, farmers holding a quarter of the TVL, a $15 wage, 52 weeks) 48 of the 198 rows pay the wage, 105 pay under it and 45 lose money. The interest the position would earn elsewhere is named in the plan and not charged. A sandbox re-prices every plan at another position, drop or wage, and each protocol's detail view shows its verdict at five positions from $1,000 to $100,000.

## The page

`dashboard/index.html` opens with a guide to its own source by the five things a radar is judged on, then loads `data.js` (the snapshot and the fingerprint) and four files of its own: `model.js`, `plan.js`, `view.js` and `ledger.css`. No framework and no network.

- **Cover**: a first sentence that states what is ranked, by what (what a launch would be worth × its chance), and what is never ranked, with the reason; under it the model as fitted, worth × chance, with every coefficient the two fits kept and the first row through it, on the masthead in every state; six cards, each a figure over a two-line note, with the model's own record, the plans that pay, and the watchlist's 40 of 40 beside the 20 more above the snapshot's $50M floor and the 138 early ones under it; every protocol accounted for, in a bar whose parts are as wide as each lane is deep and in pills that name each lane, with the largest ones set aside named in a red callout, the reason a board that puts any of them in its first rows, or counts a watchlist past 40, is not a working radar, and the size curve drawn beside it: the 92 tokens that trade in log cap on log TVL, and the fit the board uses; a line of ten checks the page runs on itself before it draws; and two panels: every term tried against both tests, and what the printed ranges and odds are worth. The panels fold away at the click of `Evidence`, so the board can be read table first.
- **Three tabs**: `Board` (198 ranked), `Tokens` (416 whose token already trades, with market cap and cap ÷ TVL; a comparable's detail view shows what the curve prints against its real cap) and `Set aside` (144, each with its reason).
- **Table**: TVL, 7-day change, time with no token, launch odds with a bar as long as each (a chance under 1% keeps its decimal), value if launched, implied value with its middle half drawn as a whisker, dollars to three significant figures under $100,000, and one column with the plan's verdict, net an hour, steps, chain, weeks, hours and cost. Every header sorts; name, category and chain filter; lane pills and verdict chips keep the rows they name; `CSV` and `JSON` save the table on screen, sorted and filtered as it stands, under the headers it shows.
- **Detail**: a protocol's plan as a table (when, what to do, cost, time) with its totals in transactions, dollars and hours; whether it pays at five positions; then its implied value worked out term by term, each term with what it added; the odds are printed to a tenth of a percent, and to a hundredth where the chance is under one, so the chance can be recomputed from them to within a point, and the five rows the fit gives no more than the model's floor say that their chance is held there, at 0.1% (on one of them the bent clock turns P back over the year).
- **Farm sandbox**: the position, the drop to users and the wage re-price every plan, with net an hour's arithmetic spelled out beneath; `board.json` always holds the 12-month board at the defaults.
- Every choice lives in the URL, so a filtered view or a detail view can be linked.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Node.js 22.18 or later, standard library only. The program writes `board.json`, the dashboard's `data.js`, its `dashboard/` and `screenshots/`, and the judge's `dossier.json` to the output directory, byte for byte the same on every run. Open `out/dashboard/index.html` in a browser to read the board.

```
main.ts                 reads the snapshot, runs the model, writes the output
dashboard/index.html    the page's frame and a guide to its source
dashboard/model.js      lanes, the two fits and their tests, ranges, the calibration, board.json's rows
dashboard/plan.js       farm plans and their economics
dashboard/view.js       the page and the checks it runs on itself
dashboard/ledger.css    the page's palette and layout
vendor/makefun-board.ts the dossier library the kit ships
screenshots/            the board with its evidence panels folded, a detail view, the watchlist alone, and the protocols on Ethereum whose plans pay, best first
```

A protocol on the board records no token on DefiLlama: that is the record, never proof. The implied value is the model's own estimate from that record, not a market price and not a promise of an airdrop. Nothing here is advice.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
