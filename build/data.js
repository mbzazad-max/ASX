/* Stock candles from repo mbzazad-max/stock-data (TradingView exports + weekly files; all of a stock's files merged, see findFile).
   - Finds the newest daily file of each stock by name ("ASX_DLY_CBA, 1D*.csv"; TradingView adds a random suffix on every
     export, so the name changes each upload). With several, the one whose last candle is newest wins.
   - Rows: time (M/D/YYYY), open, high, low, close, Volume. Stored here as 00:00 UTC of the trading date.
   - Closed candles only: an ASX day counts once 06:30 UTC of that date has passed (16:10 Sydney close in winter is 06:10
     UTC; in summer 05:10 UTC), so a file exported mid-session never feeds a forming day.
   - Weekly bars: Monday weeks of closed days; a week counts once its Friday has closed, or (Friday holiday) once the next Monday
     has started or a later day exists. Monthly: calendar months, closed
     once the month has ended.
   Any bad row stops the build (nothing invented, last good output kept by the caller). */
'use strict';
const fs = require('fs'), path = require('path');
const DAY = 86400, CLOSE_UTC = 6.5 * 3600;
/* when a trading day counts as closed, per market (owner, 2 Dec 2026: US stocks): ASX 06:30 UTC of the date (after the 16:10
   Sydney close in either season); US 16:30 New York time (after the 16:00 close; 21:30 UTC in winter, 20:30 UTC in summer). */
function nyOffsetH(t) {   // hours New York is behind UTC at time t (5 in winter, 4 in summer)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23', day: 'numeric' }).formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
  const h = +p.hour, utcH = new Date(t * 1000).getUTCHours(); return ((utcH - h) % 24 + 24) % 24;
}
const closeAt = (t, market) => (market === 'US' ? t + (16.5 + nyOffsetH(t + 12 * 3600)) * 3600 : t + CLOSE_UTC);

/* All of a stock's daily files are merged (owner, 2 Dec 2026: weekly 7-day files on top of one full-history file):
   files are applied oldest-last-candle first, so where dates overlap the newest file wins. Stops (nothing invented) when
   - a later file starts more than 10 calendar days after the data so far ends (a gap: upload the missing days), or
   - an overlapping close differs by more than 5% (likely a split or a differently adjusted export: re-export full history).
   The result must still be a full history (loadStock checks 1500+ days, or the stock's min_days). */
