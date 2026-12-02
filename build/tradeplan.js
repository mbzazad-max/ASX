/* Trade plan for a stock (Cycle tab), on DAILY and WEEKLY levels only, for long swings (spot, no shorts).
   Owner's request (1 Dec 2026): "a trade plan based on support/resistance & other price action confluences like u developed
   for BTC, but for stocks we will play in daily & weekly levels".

   1. Levels: the BTC & ETH page's own "Level and setup engine" (build/gen/tp_engine.js, cut from the original page by
      tools/make_tp.js): swing / equal highs-lows, breakout-retest shelves, order blocks, FVGs, EMAs, fib, volume nodes on
      1D and 1W, clustered into zones where 3+ methods agree; spot setups per timeframe (buy zone, entry, ATR stop, targets
      at 2R+), the staged 40/60 plan, Bull case / Bear case lines, bias and regime. Unchanged rules.
   2. Structure: build/structure.js (byte-identical copy of the BTC & ETH dashboard's 4H market-structure-shift module) run
      on DAILY candles: sweep of a swing low -> daily close above the last lower high with displacement (FVG or 1.2x ATR
      body). Entry = middle of the FVG (or a retest of the broken high), stop = sweep low - 0.25x daily ATR, live for 30
      trading days. The mirror (bearish) is used for trims only.
   3. Checklists, the same shape as the BTC Trade plan's spot buy / trim lists (the futures-data checks are replaced by the
      stock's own RSI(7) swings and the cycle tab's read, since a stock has no funding / open interest):
        Buy:  at a buy zone · daily bullish MSS from it (required) · daily RSI(7) reset (closed at/under 30 within 10 days,
              now back above) · weekly read not Bear · 2+ early bottom signs on the live 30-day low
        Trim: at a sell zone · daily bearish MSS from it · daily RSI(7) at/over 70 within 10 days, now rolling over ·
              weekly RSI(7) at/over 70 · 2+ early top signs on the live 30-day high
      Verdict (as on BTC): no structure shift = Wait (a small starter only when 3+ other checks are green and the weekly
      trend is up). With it: 3-4 green = starter at the MSS entry, 5/5 = main buy; half size while the weekly read is Bear
      or Turning bear. Rules of thumb, not backtested on CBA yet; not financial advice. */
'use strict';
const tpEngine = require('./gen/tp_engine.js');
const MS = require('./structure.js');
const DAY = 86400;
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);

function rsi7(c) {                       // the Stablecoin RSI page's rsiSeries (Wilder, P = 7)
  const P = 7, out = new Array(c.length).fill(null); if (c.length <= P) return out;
  let g = 0, l = 0;
  for (let i = 1; i <= P; i++) { const d = c[i] - c[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
  g /= P; l /= P; out[P] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = P + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (P - 1) + Math.max(d, 0)) / P; l = (l * (P - 1) + Math.max(-d, 0)) / P; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  return out;
}
const r2 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);

