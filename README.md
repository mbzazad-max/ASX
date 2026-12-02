# Stocks dashboard (repo ASX)

Opens at `https://dashboards.mbzazad.workers.dev/asx/` (home site tile **Stocks**, owner login). Worker `asx`
(`workers_dev: false`, reached only through the home site's `ASX` service binding). Rebuilt 2 Dec 2026, replacing the
first version made with ChatGPT.

**Same logic as the crypto dashboards, nothing re-invented.** The analysis code is copied byte-for-byte from the other
repos into `reference/` (checked against `reference/SOURCE_SHA256SUMS` on every build) and every change for stocks is a
listed text edit in `tools/` that must match exactly or the build stops.

| Page | Path | Engine (from) | Stock edits |
|---|---|---|---|
| Stocks list | `/asx/` | — | — |
| CBA · RSI Analysis | `/asx/cba/` | Stablecoin RSI page (Stablecoin-RSI `reference/index.original.html`) | `tools/make_rsi.js`: the series is the stock (no inversion, no BTC), Daily + Weekly only, weekly early warning from the daily, ASX trading-day dates, weekly gate → daily trigger, wording |
| CBA · Cycle | `/asx/cba/cycle/` | BTC & ETH cycle engine + renderer (BTC-ETH-Dashboard `build/usdtd.js`, `public/usdtd.js`) | `tools/make_cycle.js`: `--asset=stock` reads `config/stocks.json` (own cycle dates, ASX trading days like the S&P 500 tab, no BTC column) |
| CBA · Cycle · Investor entry, weekly buy zones, dividends | top of the Cycle tab | `build/investor.js` (backtested weekly signals: Deep dip = weekly RSI(7) ≤ 30 and 10%+ under the 52-week high; Bull pullback = 50W > 100W, dip to the 50W, RSI(7) ≤ 40), `config/dividends.json`; alert `build/investor_alert.js` → GitHub issue | daily early-warning tables folded behind “Show” (build/ui/investor.js) |
| CBA · Cycle · Trade plan | top of the Cycle tab | BTC & ETH page's level engine (`dash.calc('tp_engine')`) + `build/structure.js` (MSS) + `build/levels_core.js` | `tools/make_tp.js`: 1D and 1W levels only; `build/tradeplan.js`: daily MSS, buy / trim checklists |

## Data
- Repo `mbzazad-max/stock-data`: per stock one full-history daily file plus newer short files (weekly 7-day files, fetched
  every Monday by a scheduled Claude task from the TradingView watchlist "Stocks", or uploaded by hand). The build merges
  all of a stock's `<EXCHANGE>_DLY_<TICKER>, 1D*.csv` files (newest wins on overlap; stops on a gap or a 5%+ mismatch).
  See `tools/WEEKLY_DATA.md`. Weekly and monthly bars are built from closed days, so 1W files are not needed.
- Closed candles only: an ASX day counts after 06:30 UTC; a week counts once its Friday has closed.
- The page header says how many trading days the data is behind.

## Adding a stock
1. Upload its daily export (e.g. `ASX_DLY_BHP, 1D.csv`, full history) to stock-data.
2. Add it to `config/stocks.json` (`order` and `coins`): file stem, its own cycle dates (closing tops and bottoms of 20%+
   moves), regimes and wording. Push; the workflow builds and deploys.

## Runs
`.github/workflows/build.yml`: on push to main, by hand, and Mon–Fri 07:40 and 11:40 UTC (after the ASX close). It checks
the originals, builds, commits `public/`, `history/` and `build/gen/`, and deploys. Secrets: `CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_ACCOUNT_ID` (already set). `history/<sym>_log.json` is the permanent swing log (like `btc_log.json`).

## Tests
`node tests/render.js <node_modules with playwright-core and d3> [chrome]`: Stocks list, RSI Analysis and Cycle at desktop
and phone width, no errors, no NaN/undefined, no sideways scroll. 2 Dec 2026: passed. Independent check the same day: daily
RSI(7) 56.58, weekly RSI(7) 65.23, 50W 165.265, 100W 165.317, 200W 140.803 recomputed outside the build, identical.

Not financial advice.
