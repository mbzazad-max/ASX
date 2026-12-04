/* Weekly stock data (owner, 2 Dec 2026): folds every daily file of each stock in stock-data into one full-history file,
   using the build's own merge (build/data.js findFile: newest file wins on overlap; stops on a gap or a >5% mismatch).
   usage: node tools/consolidate.js <stock-data dir>
   For each stem "<EXCHANGE>_DLY_<TICKER>, 1D" with 2+ files: writes "<stem>_all.csv" (TradingView export format, dates
   as YYYY-MM-DD) and deletes the files it merged. A stock whose merge fails is left untouched and listed (exit 1).
   Stems with only weekly files (no full history yet) are listed as needing a one-time full export. 1W files are not touched. */
'use strict';
const fs = require('fs'), path = require('path');
const { findFile } = require('../build/data.js');
const dir = path.resolve(process.argv[2] || '../stock-data');
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
// a stock with a board may set its own minimum history (config/stocks.json min_days, e.g. HOOD 1000)
const MIN = (() => { const m = {}; try { const c = require('../config/stocks.json'); for (const k of c.order) m[c.coins[k].file] = c.coins[k].min_days || 1500; } catch (e) {} return m; })();
const stems = [...new Set(fs.readdirSync(dir).filter((f) => /, 1D.*\.csv$/i.test(f)).map((f) => f.slice(0, f.indexOf(', 1D') + 4)))].sort();
let bad = 0;
for (const stem of stems) {
  const files = fs.readdirSync(dir).filter((f) => f.startsWith(stem) && f.toLowerCase().endsWith('.csv'));
  try {
    const { rows } = findFile(dir, stem);
    if (rows.length < (MIN[stem] || 1500)) { console.log(`${stem}: only ${rows.length} days, no full history yet: export the full daily history from TradingView once`); continue; }
    if (files.length < 2) { console.log(`${stem}: ${rows.length} days to ${day(rows[rows.length - 1].t)} (1 file)`); continue; }
    const out = stem + '_all.csv', tmp = path.join(dir, '.' + out + '.tmp');
    fs.writeFileSync(tmp, 'time,open,high,low,close,Volume\n' + rows.map((r) => [day(r.t), r.o, r.h, r.l, r.c, r.v].join(',')).join('\n') + '\n');
    for (const f of files) fs.unlinkSync(path.join(dir, f));
    fs.renameSync(tmp, path.join(dir, out));
    console.log(`${stem}: ${files.length} files -> ${out}, ${rows.length} days to ${day(rows[rows.length - 1].t)}`);
  } catch (e) { bad++; console.log(`${stem}: NOT merged (${e.message})`); }
}
process.exit(bad ? 1 : 0);
