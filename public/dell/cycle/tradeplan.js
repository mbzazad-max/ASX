/* Stocks dashboard, Cycle tab: draws tradeplan.json (build/tradeplan.js) in the BTC & ETH page's card style.
   Daily and weekly levels only; spot, long swings. Read-only. */
(function () {
  'use strict';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const f = (v) => (v == null || !isFinite(v) ? '—' : '$' + (+v).toFixed(2));
  const pc = (a, b) => (a == null || b == null ? '—' : ((a / b - 1) * 100 >= 0 ? '+' : '') + ((a / b - 1) * 100).toFixed(1) + '%');
  const rng = (lo, hi) => (lo == null ? '—' : `${f(lo)} – ${f(hi)}`);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = (s) => { if (!s) return '—'; const d = new Date(s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const NAMES = { SWING: 'Swing / equal highs-lows', SHELF: 'Breakout-retest shelf', EMA: 'EMA', FIB: 'Fib retracement', FVG: 'Fair value gap', OB: 'Order block', HVN: 'High-volume node' };
  function table(head, rows) {
    const t = el('table', 'tp-t');
    t.append(el('thead', null, '<tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>'));
    const b = el('tbody'); rows.forEach((r) => b.append(el('tr', null, r.map((c) => `<td>${c}</td>`).join('')))); t.append(b);
    const w = el('div', 'br-scroll'); w.style.overflowX = 'auto'; w.append(t); return w;
  }
  function card(title, note) { const c = el('div', 'br-card'); c.append(el('h2', null, title)); if (note) c.append(el('p', 'note', note)); return c; }
  const pill = (txt, kind) => `<span class="rf-pill" style="${kind === 'ok' ? 'background:var(--up-bg);color:var(--up)' : kind === 'bad' ? 'background:var(--dn-bg);color:var(--dn)' : kind === 'warn' ? 'background:var(--warn-bg);color:var(--warn)' : ''}">${txt}</span>`;
  const tick = (ok) => (ok ? '<b style="color:var(--up)">✓</b>' : '<b style="color:var(--muted)">✗</b>');

  function draw(R, P) {
    const e = P.engine, spot = P.spot, out = [];
    // 1. headline + verdicts
    const head = card('Trade plan · daily and weekly levels', `Spot, long swings. Last daily close <b>${f(spot)}</b> (${dd(P.asof)}). Levels from the BTC &amp; ETH dashboard's own level engine (3+ methods agree) on ${'1D and 1W'} only; structure shifts on daily candles; checks from this stock's RSI(7) and cycle read. Rules of thumb, not financial advice.`);
    const vk = /Main|Starter/.test(P.verdict) ? 'ok' : /Small/.test(P.verdict) ? 'warn' : '';
    head.append(el('p', null, `${pill('Buy: ' + P.verdict, vk)} ${pill('Trim: ' + P.trim, P.trim === 'Hold' ? '' : P.trim === 'Take profit' ? 'bad' : 'warn')} ${pill('Bias: ' + e.bias)} ${pill(e.status)} ${pill(e.trend_state)} ${pill(e.vol_state)} ${P.read ? pill('Weekly read: ' + P.read) : ''}`));
    head.append(el('p', 'note', `<b>Buy:</b> ${P.verdict_note} <b>Trim:</b> ${P.trim_note}`));
    head.append(el('p', null, `<b style="color:var(--up)">Bull case:</b> ${e.bull}`));
    head.append(el('p', null, `<b style="color:var(--dn)">Bear case:</b> ${e.bear}`));
    head.append(el('p', 'note', `52-week range ${f(e.lo365)} – ${f(e.hi365)} (now ${pc(spot, e.hi365)} from the high, ${pc(spot, e.lo365)} from the low) · daily ATR ${f(e.ad)} (${(e.ad_pct * 100).toFixed(1)}%) · RSI(7) daily ${P.rsi.d}, weekly ${P.rsi.w}`));
    out.push(head);

    // 2. checklists
    const ck = card('Spot buy checklist', 'Same shape as the BTC Trade plan list: the daily structure shift is required; with it, 3–4 green = starter at the MSS entry, 5/5 = main buy (half size while the weekly read is Bear or Turning bear). The futures checks (liquidations, open interest, funding) do not exist for a stock, so the stock\'s own RSI(7) swing and cycle read take their place.');
    ck.append(table(['', 'Check', 'Now'], P.buy.map((x) => [tick(x.ok), x.label, x.note])));
    out.push(ck);
    const sk = card('Spot trim checklist', 'Take some profit, never short: 2–3 green = trim some, 4–5 = take profit.');
    sk.append(table(['', 'Check', 'Now'], P.sell.map((x) => [tick(x.ok), x.label, x.note])));
    out.push(sk);

    // 3. spot setups
    const ss = card('Spot setups (1D and 1W)', 'Per timeframe: buy at the middle of the highest support zone below price, stop = zone floor − ATR × multiple (1D ×1.0, 1W ×0.5), targets = the first zones at 2R or more (3+ methods; a 2-method level as a fallback).');
    ss.append(table(['TF', 'Buy zone', 'Entry', 'Stop', 'Target 1', 'Target 2', 'Sell zone', 'Trigger', 'Invalidation'], e.spot_setups.filter((s) => s.buy_lo != null).map((s) => [
      `<b>${s.tf}</b>`, `${rng(s.buy_lo, s.buy_hi)}<br><span class="note">${s.buy_count} methods${s.weak ? ', weak' : ''}${s.buy_src === 'merged' ? ', merged zones' : ''}</span>`, f(s.entry),
      `${f(s.stop)}<br><span class="note">${pc(s.stop, s.entry)}</span>`, s.t1 == null ? 'No 2R target in range' : `${f(s.t1)}<br><span class="note">${s.rr1.toFixed(1)}R</span>`,
      s.t2 == null ? '—' : `${f(s.t2)}<br><span class="note">${s.rr2.toFixed(1)}R</span>`, rng(s.sell_lo, s.sell_hi), s.trigger, s.invalidation])));
    const L = e.long;
    if (L) ss.append(el('p', 'note', `<b>Staged buy (40/60):</b> 40% at ${f(L.e1)} (${L.z1 ? 'nearest support ' + rng(L.z1.lo, L.z1.hi) + ', ' + L.z1.count + ' methods' : ''}), 60% at ${f(L.e2)} (${L.span_note}); average ${f(L.avg)}, stop ${f(L.sl)} (${pc(L.sl, L.avg)}); targets ${f(L.t1)}${L.rr1 != null ? ' (' + L.rr1.toFixed(1) + 'R)' : ''}${L.t2 != null ? ', ' + f(L.t2) + ' (' + L.rr2.toFixed(1) + 'R)' : ''}. ${L.valid ? '' : 'Target 1 is under 2R: the setup is not valid yet.'}`));
    out.push(ss);

    // 4. structure
    const ms = P.mss, m = card('Daily market structure shift', `Sweep of a swing low → a daily close above the last lower high with displacement (FVG or a 1.2× ATR body); live for ${ms.expiry} trading days or until a close below the sweep low. The bearish mirror is used for trims only.`);
    const row = (x, lab) => x ? [lab, `swept ${f(x.sweep)} (${dd(x.sweep_day)}), broke ${f(x.level)} (${dd(x.break_day)})`, f(x.entry) + (x.fvg ? `<br><span class="note">FVG ${rng(x.fvg.lo, x.fvg.hi)}</span>` : '<br><span class="note">retest of the broken level</span>'), f(x.stop), `${x.left} days`] : [lab, 'None live', '—', '—', '—'];
    m.append(table(['Side', 'Shift', 'Entry', 'Stop', 'Live for'], [row(ms.bull, 'Bullish'), row(ms.bear, 'Bearish')]));
    m.append(el('p', 'note', `Last bullish shift ${ms.last_bull ? dd(ms.last_bull.day) + ' (above ' + f(ms.last_bull.level) + ')' : '—'} · last bearish ${ms.last_bear ? dd(ms.last_bear.day) + ' (below ' + f(ms.last_bear.level) + ')' : '—'}.`));
    out.push(m);

    // 5. key levels
    const kl = card('Key levels (3+ methods, 1D and 1W)', 'Up to 3 resistance and 3 support zones where 3 or more methods agree; ★ = strongest cluster.');
    const zs = e.zones.slice().sort((a, b) => b.lo - a.lo);
    kl.append(table(['Role', 'Zone', 'From price', 'Methods', 'TFs', 'What'], zs.map((z) => [
      z.role === 'R' ? '<b style="color:var(--dn)">Resistance</b>' : '<b style="color:var(--up)">Support</b>', rng(z.lo, z.hi) + (z.strongest ? ' ★' : '') + (z.inside ? ' <span class="note">(price inside)</span>' : ''),
      pc((z.lo + z.hi) / 2, spot), z.count, z.tfs.join(' / '), z.detail.map((d) => `${NAMES[d.m] || d.m} ${d.tf}: ${d.lab}`).slice(0, 4).join('<br>')])));
    out.push(kl);

    // 6. timeframes
    const tf = card('Daily and weekly at a glance', null);
    tf.append(table(['TF', 'Close', 'Trend (vs EMA 20/50/200)', 'RSI(14)', 'MACD', 'EMA 20', 'EMA 50', 'EMA 200', 'ATR'], e.mtf.map((x) => [
      `<b>${x.tf}</b>`, f(x.close), x.trend, x.rsi == null ? '—' : x.rsi.toFixed(0), x.macd_state, f(x.ema20), f(x.ema50), f(x.ema200), x.atr == null ? '—' : f(x.atr) + ` (${(x.atr_pct * 100).toFixed(1)}%)`])));
    out.push(tf);
    R.replaceChildren(...out);
  }
  window.__tradeplan = function (rootId) {
    const R = document.getElementById(rootId); if (!R) return;
    R.replaceChildren(el('div', 'br-card', '<p class="note">Loading the trade plan…</p>'));
    fetch('tradeplan.json', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((P) => draw(R, P)).catch((er) => R.replaceChildren(el('div', 'br-card', '<p class="note">Could not load the trade plan (' + er.message + ').</p>')));
  };
})();
