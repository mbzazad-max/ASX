/* Investor entry alert (owner, 2 Dec 2026): after each build, for every stock, if a weekly entry signal (build/investor.js)
   fired on the last closed week and that week has not been alerted yet, write an alert for the workflow to send as a
   GitHub issue (the email). State: history/investor_alerts.json. The first run saves the state only.
   usage: node build/investor_alert.js <alert file to write>   (no file is written when there is nothing to send) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '/tmp/investor_alert.md';
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'stocks.json'), 'utf8'));
const SF = path.join(ROOT, 'history', 'investor_alerts.json');
let state = null; try { state = JSON.parse(fs.readFileSync(SF, 'utf8')); } catch (e) { /* first run */ }
const first = !state; state = state || { stocks: {}, log: [] };
const lines = [], titles = [];
for (const sym of CFG.order) {
  let P; try { P = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', sym.toLowerCase(), 'cycle', 'investor.json'), 'utf8')); } catch (e) { continue; }
  const newStock = !state.stocks[sym];   // a stock's first build saves its state only (no alert for an old signal)
  const S = state.stocks[sym] = state.stocks[sym] || { alerted: [] };
  for (const k of ['dip', 'pull']) {
    const G = P.signals[k]; if (!G.fired_last_week) continue;
    const id = k + ':' + P.now.week; if (S.alerted.includes(id)) continue;
    S.alerted.push(id);
    if (first || newStock) continue;
    const r = G.record;
    titles.push(`${sym} ${G.name}`);
    lines.push(`### ${sym}: ${G.name} (week of ${P.now.week})`, '',
      `Weekly close **$${P.now.close.toFixed(2)}**, weekly RSI(7) ${P.now.rsi7}, ${P.now.from_high}% from the 52-week closing high ($${P.now.hi52.toFixed(2)}). Weekly read: ${P.now.read}.`, '',
      `Rule: ${G.rule}.`, '',
      `Past record (${r.n} cases since ${P.since}, about ${r.per_year} a year): bought ${r.edge_med}% cheaper than buying every week (${r.edge_pos}% of times); 52 weeks later median ${r.r52_med}% (up ${r.r52_up}%); lowest close within a year median ${r.drop_med}%, worst ${r.drop_worst}%.` +
      (k === 'dip' && P.now.read === 'Bear' ? ' The read is Bear: the first signal in a new bear can be early; buying in parts is the usual way to handle that.' : ''), '',
      `Board: https://dashboards.mbzazad.workers.dev/asx/${sym.toLowerCase()}/cycle/`, '');
    state.log.push({ at: new Date().toISOString(), sym, signal: k, week: P.now.week, close: P.now.close });
  }
}
fs.writeFileSync(SF, JSON.stringify(state, null, 1));
if (lines.length) {
  fs.writeFileSync(OUT, `Investor entry: ${titles.join(', ')}\n` + lines.join('\n') + '\nPast record, not a forecast; not financial advice.\n\n@mbzazad-max\n');
  console.log('alert written: ' + titles.join(', '));
} else console.log(first ? 'first run: state saved, no alert' : 'no new investor signal');
