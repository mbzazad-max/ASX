/* Stocks dashboard, Cycle tab: draws investor.json (build/investor.js): Investor entry, weekly buy zones, dividends.
   Also folds the daily "Early warning" tables of the cycle renderer into a "Show" box (owner: investor, 1-3 entries a
   year; the daily layer stays available for timing). Read-only. */
(function () {
  'use strict';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = (s) => { if (!s) return '—'; const d = new Date(s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  let U = '$'; const f = (v) => (v == null ? '—' : U + (+v).toFixed(2));
  const sp = (v) => (v == null ? '—' : `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${v > 0 ? '+' : ''}${(+v).toFixed(1)}%</span>`);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const pill = (txt, kind) => `<span class="rf-pill" style="white-space:normal;max-width:100%;${kind === 'ok' ? 'background:var(--up-bg);color:var(--up)' : kind === 'warn' ? 'background:var(--warn-bg);color:var(--warn)' : ''}">${txt}</span>`;
  function table(head, rows) {
    const t = el('table');
    t.append(el('thead', null, '<tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>'));
    const b = el('tbody'); rows.forEach((r) => b.append(el('tr', null, r.map((c) => `<td>${c}</td>`).join('')))); t.append(b);
    const w = el('div'); w.style.overflowX = 'auto'; w.append(t); return w;
  }
  const card = (title) => { const c = el('div', 'br-card'); c.append(el('h2', null, title)); return c; };

  function investorCard(name, P) {
    const N = P.now, D = P.signals.dip, B = P.signals.pull, px = P.price;
    const c = card(`Investor entry <span style="font-weight:400;color:var(--muted);font-size:13px">(weekly signals, about 1–1.5 a year)</span>`);
    const evs = [...D.events.map((e) => ({ ...e, s: D.name })), ...B.events.map((e) => ({ ...e, s: B.name }))].sort((a, b) => (a.week < b.week ? 1 : -1));
    const last = evs[0];
    const live = D.fired_last_week || B.fired_last_week;
    c.append(el('p', null, (live ? pill(`BUY ZONE: ${D.fired_last_week ? D.name : B.name} fired on the week of ${dd(N.week)}`, 'ok') : pill('No entry signal this week')) + ' ' + pill('Weekly read: ' + (N.read || '—'), N.read === 'Bear' ? 'warn' : '')));
    if (last) c.append(el('p', 'note', `Last signal: <b>${last.s}</b>, week of ${dd(last.week)} at ${f(last.close)}; ${name} is ${sp((px / last.close - 1) * 100)} since (${f(px)}).`));
    c.append(el('p', 'note', `Last closed week ${dd(N.week)}: close ${f(N.close)}, weekly RSI(7) ${N.rsi7}, ${sp(N.from_high)} from the 52-week closing high (${f(N.hi52)}).`));

    c.append(el('p', null, '<b>What would fire it this week</b> (the Friday close; levels move each week)'));
    c.append(table(['Signal', 'Weekly close needed', 'From now'], [
      [`<b>${D.name}</b><br><span class="note">RSI(7) ≤ 30 needs ${f(N.dip_rsi_level)}; 10% under the high needs ${f(N.dip_high_level)}</span>`, `at or below <b>${f(N.dip_trigger)}</b>`, sp((N.dip_trigger / px - 1) * 100)],
      [`<b>${B.name}</b>`, N.pull_band ? `<b>${f(N.pull_band[0])} – ${f(N.pull_band[1])}</b> after dipping to within 1% of the 50W` : `not possible now: the 50W (${f(N.s50)}) is ${N.bull_setup ? 'too far below' : 'under the 100W (' + f(N.s100) + ')'}`, N.pull_band ? sp((N.pull_band[1] / px - 1) * 100) : '—'],
    ]));

    c.append(el('p', null, `<b>Record since ${dd(P.since)}</b> (every case; each signal counts once per 13 weeks)`));
    const row = (nm, r, base) => [`${nm}<br><span class="note">${base ? 'any week' : `${r.per_year}/yr · ${r.n} cases`}</span>`, r.edge_med != null ? `${sp(r.edge_med)}<br><span class="note">${r.edge_pos}% of times</span>` : '—', `${sp(r.r52_med)}<br><span class="note">up ${r.r52_up}%</span>`, `${sp(r.drop_med)}<br><span class="note">worst ${sp(r.drop_worst)}</span>`];
    c.append(table(['Signal', 'Cheaper than weekly buying', '52 wks later', 'Lowest in a year'],
      [row(`<b>${D.name}</b>`, D.record), row(`<b>${B.name}</b>`, B.record), row('Buy every week', P.baseline, true)]));
    c.append(el('p', 'note', `<b>Cheaper than weekly buying</b> = how far the entry was below ${name}'s average weekly close over the year around it (26 weeks before to 26 after): the gain from waiting for the signal instead of buying the same amount each week. <b>Lowest in a year</b> = median (and worst) fall to the lowest close within 52 weeks of the signal. Bull pullback has few cases (under 20). Price only: dividends are not included.`));
    c.append(el('p', 'note', `⚠️ ${D.record.bear_n} of the ${D.record.n} deep dips came while ${name} was under its 100W (Bear read). The first one in a new bear can be early: January 2008 fell another 49% before the GFC low. Buying in parts (for example a third at the signal and the rest over the following months) is the usual way to handle that; that split is a rule of thumb, not backtested here.`));

    const d = el('details'); d.append(el('summary', 'note', `Every signal since ${dd(P.since)} (${evs.length})`));
    d.append(table(['Week', 'Signal', 'Close', '52 weeks later', 'Lowest within a year', 'Cheaper by'], evs.map((e) => [dd(e.week) + (e.ex_div ? ' <span class="rf-pill">ex-div week</span>' : ''), e.s + (e.bear ? ' <span class="note">(Bear)</span>' : ''), f(e.close), e.r52 != null ? sp(e.r52) : '<span class="note">open</span>', e.max_drop != null ? sp(e.max_drop) : `${sp(e.drop_so_far)} <span class="note">so far</span>`, e.edge != null ? sp(e.edge) : '<span class="note">open</span>'])));
    c.append(d);
    c.append(el('p', 'note', `Rules: <b>${D.name}</b>: ${D.rule}. <b>${B.name}</b>: ${B.rule}. Closed weeks only. Chosen from a CBA backtest (1998–2026): waiting for weekly RSI(7) ≤ 30 after a 10%+ dip bought cheaper than buying every week in 93% of cases, in both halves of the data; the more common “weekly close back above the 20W” signals were no better than buying every week. Past record, not a forecast; not financial advice.`));
    if (P.alert) c.append(el('p', 'note', `An email goes out when either signal fires on a closed week (GitHub issue in the ASX repo).`));
    return c;
  }

  function zonesCard(name, P) {
    const N = P.now, Z = [...P.zones].sort((a, b) => b.level - a.level);
    const c = card('Weekly buy zones');
    c.append(el('p', 'note', `Where ${name} has found support on the weekly. <b>Tested</b> = a week came down from above to within 1% of the average; <b>held</b> = it closed back above. Bull setup = 50W above the 100W (now: ${N.bull_setup ? 'yes' : 'no'}). Since ${dd(P.since)}.`));
    c.append(table(['Average', 'Level', 'From now', 'Held (all)', 'Held in bull setup', 'Median 26 wks after a hold'], Z.map((z) => [`<b>${z.sma}</b>`, f(z.level), sp((z.level / P.price - 1) * 100), z.tests ? `${z.held}% <span class="note">of ${z.tests}</span>` : '<span class="note">not tested yet</span>', z.bull_tests ? `${z.bull_held}% <span class="note">of ${z.bull_tests}</span>` : '<span class="note">not tested yet</span>', sp(z.after26_med)])));
    c.append(el('p', 'note', `Averages above the price are resistance, not support, until ${name} closes back over them. Read with the Investor entry signals above: a zone is a place to look, not a signal on its own.`));
    return c;
  }

  function divCard(name, P) {
    const V = P.dividends; if (!V) return null;
    const c = card('Dividends <span style="font-weight:400;color:var(--muted);font-size:13px">(not in the price returns above)</span>');
    const wh = V.market === 'US' ? ' US dividends carry US withholding tax for an Australian resident (usually 15% with a W-8BEN form, 30% without); check your own situation with your accountant.' : '';
    if (V.small) { c.append(el('p', null, `Last 12 months: <b>$${V.ttm.toFixed(2)}</b> a share = <b>${V.yield}%</b> at ${f(P.price)}: too small to move the price on ex-dates, so they are not flagged.${wh}`)); return c; }
    c.append(el('p', null, `Last 12 months: <b>$${V.ttm.toFixed(2)}</b> a share = <b>${V.yield}%</b> at ${f(P.price)}${V.grossed != null ? ` (${V.grossed}% grossed up for full franking)` : ''}. ${V.next_hint}${wh}`));
    c.append(el('p', 'note', `On the ex-dividend date the price drops by about the dividend (${V.recent.filter((d) => d.pct != null).length ? Math.min(...V.recent.filter((d) => d.pct != null).map((d) => d.pct)).toFixed(1) + '–' + Math.max(...V.recent.filter((d) => d.pct != null).map((d) => d.pct)).toFixed(1) + '%' : 'about the dividend'} for ${name} lately). That drop alone can set a new 30-day low on the daily signs, so check the date before reading a fresh low as weakness.`));
    c.append(table(['Ex-dividend date', 'Dividend', 'Share of the price', 'Price that day'], V.recent.map((d) => [dd(d.ex), d.amt != null ? f(d.amt) : '—', d.pct != null ? d.pct.toFixed(1) + '%' : '—', sp(d.move)])));
    return c;
  }

  // daily early-warning tables: keep the heading and status line, put the rest behind a "Show" box
  function fold(R) {
    R.querySelectorAll('div').forEach((box) => {
      if (box.dataset.folded || box.closest('details')) return;
      const first = box.firstElementChild;
      if (!first || first.tagName !== 'P' || !/⚡ Early warning \(daily\)/.test(first.textContent)) return;
      const kids = [...box.children].slice(2); if (!kids.length) return;
      const d = el('details'); d.append(el('summary', 'note', 'Show the daily signs (short-term timing; investors can skip)'));
      kids.forEach((k) => d.append(k)); box.append(d); box.dataset.folded = '1';
    });
  }

  window.__investor = function (invId, cycId, name) {
    const R = document.getElementById(invId), Y = document.getElementById(cycId);
    if (Y) { new MutationObserver(() => fold(Y)).observe(Y, { childList: true }); fold(Y); }
    if (!R) return;
    fetch('investor.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((P) => {
      if (!P) return; if (P.unit != null) U = P.unit;
      R.replaceChildren(...[investorCard(name, P), zonesCard(name, P), divCard(name, P)].filter(Boolean));
    }).catch(() => {});
  };
})();
