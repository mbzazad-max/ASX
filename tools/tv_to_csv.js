/* Weekly stock data (owner, 2 Dec 2026): turns a TradingView MCP get_ohlcv answer (interval 1D) into a stock-data file in
   the TradingView export format (time,open,high,low,close,Volume), keeping closed sessions only.
   usage: node tools/tv_to_csv.js <EXCHANGE:TICKER> <answer.json> <out dir> [now unix] [--stem "<file stem>"]
   --stem: write to that stock's own file stem (config/stocks.json "file", e.g. "BATS_NVDA, 1D" when the history came from a BATS export)
   - answer.json: the get_ohlcv result as saved (rows or columns format; the whole answer or just its "bars").
   - Dates are the exchange's own trading date (bar time in the exchange's time zone).
   - A session counts as closed 30 minutes after its close (ASX 16:10 Sydney, US 16:00 New York). Today's forming bar is dropped.
   - Writes "<EXCHANGE>_DLY_<TICKER>, 1D_w<last date>.csv" and prints the file name, rows and date range. */
'use strict';
const fs = require('fs'), path = require('path');
const TZ = { ASX: ['Australia/Sydney', 16 * 60 + 40], NASDAQ: ['America/New_York', 16 * 60 + 30], NYSE: ['America/New_York', 16 * 60 + 30],
  AMEX: ['America/New_York', 16 * 60 + 30], CBOE: ['America/New_York', 16 * 60 + 30], BATS: ['America/New_York', 16 * 60 + 30], SP: ['America/New_York', 16 * 60 + 30] };
const argv = process.argv.slice(2), si = argv.indexOf('--stem'), STEM = si >= 0 ? argv.splice(si, 2)[1] : null;
const [sym, file, out, nowArg] = argv;
if (!sym || !file || !out) { console.error('usage: node tools/tv_to_csv.js <EXCHANGE:TICKER> <answer.json> <out dir> [now]'); process.exit(2); }
const [ex, tk] = sym.split(':');
if (!TZ[ex]) { console.error('unknown exchange ' + ex + ' (add its time zone and close to TZ)'); process.exit(2); }
const [tz, closeMin] = TZ[ex], now = nowArg ? +nowArg : Math.floor(Date.now() / 1000);
const local = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute }; };

let A = JSON.parse(fs.readFileSync(file, 'utf8')); if (A.bars) A = A.bars;
const rows = Array.isArray(A) ? A : A.t.map((t, i) => ({ t, o: A.o[i], h: A.h[i], l: A.l[i], c: A.c[i], v: A.v ? A.v[i] : 0 }));
const today = local(now);
const keep = rows.map((r) => ({ ...r, d: local(r.t).date })).filter((r) => r.d < today.date || (r.d === today.date && today.min >= closeMin));
if (!keep.length) { console.error(sym + ': no closed sessions in ' + file); process.exit(1); }
for (const r of keep) if (![r.o, r.h, r.l, r.c].every((x) => Number.isFinite(+x) && +x > 0)) { console.error(sym + ': bad price on ' + r.d); process.exit(1); }
const name = `${STEM || ex + '_DLY_' + tk + ', 1D'}_w${keep[keep.length - 1].d.replace(/-/g, '')}.csv`;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, name), 'time,open,high,low,close,Volume\n' + keep.map((r) => [r.d, r.o, r.h, r.l, r.c, Math.round(+r.v || 0)].join(',')).join('\n') + '\n');
console.log(`${name}: ${keep.length} closed days ${keep[0].d} to ${keep[keep.length - 1].d}` + (keep.length < rows.length ? ` (dropped ${rows.length - keep.length} forming)` : ''));
