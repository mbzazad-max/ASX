/* Stocks dashboard, Cycle tab: draws newlow.json (build/newlow.js) as a card right after the Bottom watch card.
   The cycle renderer redraws its cards (e.g. on resize), so the card is put back whenever it goes missing. Read-only. */
(function () {
  'use strict';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dd = (s) => { if (!s) return '—'; const d = new Date(s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const dw = (s) => { const d = new Date(s + 'T00:00:00Z'); return WD[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; };
  let U = '$'; const f = (v) => (v == null ? '—' : U + (+v).toFixed(2));
  const sp = (v) => `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${v > 0 ? '+' : ''}${(+v).toFixed(1)}%</span>`;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  function table(head, rows) {
    const t = el('table');
    t.append(el('thead', null, '<tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>'));
    const b = el('tbody'); rows.forEach((r) => b.append(el('tr', null, r.map((c) => `<td>${c}</td>`).join('')))); t.append(b);
    const w = el('div'); w.style.overflowX = 'auto'; w.append(t); return w;
  }

  function build(name, P) {
    const c = el('div', 'br-card'); c.id = 'nl-card';
    c.append(el('h2', null, `Bottom watch: what restarts it? <span style="font-weight:400;color:var(--muted);font-size:13px">(is a new bottom forming?)</span>`));
    const F = P.fast, S = P.swing, ex = F.extreme, last = P.last;
    c.append(el('p', 'note', `The Bottom watch stays on its old low until a close resets it. Last closed day ${dd(last.day)}, close <b>${f(last.close)}</b>. Recalculated on every build.`));

    // early warning
    c.append(el('p', null, `<b>⚡ Early warning</b> is on the ${dd(ex && ex.day)} low (${f(ex && ex.v)})${F.live ? ', still live' : ', <b>no longer live</b>'}. It restarts on a <b>new 30-day closing low</b>: a close at or below the lowest close of the previous 29 trading days.`));
    c.append(table(['Session', 'Close at or below', 'From now', 'Set by the close of'], F.sessions.map((s) => [dw(s.day) + (s.ex_div !== undefined ? ' <span class="rf-pill" title="ex-dividend">ex-div</span>' : ''), `<b>${f(s.level)}</b>`, sp(s.pct), dw(s.set_by)])));
    if (P.ex_low) c.append(el('p', 'note', `⚠️ That low came within 3 sessions of the ${dd(P.ex_low.ex)} ex-dividend date${P.ex_low.amt ? ` ($${P.ex_low.amt.toFixed(2)})` : ''}: part of the drop is the dividend coming off the price, not selling.`));
    if (P.earn_low) c.append(el('p', 'note', `⚠️ That low came within 3 sessions of the ${dd(P.earn_low.date)} earnings report (${P.earn_low.when === 'amc' ? 'after the close' : 'before the open'}; first trading reaction ${dd(P.earn_low.react)}): the move was a reaction to results, which can overshoot both ways.`));
    if (P.earnings_last && !P.earn_low) c.append(el('p', 'note', `Last earnings report ${dd(P.earnings_last.date)}${P.earnings_next ? `; next ${P.earnings_next}` : '; next about three months later (date not announced yet)'}. Results often move a US stock 5–15% in a day, which alone can set a new 30-day low or high.`));
    if (F.sessions.some((s) => s.ex_div !== undefined)) c.append(el('p', 'note', `An <b>ex-div</b> session is marked: on that day the price drops by about the dividend, which alone can set a new 30-day low.`));
    const hl = ex && F.sessions.length && F.sessions[0].level > ex.v;
    c.append(el('p', 'note', `The bar rises as older, lower closes drop out of the window. ${hl ? `A new 30-day low above ${f(ex.v)} would be a <b>higher low</b>, the usual start of a new bottom; the early signs (RSI divergence, key reversal, 10D, ★ swing break, 20D) then count from that day.` : ''} Each row assumes the sessions before it close above their own level (if one doesn't, the watch has already restarted there). Dates skip weekends and known ${P.market === 'US' ? 'US market' : 'ASX'} holidays.`));

    // swing confirmation
    const sw = S.extreme, turn = S.mode === 'since_turn' && S.since_turn;
    c.append(el('p', null, `<b>🧭 Swing confirmation</b> is on the ${dd(sw && sw.day)} low (${f(sw && sw.v)})${turn ? `, the lowest close since the ${dd(turn.day)} 90-day high (${f(turn.v)})` : ''}. It moves only if:`));
    c.append(table(['Next session close', 'Level', 'From now', 'What happens'], [
      ['At or below', `<b>${f(S.low90.level)}</b>`, sp(S.low90.pct), `New 90-day closing low (lowest close since ${dd(S.low90.set_by)}): the swing low moves to it`],
      ['At or above', `<b>${f(S.high90.level)}</b>`, sp(S.high90.pct), `New 90-day closing high (above the ${dd(S.high90.set_by)} close): a top; the watch then follows the lowest close after it`],
    ]));
    c.append(el('p', 'note', `Same rules as the cycle engine (30-day and 90-day closing extremes, closed ${P.market === 'US' ? 'US' : 'ASX'} trading days only). Past rules applied to prices, not a forecast; not financial advice.`));
    return c;
  }

  window.__newlow = function (rootId, name) {
    const R = document.getElementById(rootId); if (!R) return;
    fetch('newlow.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((P) => {
      if (!P) return; if (P.unit != null) U = P.unit;
      const place = () => {
        if (R.querySelector('#nl-card')) return;
        const bw = [...R.querySelectorAll('.br-card')].find((c) => { const h = c.querySelector('h2'); return h && /^Bottom watch/.test(h.textContent); });
        if (!bw) return;
        bw.after(build(name, P));
      };
      new MutationObserver(place).observe(R, { childList: true });
      place();
    }).catch(() => {});
  };
})();
