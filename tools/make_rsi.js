/* Builds public/cba/index.html (the CBA "RSI Analysis" tab) from the Stablecoin RSI page
   (reference/stablecoin_rsi_page.original.html = Stablecoin-RSI reference/index.original.html, byte-identical, see
   SOURCE_SHA256SUMS). The page's own engine does all the work: RSI(7) Wilder, 30/70 swings, the expected next 70 / 30 close
   (date + range + accuracy), the exact next-close trigger, the value at the target close, the early warning from the
   timeframe below, divergences with their history and the weekly tentative forecast. Only the edits below are made:
     - the series is the stock itself (CBA), not USDT.D + USDC.D, and up is up (RISK +1: no inversion, no BTC column)
     - timeframes Daily and Weekly only; the early warning for Weekly comes from Daily
     - dates count ASX trading days (Mon-Fri) on the daily card
     - the gate is Weekly divergence -> Daily trigger (the crypto page used Daily -> 4H)
     - wording, the method notes and a header with the Stocks / CBA tabs.
   Used by build/build.js; node tools/make_rsi.js [SYMBOL] only checks that every edit still applies. */
'use strict';
const fs = require('fs'), path = require('path'), patch = require('./patch.js');
const ROOT = path.join(__dirname, '..');
function makeRsi(SYM) {
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'stocks.json'), 'utf8')).coins[SYM];
const src = fs.readFileSync(path.join(ROOT, 'reference', 'stablecoin_rsi_page.original.html'), 'utf8');
const N = S.name;

const METHOD = `<section class="method">
    <h2>How the estimates are made</h2>
    <ul>
      <li><b>Same engine as your Stablecoin RSI dashboard, with RSI(14).</b> RSI(14) with Wilder smoothing on ${N}'s closing price, 30/70 swings on Daily and Weekly, the expected next 70 / 30 close, the exact next-close trigger, divergences and the weekly tentative forecast all come from that page's own code. Here the series is ${N} itself, so RSI at 70 means ${N} is stretched up (a top / take-profit zone) and RSI at 30 means it is stretched down (a bottom / buy zone). No inversion, no BTC.</li>
      <li><b>Daily and Weekly only.</b> For long swings. Weekly bars are built from closed daily bars (Monday weeks; a week counts once its last trading day has closed). The daily card counts ASX trading days (Monday to Friday) when it projects a date; public holidays are not taken out, so a date can land on a holiday: read it as the next trading day.</li>
      <li><b>Closed candles only.</b> A zone counts when a candle closes with RSI(7) at or above 70, or at or below 30. The swing starts at the first such close; a new 30 only counts after a close at 70 (and the reverse). An ASX day counts as closed after 06:30 UTC (16:30 Sydney in winter, 17:30 in summer).</li>
      <li><b>Early warning from the timeframe below.</b> A weekly RSI(7) extreme almost never happens without the daily getting there first. When the daily first closes at 70 (or 30) while the weekly is heading there, the weekly card shows how often the weekly followed within 3 and 6 of its candles in ${N}'s own history, next to the normal chance. Raised odds, not a signal.</li>
      <li><b>Dates and accuracy.</b> The page takes past swings in the same direction that already lasted longer than the current one and uses the median of their remaining candles; the 25th–75th percentile gives the range. Under each date the card shows how this method did on ${N}'s own past swings (latest third, scored without look-ahead). Use the range, not the single day.</li>
      <li><b>Next-close level.</b> The exact close the next candle needs for RSI(7) to reach the target, from the RSI formula (maths, not history). When RSI is within 5 points of the target this replaces the history-based date.</li>
      <li><b>Value at the target close.</b> The median ${N} move of past swings in the same direction, from this swing's start; once the daily swing is under way, the past swings that had moved about as much by the same stage (10 nearest) and their median remaining move. 25th–75th percentile = range. Withheld when past swings disagree on direction.</li>
      <li><b>Divergence (RSI 7).</b> Bearish: higher close high, lower RSI high (a top warning). Bullish: lower close low, higher RSI low (a bottom warning). Close pivots need 3 candles left and 2 right (2 and 2 on 1W); peaks 4–40 candles apart (3–30 on 1W), the second within the last 15 daily / 10 weekly candles; RSI must differ by more than 1 point. Played out = RSI reached the opposite zone first; failed = price closed beyond the second peak first. <b>Gate:</b> the weekly status is the gate; the daily is read only once the weekly shows a divergence, for a daily divergence or RSI turning back from 70 (or 30).</li>
      <li><b>Lacks confirmation.</b> A card shows a date and levels only with 10 or more completed swings in that direction; a date also needs at least 5 past swings longer than the current one. The weekly tentative box gives a weekly estimate anyway, marked as limited data.</li>
      <li>Data: ${S.source}, daily from ${'${FROM}'}. Statistical estimates from ${N}'s past behaviour, not a forecast or financial advice.</li>
    </ul>
  </section>`;

