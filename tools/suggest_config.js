/* Suggests a config/stocks.json entry for a new stock from its daily closes (template Part B 4): cycle dates = closing
   tops and bottoms of big moves, found with a zigzag on closes. The move size is 20% scaled by the stock's weekly volatility
   against CBA's (3.06%), so a volatile stock is not cut into dozens of "bears"; bounded 15-50%.
   usage: node tools/suggest_config.js <stock-data dir> <SYM> "<file stem>" "<full name>" <exchange> <market> [threshold%]
   Prints the JSON entry; a human checks it (names, which bears to compare) before it goes into config/stocks.json. */
'use strict';
const { findFile } = require('../build/data.js');
const [, , dir, sym, stem, full, exch, market, thrArg] = process.argv;
const DAY = 86400, day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nice = (s) => { const d = new Date(s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const my = (s) => { const d = new Date(s + 'T00:00:00Z'); return MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const yy = (a, b) => { const A = a.slice(0, 4), B = b ? b.slice(0, 4) : null; return !B ? A : A === B ? A : A + '–' + B.slice(2); };
const { rows } = findFile(dir, stem);
const C = rows.map((r) => r.c), T = rows.map((r) => day(r.t));
const lr = []; for (let i = 5; i < C.length; i += 5) lr.push(Math.log(C[i] / C[i - 5]));
const mu = lr.reduce((a, b) => a + b) / lr.length, vol = Math.sqrt(lr.reduce((a, b) => a + (b - mu) ** 2, 0) / lr.length);
const thr = thrArg ? +thrArg / 100 : Math.min(0.5, Math.max(0.15, Math.round(0.2 * vol / 0.0306 * 100) / 100));
// zigzag on closes
const piv = []; let dir1 = 0, hi = 0, lo = 0;
for (let i = 1; i < C.length; i++) {
  if (dir1 >= 0) { if (C[i] > C[hi]) hi = i; if (C[i] <= C[hi] * (1 - thr)) { piv.push({ i: hi, k: 'top' }); dir1 = -1; lo = i; continue; } }
  if (dir1 <= 0) { if (C[i] < C[lo]) lo = i; if (C[i] >= C[lo] * (1 + thr)) { piv.push({ i: lo, k: 'bottom' }); dir1 = 1; hi = i; continue; } }
}
// the open swing: the running extreme since the last pivot
const legs = [];
for (let j = 0; j < piv.length; j++) {
  const a = piv[j], b = piv[j + 1];
  const from = T[a.i], to = b ? T[b.i] : null, endI = b ? b.i : C.length - 1;
  const chg = (C[endI] / C[a.i] - 1) * 100, days = (rows[endI].t - rows[a.i].t) / DAY;
  let kind = a.k === 'top' ? 'bear' : 'bull', name;
  if (kind === 'bear') name = (days < 75 ? 'Crash' : chg <= -thr * 200 || days >= 270 ? 'Bear' : 'Drop') + ' ' + yy(from, to || T[endI]);
  else name = (b && days >= 120 ? 'Bull' : 'Rally') + ' ' + yy(from, to || T[endI]);
  if (!b) name += ' (so far)';
  legs.push({ id: (kind === 'bear' ? 'bear' : 'bull') + from.slice(2, 4) + to?.slice(2, 4), name, kind, from, to, chg: Math.round(chg), days: Math.round(days) });
}
legs.forEach((L, k) => { L.id = (L.kind === 'bear' ? (L.name.startsWith('Crash') ? 'crash' : L.name.startsWith('Drop') ? 'drop' : 'bear') : (L.name.startsWith('Bull') ? 'bull' : 'rally')) + (L.to || T[C.length - 1]).slice(2, 4); });
const seen = {}; legs.forEach((L) => { seen[L.id] = (seen[L.id] || 0) + 1; if (seen[L.id] > 1) L.id += String.fromCharCode(96 + seen[L.id]); });
// cycle dates: t3 = top that started the latest down leg (if the open leg is down: its start; if up: the previous down leg);
// t2/b2 = the latest down leg before that lasting 150+ days (a bear, not a quick crash); t1/b1 = the deepest down leg before t2
const downs = legs.filter((L) => L.kind === 'bear');
const open = legs[legs.length - 1];
const t3leg = open.kind === 'bear' ? open : downs.filter((L) => L.to).slice(-1)[0];
const before = downs.filter((L) => L.to && L.from < t3leg.from);
const t2leg = before.filter((L) => L.days >= 150).slice(-1)[0] || before.slice(-1)[0];
const t1leg = before.filter((L) => L.from < t2leg.from).sort((a, b) => a.chg - b.chg)[0] || null;
const start = T[Math.min(C.length - 1, 200 * 5)], first = T[0];
const lab = (L) => (L.from < '2009-03-10' && (L.to || '9') > '2008-06-01' ? 'GFC ' : '') + L.name.replace(/^(Bear|Drop|Crash) /, '').replace(' (so far)', '');
const cfg = {
  name: sym, full, exchange: exch, market, fetch: process.env.FETCH || `${exch}:${sym}`, file: stem, series: `stock/${sym}/1D`,
  source: `TradingView ${exch}:${sym} (repo stock-data, uploaded by hand)`, an: /^[AEFHILMNORSX]/.test(sym) ? 'an' : 'a',
  start, since: first.slice(0, 4) + '-01-01', read_from: start,
  turning: [...new Set([t1leg && t1leg.id, ...legs.slice(-5).map((L) => L.id)].filter(Boolean))],
  regimes: legs.map(({ id, name, kind, from, to }) => ({ id, name, kind, from, to })),
  cy: { t1: t1leg ? t1leg.from : null, t1l: t1leg ? my(t1leg.from) : '', b1: t1leg ? t1leg.to : null, t2: t2leg.from, t2l: my(t2leg.from), b2: t2leg.to, b2l: my(t2leg.to), t3: t3leg.from, t3l: my(t3leg.from) },
  pasts_labels: [t1leg ? lab(t1leg) : '', lab(t2leg)],
  why_bear: `the bear pattern (${sym} was below its 100W in its past bears${t1leg ? ', ' + lab(t1leg) : ''} and ${lab(t2leg)})`,
  why_turn: '',
  sinceY: first.slice(0, 4), readSince: my(start), chart: [first.slice(0, 4) + '-01-01', 'Since ' + first.slice(0, 4)],
  sig: `Since the 200W first exists (${my(start)}); daily history from ${my(first)}.`, vsBtc: '',
  behave: `${sym}'s bulls, drops and bears are dated from its own closing tops and bottoms (moves of ${Math.round(thr * 100)}% or more, ${sym}'s volatility-scaled version of CBA's 20%): ` + downs.map((L) => `${lab(L)} (${L.chg}%)`).join(', ') + '.',
  dates: piv.map((p) => `${p.k === 'top' ? 'top' : 'low'} ${nice(T[p.i])}`).join(', '),
  hist: `${sym} daily history starts ${nice(first)} (TradingView export, split-adjusted prices as exported). US markets trade Monday to Friday: day counts are trading days and a week closes on its last trading day (usually Friday).`,
};
console.error(`${sym}: weekly vol ${(vol * 100).toFixed(2)}% -> move size ${Math.round(thr * 100)}%; ${legs.length} legs; t1 ${cfg.cy.t1}->${cfg.cy.b1}, t2 ${cfg.cy.t2}->${cfg.cy.b2}, t3 ${cfg.cy.t3}`);
console.error(legs.map((L) => `  ${L.id.padEnd(8)} ${L.name.padEnd(26)} ${L.from} -> ${L.to || 'now'} ${L.chg}% ${L.days}d`).join('\n'));
console.log(JSON.stringify(cfg));