function findFile(dir, stem) {
  const c = fs.readdirSync(dir).filter((f) => f.startsWith(stem) && f.toLowerCase().endsWith('.csv'));
  if (!c.length) throw new Error('no file "' + stem + '*.csv" in ' + dir);
  const files = c.map((f) => ({ f, rows: parse(path.join(dir, f)) })).filter((x) => x.rows.length)
    .sort((a, b) => a.rows[a.rows.length - 1].t - b.rows[b.rows.length - 1].t || a.rows.length - b.rows.length || (a.f < b.f ? -1 : 1));
  const all = new Map(); let lastT = null;
  for (const { f, rows } of files) {
    if (lastT != null && rows[0].t > lastT + 10 * DAY) throw new Error(f + ' starts ' + day(rows[0].t) + ' but the data before it ends ' + day(lastT) + ': upload the missing days');
    for (const r of rows) {
      const p = all.get(r.t);
      if (p && Math.abs(r.c / p.c - 1) > 0.05) throw new Error(f + ': close on ' + day(r.t) + ' is ' + r.c + ' but ' + p.c + ' in an older file (split or different adjustment?): re-export the full history');
      all.set(r.t, r);
    }
    lastT = Math.max(lastT == null ? -Infinity : lastT, rows[rows.length - 1].t);
  }
  const rows = [...all.values()].sort((a, b) => a.t - b.t);
  return { f: files.length > 1 ? files[files.length - 1].f + ' + ' + (files.length - 1) + ' more' : files[0].f, rows };
}
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
function parse(file) {
  const L = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const head = L.shift().toLowerCase().split(',').map((x) => x.trim());
  const ix = (k) => { const i = head.indexOf(k); if (i < 0) throw new Error(path.basename(file) + ': no column ' + k); return i; };
  const it = ix('time'), io = ix('open'), ih = ix('high'), il = ix('low'), ic = ix('close'), iv = head.indexOf('volume');
  let prev = -Infinity;
  return L.map((ln, n) => {
    const p = ln.split(','), m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(p[it].trim()) || /^(\d{4})-(\d{2})-(\d{2})/.exec(p[it].trim());
    if (!m) throw new Error(path.basename(file) + ' row ' + (n + 2) + ': bad date ' + p[it]);
    const [y, mo, d] = p[it].includes('/') ? [+m[3], +m[1], +m[2]] : [+m[1], +m[2], +m[3]];
    const t = Date.UTC(y, mo - 1, d) / 1000, r = { t, o: +p[io], h: +p[ih], l: +p[il], c: +p[ic], v: iv >= 0 ? +p[iv] || 0 : 0 };
    if (![r.o, r.h, r.l, r.c].every((x) => Number.isFinite(x) && x > 0)) throw new Error(path.basename(file) + ' row ' + (n + 2) + ': bad price');
    if (t <= prev) throw new Error(path.basename(file) + ' row ' + (n + 2) + ': out of order');
    const wd = new Date(t * 1000).getUTCDay(); if (wd === 0 || wd === 6) throw new Error(path.basename(file) + ' row ' + (n + 2) + ': weekend date');
    r.h = Math.max(r.h, r.o, r.c); r.l = Math.min(r.l, r.o, r.c);
    prev = t; return r;
  });
}
const weekStart = (t) => t - ((new Date(t * 1000).getUTCDay() + 6) % 7) * DAY;
function group(D, keyOf, closedOf) {
  const out = []; let cur = null;
  for (const r of D) { const k = keyOf(r.t); if (!cur || cur.t !== k) { cur = { t: k, o: r.o, h: r.h, l: r.l, c: r.c, v: 0, last: r.t }; out.push(cur); } cur.h = Math.max(cur.h, r.h); cur.l = Math.min(cur.l, r.l); cur.c = r.c; cur.v += r.v; cur.last = r.t; }
  return out.map((x) => ({ ...x, closed: closedOf(x) }));
}
// everything one stock needs: closed daily, weekly (closed + forming), monthly
function loadStock(dir, S, now) {
  const { f, rows } = findFile(dir, S.file);
  const D = rows.filter((r) => closeAt(r.t, S.market) <= now);
  // 1500 closed days (about 6 years) unless the stock's config sets min_days (owner, 4 Dec 2026: HOOD, IPO Jul 2021, built
  // with a short history; the 200W needs about 1000 days)
  const MIN = S.min_days || 1500;
  if (D.length < MIN) throw new Error(S.name + ': only ' + D.length + ' closed days (needs ' + MIN + ')');
  for (let i = Math.max(1, D.length - 250); i < D.length; i++) if (Math.abs(D[i].c / D[i - 1].c - 1) > 0.4) throw new Error(S.name + ': impossible jump on ' + new Date(D[i].t * 1000).toISOString().slice(0, 10));
  const lastT = D[D.length - 1].t;
  const W = group(D, weekStart, (w) => new Date(w.last * 1000).getUTCDay() === 5 || w.t + 7 * DAY <= now || w.t < weekStart(lastT));
  const M = group(D, (t) => { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; },
    (m) => { const d = new Date(m.t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000 <= now; });
  return { file: f, D, W, M, dropped: rows.length - D.length, lastDay: lastT };
}
// a market-data style folder for the cycle engine: data/stock/<SYM>_1D.csv (t,o,h,l,c,v)
function writeSeries(md, S, D) {
  const [src, sym, tf] = S.series.split('/'), d = path.join(md, 'data', src); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, `${sym}_${tf}.csv`), 'time,open,high,low,close,volume\n' + D.map((r) => [r.t, r.o, r.h, r.l, r.c, r.v].join(',')).join('\n') + '\n');
}
module.exports = { findFile, parse, loadStock, writeSeries, weekStart, closeAt, DAY, CLOSE_UTC };
