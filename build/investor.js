/* Stocks dashboard, Cycle tab: Investor entry (weekly), weekly buy zones and dividend dates (owner, 2 Dec 2026: "I invest;
   I look for 1-3 opportunities a year").
   Two weekly entry signals, chosen by a backtest on CBA 1998-2026 (see claude/stocks/investor_backtest.md in the Trading project):
     Deep dip      weekly RSI(7) <= 30 and the weekly close 10%+ below its 52-week closing high
     Bull pullback 50W above 100W; the week's low within 1% of the 50W, the close above it; weekly RSI(7) <= 40
   Each signal counts once per 13 weeks. Record per signal (every case since the 100W exists):
     edge   = average weekly close from 26 weeks before to 26 weeks after / entry close - 1 (how much cheaper than buying
              the same amount every week over that year); 52w = close 52 weeks later; max drop = lowest close within 52 weeks.
   Closed weeks only (Monday weeks, closed on their last trading day). Price only: dividends are not in the returns. */
'use strict';
const DAY = 86400;
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const r2 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pc = (a, b) => (a / b - 1) * 100;

function wilder(C, p) {
  const out = C.map(() => null), G = C.map(() => null), L = C.map(() => null); let g = 0, l = 0;
  for (let i = 1; i < C.length; i++) {
    const ch = C[i] - C[i - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0);
    if (i <= p) { g += up / p; l += dn / p; } else { g = (g * (p - 1) + up) / p; l = (l * (p - 1) + dn) / p; }
    if (i >= p) { out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); G[i] = g; L[i] = l; }
  }
  return { rsi: out, g: G, l: L };
}
const smaArr = (C, p) => { const o = C.map(() => null); let s = 0; for (let i = 0; i < C.length; i++) { s += C[i]; if (i >= p) s -= C[i - p]; if (i >= p - 1) o[i] = s / p; } return o; };

