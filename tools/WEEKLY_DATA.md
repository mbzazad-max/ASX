# Stock data fetch (every weekday 16:52 Sydney, scheduled task)

Owner's request (2 Dec 2026): stock data is updated every weekday after the ASX close (first set up weekly, changed to daily the same day) with the last days only, fetched by Claude from TradingView
(MCP) for the stocks in the owner's TradingView watchlist **"Stocks"** (id 209710123), ASX and US. Hand uploads of a
7-day export still work the same way.

## How the data fits together
- Repo `mbzazad-max/stock-data` holds, per stock, one full-history daily file plus any newer short files, all named
  `<EXCHANGE>_DLY_<TICKER>, 1D*.csv` (TradingView export format: `time,open,high,low,close,Volume`; dates `M/D/YYYY` or `YYYY-MM-DD`).
- The build (`build/data.js` `findFile`) merges all of a stock's files: newest file wins where days overlap. It stops,
  keeping the last good page, on a **gap** (a file starting 10+ calendar days after the data before it ends) or a close
  that differs **5%+** from an older file on the same day (split or a differently adjusted export: re-export full history).
- `tools/consolidate.js` folds each stock's files into one `<stem>_all.csv` with the same merge, so the folder stays one
  file per stock.
- A new stock needs **one full-history export by hand** (TradingView chart → Export chart data, 1D, all history) before
  weekly files can be added: the MCP can't move decades of candles cheaply. Until then consolidate lists it.

## The daily run (what the scheduled task does)
Claude only fetches data; GitHub Actions builds and deploys the board on its own schedule (weekdays 07:40 and 11:40 UTC, i.e. after the 16:52 Sydney fetch).
1. Clone `mbzazad-max/ASX` and `mbzazad-max/stock-data` (push access for stock-data).
2. Read watchlist 209710123 (TradingView MCP `mcp-watchlist-get-watchlist`). Symbols = every entry not starting `###`.
3. **Stocks with a board** (config/stocks.json `order`): for each, `mcp-tv-get-ohlcv` its `fetch` symbol (e.g. NASDAQ:NVDA,
   SP:SPX, ASX:CBA), interval 1D, count 15, format columns. Save the answer exactly as JSON, then
   `node tools/tv_to_csv.js <fetch symbol> <answer.json> <stock-data dir> --stem "<its file>"` (e.g. --stem "BATS_NVDA, 1D":
   the history came from a BATS export; TradingView's BATS and NASDAQ daily closes are the same, checked 2 Dec 2026).
   **Other watchlist symbols** (not on a board): find a full-history file for the ticker under any exchange prefix
   (`*_<TICKER>, 1D*.csv`, e.g. BATS_MSFT); if there is one, fetch and write with --stem set to that file's stem; if not,
   list the symbol as "needs a one-time full-history export" and fetch nothing.
   Check each written file's last close and row count against the answer's summary.
   Exchanges known to tv_to_csv: ASX, NASDAQ, NYSE, AMEX, CBOE, BATS, SP; another one is listed as skipped.
4. `node tools/consolidate.js <stock-data dir>`; a stock it can't merge stays as it was and is reported.
5. Commit and push stock-data ("Daily data <date>"). The build is not started from here.
6. Report: stocks updated (last date each), stocks waiting for a first full export, skipped exchanges, errors.

About 20–60 symbols means 1 watchlist call + 1 small candle call each per weekday: well inside normal use.

## Building pages for more stocks
Only stocks in `config/stocks.json` get dashboard pages; the weekly run keeps data for every watchlist stock that has a
full history, so a stock can be added later without a new export. US stocks also need a US close time in `build/data.js`
(today it treats a day as closed after 06:30 UTC, the ASX rule) before their pages are built.
