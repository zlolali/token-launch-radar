# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zalana28/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zalana28/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads one sealed snapshot of every protocol DefiLlama tracks, finds the ones whose record shows no token and that are not a wrapped, staked or bridged product of one that already trades, and ranks them by what their launch would be worth. Each row carries the steps to farm it — what to do, what it costs, how long it takes.

The implied value is derived entirely from the snapshot's own figures:

```
implied_value_usd = tvl_usd × comps × momentum × patience
```

- **comps** — the median market-cap-to-TVL ratio of the snapshot's live tokens in the protocol's own category (where a category carries at least 8 live tokens), or of all 128 live tokens otherwise, clamped to [0.05, 3].
- **momentum** — `1 + 0.5 × clamp(change_7d, -60, +120)/100`.
- **patience** — `0.7 + 0.6 × min(age_days, 1095)/1095`, age counted from DefiLlama's `listed_at`.

No protocol name is special-cased: the same function scores every row, and the board carries 198 protocols — the 40 the snapshot's watchlist names, plus 158 early finds below its $50M floor. The dashboard is a static page that renders with no network: a sortable, filterable board, a detail view for every protocol with the value breakdown and its farm plan, and a model panel showing the comps table the values draw on.

A protocol here is one that **records no token** — that is DefiLlama's record, never proof one does not exist. The implied value is the radar's own claim, not a market price and not a prediction of an airdrop.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Node.js 22.18 or later, standard library only. The program writes `board.json`, the dashboard's `data.js`, its `dashboard/` and `screenshots/`, and the judge's `dossier.json` to the output directory. Open `out/dashboard/index.html` in a browser to read the board.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