/* W: closed weekly bars [{t,h,l,c}] oldest first; D: closed daily bars; divs: [{ex:'YYYY-MM-DD', amt}] */
function investor(W, D, divs, read, market = 'ASX') {
  const C = W.map((w) => w.c), Lo = W.map((w) => w.l), n = C.length;
  const R = wilder(C, 7), r7 = R.rsi;
  const s = { 20: smaArr(C, 20), 50: smaArr(C, 50), 100: smaArr(C, 100), 200: smaArr(C, 200) };
  const hi52 = C.map((_, i) => Math.max(...C.slice(Math.max(0, i - 51), i + 1)));
  const start = s[100].findIndex((v) => v != null);
  const SIG = {
    dip: { name: 'Deep dip', rule: 'Weekly RSI(7) at or below 30 and the weekly close 10%+ below its 52-week closing high',
      f: (i) => r7[i] != null && r7[i] <= 30 && C[i] <= hi52[i] * 0.9 },
    pull: { name: 'Bull pullback', rule: '50W above the 100W; the week dips to within 1% of the 50W and closes above it; weekly RSI(7) at or below 40',
      f: (i) => s[50][i] != null && s[100][i] != null && s[50][i] > s[100][i] && Lo[i] <= s[50][i] * 1.01 && C[i] > s[50][i] && r7[i] <= 40 },
  };
  const exIn = (i) => (divs || []).find((d) => { const t = Date.parse(d.ex + 'T00:00:00Z') / 1000; return t >= W[i].t && t < W[i].t + 7 * DAY; });
  const one = (i) => {
    const e = i + 26 < n ? pc(C.slice(i - 26, i + 27).reduce((a, b) => a + b, 0) / 53, C[i]) : null;
    const f52 = i + 52 < n ? pc(C[i + 52], C[i]) : null;
    const dd = pc(Math.min(...C.slice(i, Math.min(n, i + 53))), C[i]);
    const ex = exIn(i);
    return { week: day(W[i].t), close: r2(C[i]), rsi7: r2(r7[i]), from_high: r2(pc(C[i], hi52[i])), bear: s[100][i] != null && C[i] < s[100][i],
      edge: r2(e), r52: r2(f52), max_drop: i + 52 < n ? r2(dd) : null, drop_so_far: i + 52 < n ? null : r2(dd), ex_div: ex ? ex.ex : null };
  };
  const summ = (ev) => {
    const done = ev.filter((x) => x.edge != null), y = ev.filter((x) => x.r52 != null);
    return { n: ev.length, per_year: r2(ev.length / ((W[n - 1].t - W[start].t) / (365.25 * DAY))),
      edge_med: r2(med(done.map((x) => x.edge))), edge_pos: done.length ? Math.round(done.filter((x) => x.edge > 0).length / done.length * 100) : null,
      r52_med: r2(med(y.map((x) => x.r52))), r52_up: y.length ? Math.round(y.filter((x) => x.r52 > 0).length / y.length * 100) : null,
      drop_med: r2(med(y.map((x) => x.max_drop))), drop_worst: y.length ? r2(Math.min(...y.map((x) => x.max_drop))) : null,
      bear_n: ev.filter((x) => x.bear).length };
  };
  const out = { signals: {} };
  for (const [k, S] of Object.entries(SIG)) {
    const ev = []; let last = -999;
    for (let i = start; i < n; i++) if (S.f(i) && i - last >= 13) { ev.push(one(i)); last = i; }
    out.signals[k] = { name: S.name, rule: S.rule, record: summ(ev), events: ev.reverse(), on_last_week: S.f(n - 1), fired_last_week: !!ev.length && ev[0].week === day(W[n - 1].t) };
  }
  // baseline: buying every week
  const all = []; for (let i = start; i < n; i++) all.push(one(i));
  out.baseline = summ(all);
  out.since = day(W[start].t);

  // where it stands, and the weekly close that would fire each signal this week (if the forming week closed there)
  const k = n - 1, g = R.g[k], l = R.l[k], last = C[k];
  const p30 = last - Math.max(0, 14 * g - 6 * l), p40 = last - Math.max(0, 9 * g - 6 * l);   // Wilder RSI(7) <= 30 / <= 40 next week
  const hiNext = Math.max(...C.slice(k - 50, k + 1));
  const s49 = C.slice(k - 48, k + 1).reduce((a, b) => a + b, 0) / 49;                          // close > its own 50W
  out.now = { week: day(W[k].t), close: r2(last), rsi7: r2(r7[k]), hi52: r2(hi52[k]), from_high: r2(pc(last, hi52[k])),
    s20: r2(s[20][k]), s50: r2(s[50][k]), s100: r2(s[100][k]), s200: r2(s[200][k]), bull_setup: s[50][k] > s[100][k], read: read || null,
    dip_trigger: r2(Math.min(p30, hiNext * 0.9)), dip_rsi_level: r2(p30), dip_high_level: r2(hiNext * 0.9),
    pull_band: s[50][k] > s[100][k] && p40 > s49 ? [r2(s49), r2(p40)] : null, pull_rsi_level: r2(p40) };

  // weekly buy zones: how CBA treated each weekly SMA when it came down to it from above (low within 1%)
  out.zones = [20, 50, 100, 200].map((N) => {
    const S = s[N], b = { all: [0, 0], bull: [0, 0], other: [0, 0] }, after = [];
    for (let i = Math.max(start, 1); i < n; i++) {
      if (S[i] == null || S[i - 1] == null || C[i - 1] <= S[i - 1] || Lo[i] > S[i] * 1.01) continue;
      const held = C[i] > S[i], reg = s[50][i] > s[100][i] ? 'bull' : 'other';
      b.all[1]++; b[reg][1]++; if (held) { b.all[0]++; b[reg][0]++; if (i + 26 < n) after.push(pc(C[i + 26], C[i])); }
    }
    const P = (x) => (x[1] ? Math.round(x[0] / x[1] * 100) : null);
    return { sma: N + 'W', level: r2(S[k]), pct: r2(pc(S[k], last)), tests: b.all[1], held: P(b.all), bull_tests: b.bull[1], bull_held: P(b.bull), other_tests: b.other[1], other_held: P(b.other), after26_med: r2(med(after)) };
  });

  // dividends
  if (divs && divs.length) {
    const lastT = D[D.length - 1].t, past = divs.filter((d) => Date.parse(d.ex + 'T00:00:00Z') / 1000 <= lastT).sort((a, b) => (a.ex < b.ex ? 1 : -1));
    const ttm = past.filter((d) => Date.parse(d.ex + 'T00:00:00Z') / 1000 > lastT - 365 * DAY).reduce((a, d) => a + (d.amt || 0), 0);
    const px = D[D.length - 1].c, lastEx = past[0];
    const drop = (d) => { const t = Date.parse(d.ex + 'T00:00:00Z') / 1000, i = D.findIndex((r) => r.t >= t); return i > 0 && D[i].t === t ? r2(pc(D[i].c, D[i - 1].c)) : null; };
    const US = market === 'US';
    out.dividends = { market, small: US && ttm / px * 100 < 1.5, ttm: r2(ttm), yield: r2(ttm / px * 100), grossed: US ? null : r2(ttm / 0.7 / px * 100), last: lastEx ? { ...lastEx, move: drop(lastEx) } : null,
      recent: past.slice(0, 8).map((d) => ({ ...d, move: drop(d), pct: d.amt ? r2(d.amt / D[Math.max(0, D.findIndex((r) => r.t >= Date.parse(d.ex + 'T00:00:00Z') / 1000) - 1)].c * 100) : null })),
      next_hint: US ? 'Paid quarterly; each ex-date is announced a few weeks ahead.' : 'CBA goes ex-dividend about a week after its results: mid-February (interim) and mid-August (final). The exact date is set when the result is announced.' };
  }
  return out;
}
module.exports = { investor, wilder };
