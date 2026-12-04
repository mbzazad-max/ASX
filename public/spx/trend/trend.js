/* Stocks dashboard: "D Trend Line" tab. Draws trend.json (build/trendlines.js): the live 3-touch trend lines on the daily
   and weekly charts, buy / sell zones from them, bull and bear flags, and the backtest record of each line event against
   chance. Read-only; recalculated on every build. */
(function () {
  'use strict';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = (s) => { if (!s) return '—'; const d = new Date(s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  let U = '$';
  const f = (v) => (v == null ? '—' : U + (+v).toFixed(2));
  // axis and tag text (as the BTC & ETH page): thousands without decimals, cents above $1; SPX (U = '') in points
  const num = (v) => { const a = Math.abs(v); return a >= 1000 ? Math.round(v).toLocaleString('en-US') : a >= 1 ? v.toFixed(2) : (+v.toPrecision(4)).toString(); };
  const ax = (v) => U + num(v);
  const sp = (v) => (v == null ? '—' : `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${v > 0 ? '+' : ''}${(+v).toFixed(1)}%</span>`);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const card = (title) => { const c = el('div', 'br-card'); c.append(el('h2', null, title)); return c; };
  function table(head, rows) {
    const t = el('table'); t.append(el('thead', null, '<tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>'));
    const b = el('tbody'); rows.forEach((r) => b.append(el('tr', null, r.map((c) => `<td>${c}</td>`).join('')))); t.append(b);
    const w = el('div'); w.style.overflowX = 'auto'; w.append(t); return w;
  }

  // verdict on one record: better / about / worse than chance, both halves must agree for "better"/"worse"
  function verdict(R) {
    const a = R.all; if (!a || a.n < 20) return { k: 'few', txt: 'Too few cases' };
    const same = (x) => R.early.n >= 8 && R.late.n >= 8 && Math.sign(R.early.edge) === Math.sign(R.late.edge);
    const robust = (sg) => !R.signs || R.signs.every((x) => x === sg);   // keeps its direction with other settings
    if (a.edge >= 5 && same()) return robust(1) ? { k: 'good', txt: 'Better than chance' } : { k: 'flat', txt: 'About chance (not robust)' };
    if (a.edge <= -5 && same()) return robust(-1) ? { k: 'bad', txt: 'Worse than chance' } : { k: 'flat', txt: 'About chance (not robust)' };
    return { k: 'flat', txt: 'About chance' };
  }
  const EV = [
    ['support_hold', 'Price touches a support line', 'it bounced {d}% (daily) / {w}% (weekly) before closing below the line', { good: 'A real buy zone.', flat: 'No better than any day: not a buy signal on its own.', bad: 'Bounces were rarer than on an ordinary day: do not buy just because it touches.', few: '' }],
    ['resistance_hold', 'Price touches a resistance line', 'it fell {d}% / {w}% before closing above the line', { good: 'A real sell / trim zone.', flat: 'About chance: a soft sell zone at best.', bad: 'Not a sell zone.', few: '' }],
    ['support_break', 'Close below a support line', 'it fell another {d}% / {w}% before closing back above', { good: 'A real warning: a broken support line tends to keep falling.', flat: 'About chance.', bad: 'Breaks below support often reversed.', few: '' }],
    ['resistance_break', 'Close above a resistance line', 'it rose another {d}% / {w}% before closing back below', { good: 'Breakouts followed through: worth acting on.', flat: 'About chance.', bad: 'Breakouts mostly failed: do not chase them.', few: '' }],
    ['bull_flag', 'Bull flag breakout', 'it reached the flag target (pole height) before the flag low', { good: 'Worth acting on.', flat: 'About chance.', bad: 'Failed more than chance.', few: 'Too rare to judge on this stock.' }],
    ['bear_flag', 'Bear flag breakdown', 'it reached the flag target before the flag high', { good: 'Worth acting on.', flat: 'About chance.', bad: 'Failed more than chance.', few: 'Too rare to judge on this stock.' }],
  ];
  const col = (k) => (k === 'good' ? 'var(--up)' : k === 'bad' ? 'var(--down,#c0392b)' : 'var(--muted)');

  function recordCard(name, T) {
    const c = card(`D Trend Line <span style="font-weight:400;color:var(--muted);font-size:13px">(what has worked on ${name})</span>`);
    c.append(el('p', 'note', `Every trend line here is drawn by fixed rules at the time (no hindsight) and every event is compared with <b>chance</b>: how often an ordinary day with the same target and stop would have worked. Data from ${dd(T.first)} to ${dd(T.last_day)}; the two halves (split ${dd(T.half)}) are checked separately.`));
    const rows = [];
    for (const [key, label, what, use] of EV) {
      const cell = (tf) => { const R = T[tf].record[key], v = verdict(R), a = R.all;
        return `${a.n ? `${a.rate}% <span class="note">vs ${a.base}%</span>` : '—'}<br><span style="color:${col(v.k)};font-weight:500">${v.txt}</span><br><span class="note">${a.n} cases · halves ${R.early.edge != null ? (R.early.edge > 0 ? '+' : '') + R.early.edge : '—'}/${R.late.edge != null ? (R.late.edge > 0 ? '+' : '') + R.late.edge : '—'}</span>`; };
      const ks = ['daily', 'weekly'].map((tf) => verdict(T[tf].record[key]).k);
      const k = ks.includes('good') ? 'good' : ks.every((x) => x === 'few') ? 'few' : ks.includes('bad') && !ks.includes('flat') ? 'bad' : ks.includes('bad') ? 'bad' : 'flat';
      rows.push([`<b>${label}</b><br><span class="note">worked = ${what.replace('{d}', +(T.daily.params.move * 100).toFixed(1)).replace('{w}', +(T.weekly.params.move * 100).toFixed(1))}</span>`, cell('daily'), cell('weekly'), use[k] || '']);
    }
    c.append(table(['Event', 'Daily: worked vs chance', 'Weekly', 'Use it as'], rows));
    const sum = summary(name, T);
    if (sum) c.append(el('p', null, sum));
    return c;
  }
  function summary(name, T) {
    const V = (k) => [verdict(T.daily.record[k]).k, verdict(T.weekly.record[k]).k];
    const out = [];
    const sb = V('support_break'), rb = V('resistance_break'), sh = V('support_hold'), rh = V('resistance_hold');
    if (sb.includes('good')) out.push(`<b>Most useful:</b> a close below a support line was a real warning on ${name}.`);
    if (rb.includes('bad')) out.push(`Breakouts above resistance lines mostly failed: don't chase them.`);
    if (!sh.includes('good')) out.push(`Support lines alone were <b>not</b> a reliable buy zone: buy on the Investor entry signals (Cycle tab), and use a support line as the place to look, not the reason to buy.`);
    if (rh.includes('good')) out.push(`Resistance lines held better than chance: a fair place to trim.`);
    return out.join(' ');
  }

  function chart(name, A) {
    // same chart as the BTC & ETH dashboard's D Trend Line (BTC-ETH-Dashboard public/trend.js, ported 4 Dec 2026): value tags, real width.
    // drawn at the screen's real width (1 unit = 1 px), so text stays 11px on any screen (owner, 3 Dec 2026: font was too big on desktop)
    const cw = (document.getElementById('tl-root') || {}).clientWidth || 800;
    const W = Math.max(320, cw - 34), H = Math.round(Math.max(240, Math.min(400, W * 0.32))), L = 8, R = 82, Tp = 10, B = 22;
    const C = A.chart, n = C.length + A.ext;
    let lo = Math.min(...C.map((r) => r[3])), hi = Math.max(...C.map((r) => r[2]));
    for (const ln of A.live) for (const p of ln.pts) { lo = Math.min(lo, Math.max(p[1], lo * 0.85)); hi = Math.max(hi, Math.min(p[1], hi * 1.15)); }
    const pad = (hi - lo) * 0.04; lo = Math.max(0, lo - pad); hi += pad;   // prices never below 0 (MSTR weekly showed $-7.9)
    const x = (i) => L + (i / (n - 1)) * (W - L - R), y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - B);
    const id = 'clip' + Math.random().toString(36).slice(2, 7);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${name} ${A.tf} closes with live trend lines" style="display:block;font:12px var(--mono,monospace)"><defs><clipPath id="${id}"><rect x="${L}" y="${Tp}" width="${W - L - R}" height="${H - Tp - B}"/></clipPath></defs>`;
    // value tags (owner, 3 Dec 2026): the current close next to the dot, and each line's value where the line ends (right edge)
    const lc0 = C[C.length - 1], tags = [{ v: lc0[1], y: y(lc0[1]), c: 'var(--ink,#111)', fg: 'var(--bg,#fff)', main: true }];
    for (const ln of A.live) { const q = ln.pts[1]; if (q[1] >= lo && q[1] <= hi) tags.push({ v: ln.now, y: y(q[1]), c: ln.kind === 'support' ? 'var(--up,#1a7f37)' : 'var(--down,#c0392b)', fg: '#fff' }); }
    tags.sort((a, b) => a.y - b.y);
    for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 14) tags[i].y = tags[i - 1].y + 14;   // keep them apart
    const maxY = H - 9; if (tags.length && tags[tags.length - 1].y > maxY) { tags[tags.length - 1].y = maxY; for (let i = tags.length - 2; i >= 0; i--) tags[i].y = Math.min(tags[i].y, tags[i + 1].y - 14); }
    const minY = 9; if (tags.length && tags[0].y < minY) { tags[0].y = minY; for (let i = 1; i < tags.length; i++) tags[i].y = Math.max(tags[i].y, tags[i - 1].y + 14); }
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, gy = y(v), near = tags.some((t) => Math.abs(t.y - gy) < 13);
      s += `<line x1="${L}" x2="${W - R}" y1="${gy}" y2="${gy}" stroke="currentColor" stroke-opacity=".08"/>` + (near ? '' : `<text x="${W - R + 6}" y="${gy + 4}" fill="currentColor" fill-opacity=".45">${ax(v)}</text>`); }
    const marks = []; let lastM = '';
    C.forEach((r, i) => {
      const m = r[0].slice(0, A.tf === 'daily' ? 7 : 4); if (m !== lastM && i > 0 && (A.tf === 'daily' ? +r[0].slice(5, 7) % 3 === 1 : true)) marks.push([i, A.tf === 'daily' ? MON[+r[0].slice(5, 7) - 1] + ' ' + r[0].slice(2, 4) : r[0].slice(0, 4)]); lastM = m; });
    marks.filter(([i]) => x(i) > 18).forEach(([i, t]) => { s += `<text x="${x(i)}" y="${H - 6}" fill="currentColor" fill-opacity=".55" text-anchor="middle">${t}</text>`; });
    s += `<g clip-path="url(#${id})">`;
    for (const ln of A.live) {
      const c = ln.kind === 'support' ? 'var(--up,#1a7f37)' : 'var(--down,#c0392b)';
      const [p, q] = ln.pts, tol = A.params.tol;
      s += `<polygon points="${x(p[0])},${y(p[1] * (1 + tol))} ${x(q[0])},${y(q[1] * (1 + tol))} ${x(q[0])},${y(q[1] * (1 - tol))} ${x(p[0])},${y(p[1] * (1 - tol))}" fill="${c}" fill-opacity=".10"/>`;
      s += `<line x1="${x(p[0])}" y1="${y(p[1])}" x2="${x(q[0])}" y2="${y(q[1])}" stroke="${c}" stroke-width="1.6"/>`;
    }
    s += `<polyline fill="none" stroke="currentColor" stroke-width="1.3" points="${C.map((r, i) => `${x(i).toFixed(1)},${y(r[1]).toFixed(1)}`).join(' ')}"/>`;
    const lc = C[C.length - 1]; s += `<circle cx="${x(C.length - 1)}" cy="${y(lc[1])}" r="3" fill="currentColor"/>`;
    s += '</g>';
    // a dotted lead from the dot to its tag, then the tags in the gutter
    s += `<line x1="${x(C.length - 1) + 4}" x2="${W - R + 2}" y1="${y(lc[1])}" y2="${tags.find((t) => t.main).y}" stroke="currentColor" stroke-opacity=".45" stroke-dasharray="2 3"/>`;
    for (const t of tags) s += `<rect x="${W - R + 2}" y="${t.y - 7.5}" width="${R - 4}" height="15" rx="3" fill="${t.c}"/><text x="${W - R + 5}" y="${t.y + 4}" fill="${t.fg}" style="font-size:11px;font-weight:${t.main ? 700 : 500}">${ax(t.v)}</text>`;
    s += '</svg>';
    return s;
  }

  function tfCard(name, T, tf) {
    const A = T[tf], title = tf === 'daily' ? 'Daily trend lines' : 'Weekly trend lines';
    const c = card(`${title} <span style="font-weight:400;color:var(--muted);font-size:13px">(last ${tf === 'daily' ? 'year' : 'five years'})</span>`);
    const last = A.chart[A.chart.length - 1];
    c.append(el('p', 'note', `Close ${f(last[1])} on ${dd(last[0])} (last closed ${tf === 'daily' ? 'day' : 'week'}). Green = support line, red = resistance line, each with its ±${+(A.params.tol * 100).toFixed(1)}% zone; only unbroken lines with 3+ touches within ${Math.round(A.params.near)}% of the price are drawn.`));
    const box = el('div'); box.style.color = 'var(--ink)'; box.innerHTML = chart(name, A); c.append(box);
    if (!A.live.length) {
      const N = A.none || {}, far = (N.far || []).map((x) => `a ${x.kind} line ${sp(x.pct)} away`).join(' and ');
      c.append(el('p', null, `<b>No trend line near the price right now</b> (within ${Math.round(N.near || 0)}%).` +
        (N.recent_breaks ? ` ${N.recent_breaks} line${N.recent_breaks > 1 ? 's' : ''} broke in the last ${N.recent_window}: the recent move went straight through the old structure.` : '') +
        ` A new line needs three touches, so it takes a few months of sideways or trending price to form.` + (far ? ` The nearest unbroken lines are far away (${far}), too far to act on.` : '') +
        ` Until one forms, use the horizontal levels in the Cycle tab's trade plan and the weekly buy zones.`));
      return c;
    }
    const V = (k) => verdict(A.record[k]);
    const sup = A.live.filter((l) => l.kind === 'support')[0], res = A.live.filter((l) => l.kind === 'resistance')[0];
    const z = [];
    if (sup) z.push(['<b>Buy zone</b> (nearest support)', `<b>${f(sup.zone[0])} – ${f(sup.zone[1])}</b>`, sp(sup.pct), `Touches held ${A.record.support_hold.all.rate}% vs ${A.record.support_hold.all.base}% chance: ${V('support_hold').txt.toLowerCase()}. A <b>close below ${f(sup.zone[0])}</b> breaks it: ${V('support_break').k === 'good' ? 'historically a real warning' : V('support_break').txt.toLowerCase()}.`]);
    if (res) z.push(['<b>Sell / trim zone</b> (nearest resistance)', `<b>${f(res.zone[0])} – ${f(res.zone[1])}</b>`, sp(res.pct), `Touches turned price down ${A.record.resistance_hold.all.rate}% vs ${A.record.resistance_hold.all.base}% chance: ${V('resistance_hold').txt.toLowerCase()}. A <b>close above ${f(res.zone[1])}</b> breaks it: ${V('resistance_break').k === 'bad' ? 'historically these breakouts mostly failed' : V('resistance_break').txt.toLowerCase()}.`]);
    if (!sup) z.push(['<b>Buy zone</b>', '—', '—', `No live support line within ${Math.round(A.params.near)}% below the price right now.`]);
    if (!res) z.push(['<b>Sell / trim zone</b>', '—', '—', `No live resistance line within ${Math.round(A.params.near)}% above the price right now.`]);
    c.append(table(['Zone', 'Price', 'From now', 'What the record says'], z));
    c.append(el('p', null, '<b>All live lines</b> (nearest first)'));
    c.append(table(['Line', 'Now', 'From now', 'Touches', 'Slope / month', 'Drawn from'], A.live.map((l) => [l.kind === 'support' ? '<span style="color:var(--up)">Support</span>' : '<span style="color:var(--down,#c0392b)">Resistance</span>', f(l.now), sp(l.pct), l.touches, sp(l.slope_month), `${dd(l.from)} · ${dd(l.p2)} · ${dd(l.p3)}`])));
    return c;
  }

  function flagCard(name, T) {
    const c = card('Bull and bear flags');
    const rows = [];
    for (const tf of ['daily', 'weekly']) for (const fl of T[tf].forming) rows.push([`${fl.side === 'bull' ? 'Bull' : 'Bear'} flag forming · ${tf}`, `Pole ${sp(fl.side === 'bull' ? fl.pole_pct : -fl.pole_pct)} to ${f(fl.pole_top)}; flag since ${dd(fl.flag_from)} (${fl.bars} bars)`, `${fl.side === 'bull' ? 'Close above' : 'Close below'} <b>${f(fl.trigger)}</b> → target ${f(fl.target)}, stop ${f(fl.stop)}`]);
    c.append(el('p', null, rows.length ? '<b>Forming now</b>' : `<b>No flag forming</b> on ${name}'s daily or weekly chart right now.`));
    if (rows.length) c.append(table(['Pattern', 'Shape', 'Trigger'], rows));
    const rec = [];
    for (const tf of ['daily', 'weekly']) for (const fl of T[tf].recent_flags.slice(0, 3)) rec.push([`${fl.side === 'bull' ? 'Bull' : 'Bear'} · ${tf}`, dd(fl.day), f(fl.close), `${f(fl.target)} / ${f(fl.stop)}`, fl.result]);
    if (rec.length) { const d = el('details'); d.append(el('summary', 'note', 'Recent flags and how they ended')); d.append(table(['Flag', 'Breakout', 'Close', 'Target / stop', 'Result'], rec)); c.append(d); }
    c.append(el('p', 'note', `Flag rules: a pole of ${+(T.daily.params.pole * 100).toFixed(1)}%+ in up to 10 days (weekly: ${+(T.weekly.params.pole * 100).toFixed(1)}%+ in up to 8 weeks), then 4–15 days (3–10 weeks) drifting sideways or against the pole, retracing at most half of it; breakout = first close beyond the flag. Target = pole height from the breakout; stop = the far side of the flag. Where flags are rare, their record is thin and the tab says so.`));
    return c;
  }

  function methodCard(T) {
    const c = card('How the lines are drawn');
    const p = T.daily.params, w = T.weekly.params;
    c.append(el('p', 'note', `Pivot lows / highs = the lowest low / highest high of ${p.k} days (${w.k} weeks) on each side, known only that many bars later. A line joins two pivots and counts once a <b>third pivot</b> lands on it (within ${+(p.tol * 100).toFixed(1)}% daily, ${+(w.tol * 100).toFixed(1)}% weekly) with no close through it in between. It stays live until a close beyond it by more than that margin, or it is ${p.live} days (${w.live} weeks) old. <b>Touch</b> = the low (high) comes within the margin and the close stays on its side; it <b>worked</b> if price then moved ${+(p.move * 100).toFixed(1)}% (${+(w.move * 100).toFixed(1)}%) away before closing through the line, within ${p.horizon} days (${w.horizon} weeks). <b>Break</b> worked if price moved another ${+(p.move * 100).toFixed(1)}% (${+(w.move * 100).toFixed(1)}%) within ${p.follow} days (${w.follow} weeks) before closing back across. <b>Chance</b> = the same target and stop from every bar of the history. A verdict only stands if it keeps its direction when the record is re-run with other settings (${T.robust || 'pivots 3/8 days, margins x0.5 / x2, targets x0.6 / x1.6'}); otherwise it shows as “about chance (not robust)”.${T.scale && T.scale !== 1 ? ` Sizes here are ${T.scale}× CBA's (this stock's volatility), so the margins are ${(p.tol * 100).toFixed(1)}% daily / ${(w.tol * 100).toFixed(1)}% weekly and the targets ${(p.move * 100).toFixed(1)}% / ${(w.move * 100).toFixed(1)}%.` : ''} Closed bars only; past record, not a forecast; not financial advice.`));
    return c;
  }

  window.__trend = function (rootId, name) {
    const R = document.getElementById(rootId); if (!R) return;
    fetch('trend.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((T) => {
      if (!T) { R.append(el('p', 'note', 'Trend data not available.')); return; }
      if (T.unit != null) U = T.unit;
      R.replaceChildren(recordCard(name, T), tfCard(name, T, 'daily'), tfCard(name, T, 'weekly'), flagCard(name, T), methodCard(T));
    }).catch((e) => R.append(el('p', 'note', 'Could not load trend data: ' + e.message)));
  };
})();