module.exports = function tradePlan(D, Wc, J) {
  const rows = (A) => A.map((r) => ({ open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
  const e = tpEngine(null, rows(D), rows(Wc), [])[0];
  const spot = e.spot, last = D[D.length - 1];
  const B = { o: D.map((r) => r.o), h: D.map((r) => r.h), l: D.map((r) => r.l), c: D.map((r) => r.c) };
  const ev = MS.detect(B), bull = MS.activeAt(B, ev, 1), bear = MS.activeAt(B, ev, -1);
  const mss = (m) => m && { dir: m.dir > 0 ? 'bull' : 'bear', level: r2(m.level), sweep: r2(m.sweep), sweep_day: day(D[m.sweep_i].t), break_day: day(D[m.break_i].t), conf_day: day(D[m.conf_i].t),
    entry: r2(m.entry), stop: r2(m.stop), fvg: m.fvg && { lo: r2(m.fvg.lo), hi: r2(m.fvg.hi) }, age: m.age, left: MS.EXPIRY - m.age };
  const lastEv = (dir) => { const x = ev.filter((q) => q.dir === dir).pop(); return x && { day: day(D[x.conf_i].t), level: r2(x.level), sweep: r2(x.sweep) }; };

  // zones: the daily spot setup's buy zone (or the weekly's), and the nearest sell zone
  const s1d = e.spot_setups.find((s) => s.tf === '1D') || {}, s1w = e.spot_setups.find((s) => s.tf === '1W') || {};
  const buyZ = [s1d, s1w].filter((s) => s.buy_lo != null).map((s) => ({ tf: s.tf, lo: s.buy_lo, hi: s.buy_hi }));
  const sellZ = [s1d, s1w].filter((s) => s.sell_lo != null).map((s) => ({ tf: s.tf, lo: s.sell_lo, hi: s.sell_hi }));
  const L10 = D.slice(-10), lo10 = Math.min(...L10.map((r) => r.l)), hi10 = Math.max(...L10.map((r) => r.h));
  const atBuy = buyZ.find((z) => lo10 <= z.hi * 1.01 && last.c >= z.lo);
  const atSell = sellZ.find((z) => hi10 >= z.lo * 0.99 && last.c <= z.hi);
  const nearZ = (z, px) => z.some((q) => px <= q.hi * 1.02 && px >= q.lo * 0.98);
  const rd = rsi7(D.map((r) => r.c)), rw = rsi7(Wc.map((r) => r.c));
  const rNow = rd[rd.length - 1], rPrev = rd[rd.length - 2], rWk = rw[rw.length - 1], r10 = rd.slice(-10);
  const reset = r10.some((v) => v != null && v <= 30) && rNow > 30 && rNow > rPrev;
  const hot = r10.some((v) => v != null && v >= 70) && rNow < 70 && rNow < rPrev;
  const read = J && J.read ? J.read.verdict : null;
  const fast = (w) => (w && w.fast && !w.fast.expired ? w.fast.signs.filter((s) => s.fired && s.id !== 'base').length : 0);
  const bFast = J ? fast(J.bottom_watch) : 0, tFast = J ? fast(J.top_watch) : 0;
  const zt = (z) => z ? `${z.tf} ${r2(z.lo)}–${r2(z.hi)}` : '';
  const buy = [
    { id: 'zone', label: 'At a buy zone (1D or 1W, 3+ methods)', ok: !!atBuy, note: atBuy ? `low of the last 10 days ${r2(lo10)} reached ${zt(atBuy)}, close ${r2(last.c)} still above its floor` : buyZ.length ? `nearest: ${buyZ.map(zt).join(' · ')} (low of the last 10 days ${r2(lo10)})` : 'no qualified support below price' },
    { id: 'mss', label: 'Daily bullish structure shift from it (required)', ok: !!(bull && nearZ(buyZ, bull.sweep)), note: bull ? `swept ${r2(bull.sweep)} on ${day(D[bull.sweep_i].t)}, closed above the lower high ${r2(bull.level)} on ${day(D[bull.break_i].t)}${nearZ(buyZ, bull.sweep) ? '' : ' — but the sweep was not at a buy zone'}; entry ${r2(bull.entry)}, stop ${r2(bull.stop)}, live ${MS.EXPIRY - bull.age} more days` : 'none live (last: ' + ((lastEv(1) || {}).day || '—') + ')' },
    { id: 'rsi', label: 'Daily RSI(7) reset: closed at/under 30 in the last 10 days, now back above and rising', ok: reset, note: `daily RSI(7) ${r2(rNow)} (lowest of the last 10 days ${r2(Math.min(...r10.filter((v) => v != null)))})` },
    { id: 'cycle', label: 'Weekly read is not Bear', ok: read != null && read !== 'Bear', note: `this week's read: ${read || '—'}` },
    { id: 'bottom', label: '2+ early bottom signs on the live 30-day low', ok: bFast >= 2, note: J && J.bottom_watch && J.bottom_watch.fast ? (J.bottom_watch.fast.expired ? 'no live 30-day low' : `${bFast} of ${J.bottom_watch.fast.signs.length} fired since the ${J.bottom_watch.fast.extreme.day} low (${J.bottom_watch.fast.extreme.v})`) : '—' },
  ];
  const sell = [
    { id: 'zone', label: 'At a sell zone (1D or 1W, 3+ methods)', ok: !!atSell, note: atSell ? `high of the last 10 days ${r2(hi10)} reached ${zt(atSell)}` : sellZ.length ? `nearest: ${sellZ.map(zt).join(' · ')}` : 'no qualified resistance above price' },
    { id: 'mss', label: 'Daily bearish structure shift from it', ok: !!(bear && nearZ(sellZ, bear.sweep)), note: bear ? `swept ${r2(bear.sweep)} on ${day(D[bear.sweep_i].t)}, closed below the higher low ${r2(bear.level)} on ${day(D[bear.break_i].t)}${nearZ(sellZ, bear.sweep) ? '' : ' — but not from a sell zone'}` : 'none live (last: ' + ((lastEv(-1) || {}).day || '—') + ')' },
    { id: 'rsi', label: 'Daily RSI(7) closed at/over 70 in the last 10 days, now rolling over', ok: hot, note: `daily RSI(7) ${r2(rNow)} (highest of the last 10 days ${r2(Math.max(...r10.filter((v) => v != null)))})` },
    { id: 'wrsi', label: 'Weekly RSI(7) at or over 70 (stretched)', ok: rWk != null && rWk >= 70, note: `weekly RSI(7) ${r2(rWk)}` },
    { id: 'top', label: '2+ early top signs on the live 30-day high', ok: tFast >= 2, note: J && J.top_watch && J.top_watch.fast ? (J.top_watch.fast.expired ? 'no live 30-day high' : `${tFast} of ${J.top_watch.fast.signs.length} fired since the ${J.top_watch.fast.extreme.day} high (${J.top_watch.fast.extreme.v})`) : '—' },
  ];
  const others = buy.filter((x) => x.id !== 'mss' && x.ok).length, mssOk = buy[1].ok, half = read === 'Bear' || read === 'Turning bear';
  const wUp = Wc.length && e.mtf.find((m) => m.tf === '1W').trend === 'Up';
  let verdict, vnote;
  if (!buyZ.length) { verdict = 'Wait'; vnote = 'No support zone below price: wait for a new base.'; }
  else if (!mssOk) { verdict = others >= 3 && wUp ? 'Small starter only' : 'Wait'; vnote = others >= 3 && wUp ? `${others}/4 other checks green and the weekly trend is up, but no daily structure shift yet: a small starter at most; add after a daily MSS.` : 'No daily structure shift from a buy zone yet. Wait for a sweep of a swing low inside the zone and a daily close above the last lower high.'; }
  else { const g = others + 1; verdict = g >= 5 ? 'Main buy' : g >= 3 ? 'Starter buy' : 'Wait'; vnote = g >= 3 ? `${g}/5 green: ${g >= 5 ? 'main buy' : 'starter'} at the MSS entry ${r2(bull.entry)}, stop ${r2(bull.stop)}.` : `Structure shift but only ${g}/5 green.`; }
  if (half && verdict !== 'Wait') vnote += ` Half size: weekly read is ${read}.`;
  const sg = sell.filter((x) => x.ok).length;
  const trim = sg >= 4 ? 'Take profit' : sg >= 2 ? 'Trim some' : 'Hold';
  return {
    asof: day(last.t), spot: r2(spot), engine: e, mss: { bull: mss(bull), bear: mss(bear), last_bull: lastEv(1), last_bear: lastEv(-1), expiry: MS.EXPIRY },
    rsi: { d: r2(rNow), w: r2(rWk) }, read, buy, sell, verdict, verdict_note: vnote, trim, trim_note: `${sg}/5 trim checks green.`,
  };
};