const ADV = `
  // Stocks: the daily card counts ASX trading days (Mon-Fri) when it projects a date; other timeframes step by their length
  const ADV = (t, n, sec) => { if (sec !== 86400 || n == null || !isFinite(n)) return t + n * sec; let d = t, k = Math.round(n); const s = k < 0 ? -1 : 1; while (k) { d += s * 86400; const w = new Date(d * 1000).getUTCDay(); if (w !== 0 && w !== 6) k -= s; } return d; };`;

let out = patch(src, [
  // ---- head, header, tabs ----
  ['<title>Stablecoin RSI Forecast</title>', `<title>${N} · RSI Analysis · Stocks</title>`],
  ['<h1>Stablecoin RSI Clock</h1>', `<h1>${N} RSI Clock</h1>`],
  ['<p class="rf-note">RSI period 7 on USDT.D + USDC.D across 4H, 8H, 1D, 3D and 1W, with BTCUSD shown as context on each card. 8H and 3D are built from the saved 4H and daily candles, so nothing extra is fetched. Each card from 8H up shows an early warning from the timeframe below it. Swings use 30/70 on every timeframe, 1W included. Opening the page shows the last saved snapshot. A scheduled task adds the latest candles after every 4H close; Refresh from TradingView pulls the full history.</p>',
   `<p class="rf-note">RSI period 14 on ${S.full} (${S.exchange}:${N}) on Daily and Weekly, the same engine as your Stablecoin RSI dashboard. RSI 70 = stretched up (top / take-profit zone), RSI 30 = stretched down (bottom / buy zone). The Weekly card shows an early warning from the Daily. Built on GitHub from the closed candles in the stock-data repo.</p>`],
  ['<button role="tab" type="button" data-v="U" aria-selected="true">USDT.D + USDC.D</button>', `<button role="tab" type="button" data-v="U" aria-selected="true">${N}</button>`],
  ['(20 candles on 4H, 15 on 1D, 10 on 1W after the second peak). On USDT.D + USDC.D a bearish divergence points to a BTC low, so colours show what each one means for BTC: green BTC up, red BTC down, amber still forming.',
   `(15 candles on 1D, 10 on 1W after the second peak). Colours show what each one means for ${N}: green up (bullish), red down (bearish), amber still forming.`],
  [/<section class="method">[\s\S]*?<\/section>/.exec(src)[0], METHOD],
  // ---- engine: the series, direction and timeframes ----
  ["    '4h': { sec: 14400, label: '4 hour', short: '4H', iv: '4h', count: 6500 },\n    '8h': { sec: 28800, label: '8 hour', short: '8H', from: '4h' },\n", ''],
  ["    '3d': { sec: 259200, label: '3 day', short: '3D', from: '1d' },\n", ''],
  ["const SYM = { T: 'CRYPTOCAP:USDT.D', C: 'CRYPTOCAP:USDC.D', B: 'COINBASE:BTCUSD' };", `const SYM = { T: '${S.exchange}:${N}', C: 'ZERO' };   // Stocks: T = the stock, C = 0 on every candle (U = T + C = the stock)`],
  ["const NAME = { U: 'USDT.D + USDC.D', B: 'BTCUSD' };", `const NAME = { U: '${N}' };`],
  ["const KEYS = ['U', 'B'];", "const KEYS = ['U'];   // Stocks: no context ticker"],
  ["const RISK = { U: -1, B: 1 }; // dominance moves against BTC", 'const RISK = { U: 1 };   // Stocks: up is up'],
  ["const CAS = { '8h': '4h', '1d': '8h', '3d': '1d', '1w': '3d' };", "const CAS = { '1w': '1d' };   // Stocks: the weekly's early warning comes from the daily"],
  ['  const RAW = {};\n', '  const RAW = {};' + ADV + '\n'],
  // trading-day dates on the daily card
  ['Object.assign(base, { nMed, date: tLast + nMed * sec, dLo: tLast + Math.max(1, Math.round(q(comp, 0.25))) * sec, dHi: tLast + Math.max(1, Math.round(q(comp, 0.75))) * sec });',
   'Object.assign(base, { nMed, date: ADV(tLast, nMed, sec), dLo: ADV(tLast, Math.max(1, Math.round(q(comp, 0.25))), sec), dHi: ADV(tLast, Math.max(1, Math.round(q(comp, 0.75))), sec) });'],
  ['base.backDate = base.date + base.back * sec;', 'base.backDate = ADV(base.date, base.back, sec);', 2],
  ["Object.assign(base, { method: 'cascade', accK, nMed: kp.mid, date: tLast + kp.mid * sec, dLo: tLast + kp.lo * sec, dHi: tLast + kp.hi * sec });",
   "Object.assign(base, { method: 'cascade', accK, nMed: kp.mid, date: ADV(tLast, kp.mid, sec), dLo: ADV(tLast, kp.lo, sec), dHi: ADV(tLast, kp.hi, sec) });"],
  // the stock's moves are relative (the dominance sum moved in points)
  ["return a && b ? (k === 'U' ? b - a : b / a - 1) : null;", 'return a && b ? b / a - 1 : null;'],
  ["const ap = (base, m) => k === 'U' ? base + m : base * (1 + m);", 'const ap = (base, m) => base * (1 + m);'],
  // a bearish divergence points down for the stock itself
  ["const btcUp = k === 'U' ? hi : !hi;", 'const btcUp = !hi;   // Stocks: bearish = down'],
  ["btcUp: k === 'U' ? hi : !hi });", 'btcUp: !hi });'],
  // no context ticker: the past-swings table drops its BTC column, and the next candle is the next trading day
  ["const b0 = maps.B.get(D.t[p.from]), b1 = maps.B.get(D.t[p.to]);", "const b0 = null, b1 = null;   // Stocks: no context ticker"],
  ["${drv === 'B' ? '' : '<th>BTC</th>'}", ''],
  ["${drv === 'B' ? '' : `<td class=\"${h.bMove == null ? '' : h.bMove >= 0 ? 'pos' : 'neg'}\">${pct(h.bMove)}</td>`}", ''],
  ['base.nextT = D.t[n - 1] + sec;', 'base.nextT = ADV(D.t[n - 1], 1, sec);'],
  ["for (const k of ['T', 'C', 'B']) {\n    const nm = { T: 'USDT.D', C: 'USDC.D', B: 'BTCUSD' }[k];", "for (const k of ['T', 'C']) {   // Stocks: the stock (T) and the zero series (C) only\n    const nm = { T: '${N}', C: 'zero' }[k];"],
  ["Backtest: BTC level typically within ${ACC[tf]} of the actual close.", "Backtest on the crypto page: BTC level typically within ${ACC[tf]} of the actual close; not yet measured on this stock."],
  ['<span class="chip">median BTC when played out', `<span class="chip">median ${N} move when played out`],
  // ---- formatting and wording ----
  ["const fmtV = (k, v) => v == null || !isFinite(v) ? '—' : k === 'B'", "const fmtV = (k, v) => v == null || !isFinite(v) ? '—' : k === 'U' ? '$' + v.toFixed(2) : k === 'B'"],
  ["; BTC ${pct(b.btc)}` : b.btcUp ? 'points to BTC up' : 'points to BTC down';", `; ${N} \${pct(b.move)}\` : b.btcUp ? 'points to ${N} up' : 'points to ${N} down';`],
  // gate: weekly divergence -> daily trigger
  ["const d1 = divergence('U', '1d'), h4 = divergence('U', '4h'), w1 = divergence('U', '1w');", "const d1 = divergence('U', '1w'), h4 = divergence('U', '1d'), w1 = null;   // Stocks: weekly gate, daily trigger"],
  ["const wk = w1 && w1.best && (w1.best.state === 'confirmed' || w1.best.state === 'forming') ? `Weekly context: ${w1.best.type === 'bear' ? 'bearish' : 'bullish'} divergence ${DLAB[w1.best.state]} on USDT.D + USDC.D (${w1.best.btcUp ? 'supports a BTC low' : 'supports a BTC high'}).` : `Weekly context: no active divergence on USDT.D + USDC.D${w1 && w1.rNow != null ? `; weekly RSI(7) ${w1.rNow.toFixed(1)}${w1.rNow >= w1.Z.hi ? ', elevated' : ''}` : ''}.`;",
   "const wk = d1 && d1.rNow != null ? `Weekly RSI(7) ${d1.rNow.toFixed(1)}${d1.rNow >= d1.Z.hi ? ', elevated' : d1.rNow <= d1.Z.lo ? ', washed out' : ''}.` : '';"],
  ["const trig = h ? `<b>4H trigger:</b> ${hi ? 'bearish' : 'bullish'} divergence ${DLAB[h.state]} on the 4H (${fd(h.t2, '4h')}).`\n        : roll ? `<b>4H trigger:</b> RSI(7) has rolled ${hi ? 'down from 70' : 'up from 30'} (now ${h4.rNow.toFixed(1)}).`\n        : `<b>4H: wait.</b> No 4H divergence or RSI turn yet${h4 && h4.rNow != null ? ` (4H RSI(7) ${h4.rNow.toFixed(1)})` : ''}.`;",
   "const trig = h ? `<b>Daily trigger:</b> ${hi ? 'bearish' : 'bullish'} divergence ${DLAB[h.state]} on the daily (${fd(h.t2, '1d')}).`\n        : roll ? `<b>Daily trigger:</b> RSI(7) has rolled ${hi ? 'down from 70' : 'up from 30'} (now ${h4.rNow.toFixed(1)}).`\n        : `<b>Daily: wait.</b> No daily divergence or RSI turn yet${h4 && h4.rNow != null ? ` (daily RSI(7) ${h4.rNow.toFixed(1)})` : ''}.`;"],
  ["<span class=\"gh\">Daily gate open: ${hi ? 'bearish divergence on USDT.D + USDC.D, a BTC low setup (spot buy zone)' : 'bullish divergence on USDT.D + USDC.D, a BTC high setup (take-profit zone)'}",
   `<span class="gh">Weekly gate open: \${hi ? 'bearish divergence on ${N}, a top setup (take-profit / trim zone)' : 'bullish divergence on ${N}, a bottom setup (buy zone)'}`],
  ['<div class="gate ${hi ? \'open\' : \'top\'}">', '<div class="gate ${hi ? \'top\' : \'open\'}">'],
  ["<span class=\"gh\">Daily gate closed: no active divergence on daily USDT.D + USDC.D.</span><span class=\"gs\">4H signals are ignored until the daily shows one. ${wk}</span>",
   `<span class="gh">Weekly gate closed: no active divergence on weekly ${N}.</span><span class="gs">Daily signals are ignored until the weekly shows one. \${wk}</span>`],
  // history table and summary: the stock's own move instead of BTC's
  ["right = done.filter((e) => e.btc != null && (e.btcUp ? e.btc > 0 : e.btc < 0));", 'right = done.filter((e) => e.move != null && (e.btcUp ? e.move > 0 : e.move < 0));'],
  ['<span class="chip">BTC moved the expected way ${', `<span class="chip">${N} moved the expected way \${`],
  ["${(hk === 'U' ? t === 'bear' : t === 'bull') ? 'BTC up' : 'BTC down'}", `\${t === 'bull' ? '${N} up' : '${N} down'}`],
  ["const ev = E.ev, isB = hk === 'B';", 'const ev = E.ev, isB = true;   // Stocks: no BTC column'],
  // card: no BTC box or correlation (no context ticker)
  ["const btcBox = bs.hit != null ?", "const btcBox = true ? '' : bs.hit != null ?"],
  ['No date, levels or BTC behaviour until they agree;', 'No date or levels until they agree;'],
  // predicted price at the target close, shown right under the date (the same number as the value row lower down,
  // which on the crypto page was the BTC box; the owner asked for it next to the date, 2 Dec 2026)
  // RSI(14) for stocks (owner, 2 Dec 2026: a stock is less volatile than crypto); the exact next-close trigger uses P - 1
  // weekly tentative box and lacks-confirmation text: the stock's own words (the crypto ones showed once RSI(14) left too few weekly swings)
  ['· from past weekly USDT.D + USDC.D swings blended with RSI momentum.', `· from ${N}'s past weekly swings blended with RSI momentum.`],
  ["<p class=\"foot\">Values are BTC's median move across past weekly USDT.D + USDC.D swings. Step 1 values", `<p class="foot">Values are ${N}'s median move across its past weekly swings. Step 1 values`],
  ['needed before the page gives a date, levels or BTC behaviour', 'needed before the page gives a date or levels'],
  ['  const P = 7, LOOK = 180;', '  const P = 14, LOOK = 180;   // Stocks: RSI(14)'],
  ['const dNeed = target === Z.hi ? 6 * (k * st.l - st.g) : 6 * st.l - 6 * st.g / k;', 'const dNeed = target === Z.hi ? (P - 1) * (k * st.l - st.g) : (P - 1) * st.l - (P - 1) * st.g / k;'],
  ['.target .rng{font-size:12.5px;color:var(--muted)}',
   '.target .rng{font-size:12.5px;color:var(--muted)}\n.target .px{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line,#d5dde5);font-size:13px}\n.target .px .pv{font-family:var(--mono);font-size:20px;font-weight:600}'],
  ['    const bs = p.btc;\n', `    const pxV = p.vals && p.vals.U, pxLine = cf || !pxV ? '' : pxV.mid == null
      ? \`<div class="px"><div class="lbl">Predicted ${N} price at the \${p.target} close</div><div class="rng">Lacks confirmation: \${esc(pxV.why)}.</div></div>\`
      : \`<div class="px"><div class="lbl">Predicted ${N} price at the \${p.target} close</div><span class="pv">\${fmtV('U', pxV.mid)}</span> \${pxV.method === 'D' ? \`<span class="\${cls(pxV.mid / pxV.base - 1)}">\${pct(pxV.mid / pxV.base - 1)}</span> from \${fmtV('U', pxV.base)} at the last close\` : pxV.passed ? \`(now \${fmtV('U', pxV.now)}, already past it)\` : \`(now \${fmtV('U', pxV.now)})\`}<div class="rng num">Range \${fmtV('U', pxV.lo)} – \${fmtV('U', pxV.hi)} · \${pxV.method === 'D' ? \`\${pxV.nb} past \${p.target === Z.hi ? '30 → 70' : '70 → 30'} swings that had moved about as much by this stage\` : \`median of \${pxV.n} past swings, measured from this swing's start\`}\${pxV.low && !p.low ? ' · low confidence' : ''}\${pxV.passed ? \`. ${N} is already past this level, so any further move lacks confirmation\` : ''}. Not yet backtested on ${N}.</div></div>\`;
    const bs = p.btc;\n`],
  ["dateBlock}</div>\n      ${trigLine}", "dateBlock}${pxLine}</div>\n      ${trigLine}"],
  // lede
  ["U: '<b>USDT.D + USDC.D</b> RSI(7) sets the swings on these cards; every RSI on the card is this one unless it says BTC. BTCUSD is shown for context only. Dates and levels come only from past swings; where there are too few, the card says so. Dominance RSI at 70 has tended to line up with BTC lows, and at 30 with BTC highs.',",
   `U: '<b>${N}</b> RSI(7) sets the swings on these cards (Daily and Weekly). RSI at 70 = ${N} stretched up (top / take-profit zone); at 30 = stretched down (bottom / buy zone). Dates and levels come only from ${N}\\'s own past swings; where there are too few, the card says so.',`],
  // status line: stocks do not trade every day, so the crypto "new daily / 4H candle" pills are off
  ["if (t && t < +lastDaily) {", 'if (false) {'],
  ["else if (t && t < +last4h) {", 'else if (false) {'],
], 'rsi page');
return out.replace(/RSI\((?:7)\)/g, 'RSI(14)').replace(/RSI 7\b/g, 'RSI 14').replace('${FROM}', '{{FROM}}').replace(/<title>[^<]*<\/title>\n?/, '');
}
module.exports = makeRsi;
if (require.main === module) { const out = makeRsi(process.argv[2] || 'CBA'); console.log('rsi page generated', out.length); }
