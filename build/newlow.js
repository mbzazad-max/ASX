/* Stocks dashboard, Cycle tab: "When does the Bottom watch restart?" (owner, 2 Dec 2026).
   The Bottom watch keeps showing its old low until a close resets it. This works out, from the closed daily candles, the
   exact closes that would reset it, using the cycle engine's own definitions (build/gen/cycle_engine.js):
   - Early warning (fast layer): a 30-day closing low = a close at or below every close of the 30 trading days ending that
     day (fast(): r.c <= min of D[i-29..i]). So on each coming session the bar is the lowest of the previous 29 closes; it
     moves up as old, lower closes drop out of the window.
   - Swing confirmation: a 90-day closing low (lo90: close <= min of the 90 days ending that day) moves the low; a 90-day
     closing high (hi90) is an opposite turn, after which the watch follows the lowest close since that high (watch()).
   Each coming-session level assumes the sessions before it do not set a new low themselves (if one does, the watch has
   already restarted). Dates skip weekends and the ASX holidays listed below; anything else unknown is not invented. */
'use strict';
const DAY = 86400;
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const r2 = (v) => Math.round(v * 100) / 100;
// market holidays (closed) in the near future; extend when needed (US: NYSE/Nasdaq full-day closures)
const HOLIDAYS_US = new Set(['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);
const HOLIDAYS = new Set(['2026-12-25', '2026-12-28', '2027-01-01', '2027-01-26', '2027-03-26', '2027-03-29', '2027-04-26', '2027-06-14', '2027-12-27', '2027-12-28']);

function nextSessions(t, n, market) {
  const H = market === 'US' ? HOLIDAYS_US : HOLIDAYS, out = []; let d = t;
  while (out.length < n) { d += DAY; const w = new Date(d * 1000).getUTCDay(), s = day(d); if (w && w !== 6 && !H.has(s)) out.push(s); }
  return out;
}
const minAt = (D, a, b) => { let j = a; for (let i = a; i <= b; i++) if (D[i].c < D[j].c) j = i; return j; };
const maxAt = (D, a, b) => { let j = a; for (let i = a; i <= b; i++) if (D[i].c > D[j].c) j = i; return j; };

/* D: closed daily candles [{t,c,...}] oldest first; J: the cycle engine's cycle.json for the same data */
function newLow(D, J, N = 10, divs = [], market = 'ASX', ev = {}) {
  const n = D.length, last = D[n - 1], dates = nextSessions(last.t, N, market);
  // earnings (US stocks): the first session that trades on the news (the day itself if before the open, the next day if after the close)
  const reactDay = (e) => { const k = D.findIndex((r) => day(r.t) >= e.date); if (k < 0) return null; return e.when === 'amc' ? (D[k + (day(D[k].t) === e.date ? 1 : 0)] ? day(D[k + (day(D[k].t) === e.date ? 1 : 0)].t) : null) : day(D[k].t); };
  const exSet = new Map((divs || []).map((d) => [d.ex, d]));
  const sessions = dates.map((d, k) => {          // session k+1: window = the previous 29 closes, of which k are still to come
    const j = minAt(D, n - 29 + k, n - 1);
    return { day: d, level: r2(D[j].c), set_by: day(D[j].t), pct: r2((D[j].c / last.c - 1) * 100), ex_div: exSet.has(d) ? exSet.get(d).amt : undefined };
  });
  const bw = J.bottom_watch || {}, fast = bw.fast || {};
  const lo = minAt(D, n - 89, n - 1), hi = maxAt(D, n - 89, n - 1);
  const ex = fast.extreme || null, sw = bw.extreme || null;
  // was the current 30-day low set on (or within 3 sessions after) an ex-dividend date? Then part of the drop is the dividend.
  let exLow = null;
  if (ex) { const h = D.findIndex((r) => day(r.t) === ex.day); for (const d of divs || []) { const k = D.findIndex((r) => day(r.t) === d.ex); if (k >= 0 && h >= k && h - k <= 3) exLow = d; } }
  let earnLow = null;
  if (ex) { const h = D.findIndex((r) => day(r.t) === ex.day); for (const e of ev.earnings || []) { const r = reactDay(e); const k = r ? D.findIndex((x) => day(x.t) === r) : -1; if (k >= 0 && h >= k && h - k <= 3) earnLow = { ...e, react: r }; } }
  return {
    ex_low: exLow, earn_low: earnLow, market, earnings_next: ev.next || null, earnings_last: (ev.earnings || []).slice(-1)[0] || null,
    last: { day: day(last.t), close: r2(last.c) },
    fast: { extreme: ex, live: !fast.expired, sessions },
    swing: {
      extreme: sw, mode: bw.mode || null, since_turn: bw.since_turn || null,
      low90: { level: r2(D[lo].c), set_by: day(D[lo].t), pct: r2((D[lo].c / last.c - 1) * 100) },
      high90: { level: r2(D[hi].c), set_by: day(D[hi].t), pct: r2((D[hi].c / last.c - 1) * 100) },
    },
  };
}
module.exports = { newLow, nextSessions, HOLIDAYS, HOLIDAYS_US };
