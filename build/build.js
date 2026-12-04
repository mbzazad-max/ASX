/* Stocks dashboard build (repo mbzazad-max/ASX, Worker "asx", address /asx/ on the home site).
   usage: node build/build.js <stock-data dir>
   For every stock in config/stocks.json (order):
     data      build/data.js: the newest "<file>*.csv" in stock-data, closed ASX days only; weeks / months from closed days
     RSI tab   public/<sym>/index.html = the Stablecoin RSI page with the stock edits (tools/make_rsi.js) + shim.js, fed by
               public/<sym>/snapshot.json (the same saved-snapshot documents that page's own Refresh writes)
     Cycle tab public/<sym>/cycle/: cycle.json from the BTC & ETH cycle engine (build/gen/cycle_engine.js, --asset=stock),
               levels_next.json (Levels to watch next, build/levels_core.js), tradeplan.json (build/tradeplan.js), drawn by
               the BTC & ETH renderer (usdtd.js) and tradeplan.js
   then public/index.html (the Stocks list) and public/freshness.json.
   A stock that fails keeps its last good files (listed in freshness.json and on the page); nothing is invented. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const SD = path.resolve(process.argv[2] || '../stock-data');
const NOW = process.env.BUILD_NOW ? +process.env.BUILD_NOW : Math.floor(Date.now() / 1000);
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'stocks.json'), 'utf8'));
const { loadStock, writeSeries, closeAt, DAY } = require('./data.js');
const L = require('./levels_core.js');
const tradePlan = require('./tradeplan.js');
const { newLow } = require('./newlow.js');
const { investor } = require('./investor.js');
const { trendRobust } = require('./trendlines.js');
const EVENTS = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'events.json'), 'utf8')); } catch (e) { return {}; } })();
const DIVS = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'dividends.json'), 'utf8')); } catch (e) { return {}; } })();
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const syd = (t) => new Date(t * 1000).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const nice = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

// generated code first (each generator checks its edits against the reference originals)
require('../tools/check_sources.js')();
require('../tools/make_cycle.js'); require('../tools/make_tp.js');

// ---------- RSI tab: the saved-snapshot documents the Stablecoin RSI page reads (its build.js format) ----------
const round = (v) => (Math.abs(v) < 100 ? Math.round(v * 1e5) / 1e5 : Math.round(v * 100) / 100);
function rsiSnapshot(x) {
  const at = new Date(NOW * 1000).toISOString(), docs = {}, sources = {}, CH = 1500;
  const put = (id, rows, sec) => {
    // the page drops a candle whose open + length is after `at` (its forming-candle rule); every row here has closed, so the
    // source's `at` is the later of now and the last candle's nominal end (a Friday-closed week ends on Monday 00:00 UTC)
    const sat = new Date(Math.max(NOW, rows[rows.length - 1].t + sec) * 1000).toISOString();
    const parts = Math.max(1, Math.ceil(rows.length / CH));
    for (let k = 0; k < parts; k++) { const p = rows.slice(k * CH, (k + 1) * CH); docs[`snap/${id}-${k}`] = { t: p.map((r) => r.t), c: p.map((r) => round(r.c)), part: k, parts, at: sat }; }
    sources[id] = { at: sat, rows: rows.length, parts };
  };
  const Wc = x.W.filter((w) => w.closed);
  put('T_1d', x.D, DAY); put('C_1d', x.D.map((r) => ({ t: r.t, c: 0 })), DAY);
  put('T_1w', Wc, 7 * DAY); put('C_1w', Wc.map((r) => ({ t: r.t, c: 0 })), 7 * DAY);
  docs['snap/meta'] = { at, sources, failed: [], v: 1 };
  return { generated: at, docs };
}

// ---------- Levels to watch next (same list as the BTC & ETH cycle tabs; asset() as in its build/levels_next.js) ----------
function levelsAsset(name, J) {
  const FAST_ID = { c10: 'd10', keyrev: 'rev', c20: 'd20', swing: 'swing' }, SWING_ID = { c20: 'd20', c50: 'd50', w20: 'w20', c200: 'd200', w50: 'w50' };
  const daily = J.series.daily.map((r) => [r[0], r[1]]);
  const wk = J.series.forming_week ? J.series.weekly.slice(0, -1) : J.series.weekly;
  const lw = wk[wk.length - 1];
  const layer = (F, ids, ex, live) => F && { live, extreme: ex, signs: Object.entries(ids).map(([k, id]) => { const s = (F.signs || F.steps || []).find((q) => q.id === id);
    return { key: k, label: s ? s.label : k, level: s ? s.level : null, fired: s ? s.fired : null }; }) };
  const bw = J.bottom_watch, tw = J.top_watch;
  return {
    name, price: daily[daily.length - 1][1], day: daily[daily.length - 1][0],
    week: lw ? { day: lw[0], close: lw[1], s100: lw[4], s200: lw[5] } : null,
    bottomFast: bw && bw.fast && layer({ signs: bw.fast.signs }, FAST_ID, bw.fast.extreme && { day: bw.fast.extreme.day, v: bw.fast.extreme.v }, !bw.fast.expired),
    bottomSwing: bw && bw.steps && layer({ steps: bw.steps }, SWING_ID, bw.extreme && { day: bw.extreme.day }, bw.mode === 'own' || bw.mode === 'since_turn'),
    topFast: tw && tw.fast && layer({ signs: tw.fast.signs }, FAST_ID, tw.fast.extreme && { day: tw.fast.extreme.day, v: tw.fast.extreme.v }, !tw.fast.expired),
    priorLow: null, daily, weekly: wk.map((r) => [r[0], r[1], r[4], r[5]]),
  };
}

// ---------- pages ----------
const STYLE = (() => {   // the BTC & ETH page's own styles (so the cycle cards look the same)
  const p = fs.readFileSync(path.join(ROOT, 'reference', 'btc_eth_page.original.html'), 'utf8');
  return (p.match(/^<style>[\s\S]*?^<\/style>/gm) || []).join('\n');
})();
const HEAD = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>[hidden]:not([hidden=until-found i]){display:none!important}</style>`;
const NAV_CSS = `<style>
.sx-nav{max-width:1180px;margin:0 auto;padding:12px 16px 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;font:14px var(--sans,'IBM Plex Sans',system-ui,sans-serif);color:var(--ink,#12202c)}
.sx-nav a{color:var(--acc,#2557d6);text-decoration:none}.sx-nav a:hover{text-decoration:underline}
.sx-nav .sx-crumb{color:var(--muted,#586878)}.sx-nav .sx-tk{font-weight:600;font-size:18px}.sx-nav .sx-full{color:var(--muted,#586878)}
.sx-tabs{display:flex;gap:4px;background:var(--soft,#eaeef3);border-radius:999px;padding:3px}
.sx-tabs a{padding:5px 14px;border-radius:999px;color:var(--ink,#12202c);font-weight:500}
.sx-tabs a[aria-current="page"]{background:var(--panel,#fff);box-shadow:0 1px 3px rgba(0,0,0,.12)}.sx-tabs a:hover{text-decoration:none}
.br,#tp-root,#cyc-root,#tp-root>*,#cyc-root>*{min-width:0;max-width:100%}
.sx-data{flex-basis:100%;font-size:12.5px;color:var(--muted,#586878)}.sx-data b{color:var(--ink,#12202c);font-weight:500}.sx-warn{color:var(--warn,#9a6700)}
</style>`;
function nav(S, info, tab, up) {
  // tabs: RSI Analysis (/<sym>/), Cycle (/<sym>/cycle/), D Trend Line (/<sym>/trend/, only for stocks with "trend": true)
  const base = tab === 'rsi' ? './' : '../', T = [['rsi', 'RSI Analysis', base], ['cycle', 'Cycle', base + 'cycle/']];
  if (S.trend) T.push(['trend', 'D Trend Line', base + 'trend/']);
  return `<nav class="sx-nav" aria-label="Stocks"><a class="sx-crumb" href="${up}../">← Dashboards</a><span class="sx-crumb">/</span><a class="sx-crumb" href="${up}">Stocks</a><span class="sx-crumb">/</span>
<span class="sx-tk">${esc(S.name)}</span><span class="sx-full">${esc(S.full)} · ${esc(S.exchange)}</span>
<span class="sx-tabs" role="tablist">${T.map(([k, label, href]) => `<a role="tab" href="${k === tab ? './' : href}"${k === tab ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</span>
<span class="sx-data">${info}</span></nav>`;
}
function dataLine(x, kept) {
  const last = day(x.lastDay), behind = tradingDaysSince(x.lastDay, x.market);
  return `Data to <b>${nice(last)}</b> (${x.market === 'US' ? 'US' : 'ASX'} close) from stock-data <code>${esc(x.file)}</code> · built ${syd(NOW)} Sydney` +
    (behind > 1 ? ` · <span class="sx-warn">${behind} trading days behind: upload a new export to stock-data</span>` : '') + (kept ? ` · <span class="sx-warn">${esc(kept)}</span>` : '');
}
function tradingDaysSince(t, market) { let n = 0; for (let d = t + DAY; closeAt(d, market) <= NOW; d += DAY) { const w = new Date(d * 1000).getUTCDay(); if (w && w !== 6) n++; } return n; }

const SHIM = `/* Stocks: read-only stand-in for the claude.ai page database (same as the Stablecoin RSI dashboard's shim.js). The page reads
   its saved snapshot ("snap/...") from snapshot.json, built on GitHub from closed candles. Nothing can be written. */
(function () {
  'use strict';
  var all = null;
  function load() { if (!all) all = fetch('snapshot.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); return all; }
  function snap(docs, p) { var d = docs[p]; return { id: p.split('/').pop(), exists: d != null, data: function () { return d == null ? undefined : JSON.parse(JSON.stringify(d)); }, metadata: {} }; }
  var RO = new Error('This dashboard is read-only; it is rebuilt on GitHub.');
  var DB = {
    doc: function (p) { return { get: function () { return load().then(function (s) { return snap(s.docs, p); }); },
      onSnapshot: function (next, fail) { load().then(function (s) { next(snap(s.docs, p)); }, function (e) { if (fail) fail(e); }); return function () {}; },
      set: function () { return Promise.reject(RO); } }; },
    collection: function () { return { get: function () { return Promise.resolve({ docs: [] }); } }; }
  };
  var USER = { isOwner: function () { return Promise.resolve(false); }, canEdit: function () { return Promise.resolve(false); } };
  window.claude = { use: function (k) { return Promise.resolve(k === 'db' ? DB : k === 'user' ? USER : null); } };
})();
`;

function rsiPage(S, x, kept) {
  const body = require('../tools/make_rsi.js')(S.name).replace('{{FROM}}', nice(day(x.D[0].t)));
  return HEAD(`${S.name} · RSI Analysis · Stocks`) + '</head><body>' + NAV_CSS + nav(S, dataLine(x, kept), 'rsi', '../') +
    body.replace('<script>', '<script src="shim.js"></script>\n<script>');
}
function cyclePage(S, x, kept) {
  return HEAD(`${S.name} · Cycle · Stocks`) + STYLE + NAV_CSS + '</head><body>\n' + nav(S, dataLine(x, kept), 'cycle', '../../') + `
<div class="page"><div class="br" style="display:flex;flex-direction:column;gap:var(--cds-gap-md)">
  <div id="inv-root" style="display:flex;flex-direction:column;gap:var(--cds-gap-md)"></div>
  <div id="tp-root" style="display:flex;flex-direction:column;gap:var(--cds-gap-md)"></div>
  <div id="cyc-root" style="display:flex;flex-direction:column;gap:var(--cds-gap-md)"></div>
</div></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js"></script>
<script src="usdtd.js"></script>
<script src="tradeplan.js"></script>
<script src="newlow.js"></script>
<script src="investor.js"></script>
<script>window.__stock(${JSON.stringify(S.name)}, 'cycle.json', 'cyc-root')(); window.__tradeplan && window.__tradeplan('tp-root'); window.__newlow && window.__newlow('cyc-root', ${JSON.stringify(S.name)}); window.__investor && window.__investor('inv-root', 'cyc-root', ${JSON.stringify(S.name)});</script>
</body></html>
`;
}
function trendPage(S, x, kept) {
  return HEAD(`${S.name} · D Trend Line · Stocks`) + STYLE + NAV_CSS + '</head><body>\n' + nav(S, dataLine(x, kept), 'trend', '../../') + `
<div class="page"><div class="br" style="display:flex;flex-direction:column;gap:var(--cds-gap-md)"><div id="tl-root" style="display:flex;flex-direction:column;gap:var(--cds-gap-md);min-width:0"></div></div></div>
<script src="trend.js"></script>
<script>window.__trend && window.__trend('tl-root', ${JSON.stringify(S.name)});</script>
</body></html>
`;
}
function homePage(rows) {
  return HEAD('Stocks') + STYLE + NAV_CSS + `<style>.sx-list{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}.sx-card{display:block;color:inherit;text-decoration:none}.sx-card:hover{border-color:var(--acc)}.sx-card h2{display:flex;justify-content:space-between;align-items:baseline}.sx-card .px{font-family:var(--mono)}</style></head><body>
<nav class="sx-nav" aria-label="Stocks"><a class="sx-crumb" href="../">← Dashboards</a><span class="sx-crumb">/</span><span class="sx-tk">Stocks</span>
<span class="sx-data">Long-swing stock dashboards: each stock has an <b>RSI Analysis</b> tab (the Stablecoin RSI engine: RSI(7) 70/30 swings on Daily and Weekly) and a <b>Cycle</b> tab (the BTC cycle engine, plus a trade plan on daily and weekly levels). Data: repo stock-data (TradingView exports). Built ${syd(NOW)} Sydney.</span></nav>
<div class="page"><div class="br"><div class="sx-list">
${rows.map((r) => `<a class="br-card sx-card" href="${r.slug}/"><h2><span>${esc(r.name)} <span class="note" style="font-weight:400">${esc(r.full)}</span></span><span class="px">${r.price != null ? '$' + r.price.toFixed(2) : '—'}</span></h2>
<p class="note">${r.line}</p><p class="note">Data to ${r.last ? nice(r.last) : '—'}${r.kept ? ' · <span class="sx-warn">' + esc(r.kept) + '</span>' : ''}</p></a>`).join('\n')}
</div></div></div></body></html>
`;
}

// ---------- main ----------
const fresh = { generated: new Date(NOW * 1000).toISOString(), stocks: [], kept: [] }, homeRows = [];
const md = fs.mkdtempSync(path.join(os.tmpdir(), 'stock-md-'));
for (const sym of CFG.order) {
  const S = CFG.coins[sym], slug = sym.toLowerCase(), dir = path.join(PUB, slug);
  let x = null, kept = '';
  try {
    x = loadStock(SD, S, NOW); x.market = S.market || 'ASX';
    writeSeries(md, S, x.D);
    // Cycle tab: the BTC & ETH cycle engine on the stock
    fs.mkdirSync(path.join(dir, 'cycle'), { recursive: true });
    if (slug !== 'cba') fs.copyFileSync(path.join(PUB, 'cba', 'cycle', 'usdtd.js'), path.join(dir, 'cycle', 'usdtd.js'));   // the renderer (tools/make_cycle.js writes it to cba/)
    cp.execFileSync(process.execPath, [path.join(__dirname, 'gen', 'cycle_engine.js'), md, '--asset=stock'], { stdio: 'inherit',
      env: Object.assign({}, process.env, { STOCK: sym, USDTD_OUT: path.join(dir, 'cycle', 'cycle.json'), USDTD_LOG: path.join(ROOT, 'history', slug + '_log.json') }) });
    const J = read(path.join(dir, 'cycle', 'cycle.json'));
    if (!J || J.now.day !== day(x.lastDay)) throw new Error('cycle engine did not write ' + day(x.lastDay));
    write(path.join(dir, 'cycle', 'levels_next.json'), JSON.stringify({ generated: fresh.generated, assets: { 'cycle.json': L.list(levelsAsset(sym, J)) } }));
    // Bottom watch restart levels (owner, 2 Dec 2026): build/newlow.js, drawn by build/ui/newlow.js
    write(path.join(dir, 'cycle', 'newlow.json'), JSON.stringify({ ...newLow(x.D, J, 10, DIVS[sym] || [], x.market, EVENTS[sym] || {}), unit: S.unit != null ? S.unit : '$' }));
    write(path.join(dir, 'cycle', 'newlow.js'), fs.readFileSync(path.join(__dirname, 'ui', 'newlow.js'), 'utf8'));
    const tp = tradePlan(x.D, x.W.filter((w) => w.closed), J);
    write(path.join(dir, 'cycle', 'tradeplan.json'), JSON.stringify(tp));
    // Investor entry, weekly buy zones, dividends (owner, 2 Dec 2026): build/investor.js, drawn by build/ui/investor.js
    const inv = investor(x.W.filter((w) => w.closed), x.D, DIVS[sym] || [], J.read.verdict, x.market);
    if (inv.dividends && S.div_hint) inv.dividends.next_hint = S.div_hint;   // per-stock ex-date wording (config div_hint; the default text is CBA's)
    inv.price = x.D[x.D.length - 1].c; inv.day = day(x.lastDay); inv.alert = true; inv.unit = S.unit != null ? S.unit : '$';
    write(path.join(dir, 'cycle', 'investor.json'), JSON.stringify(inv));
    write(path.join(dir, 'cycle', 'investor.js'), fs.readFileSync(path.join(__dirname, 'ui', 'investor.js'), 'utf8'));
    write(path.join(dir, 'cycle', 'tradeplan.js'), fs.readFileSync(path.join(__dirname, 'ui', 'tradeplan.js'), 'utf8'));
    // RSI tab
    write(path.join(dir, 'snapshot.json'), JSON.stringify(rsiSnapshot(x)));
    write(path.join(dir, 'shim.js'), SHIM);
    write(path.join(dir, 'index.html'), rsiPage(S, x, ''));
    write(path.join(dir, 'cycle', 'index.html'), cyclePage(S, x, ''));
    // D Trend Line tab (owner, 3 Dec 2026; stocks with "trend": true): build/trendlines.js, drawn by build/ui/trend.js
    if (S.trend) {
      fs.mkdirSync(path.join(dir, 'trend'), { recursive: true });
      const TL = trendRobust(x.D, x.W.filter((w) => w.closed), S.trend_scale || 1); TL.unit = S.unit != null ? S.unit : '$';
      write(path.join(dir, 'trend', 'trend.json'), JSON.stringify(TL));
      write(path.join(dir, 'trend', 'trend.js'), fs.readFileSync(path.join(__dirname, 'ui', 'trend.js'), 'utf8'));
      write(path.join(dir, 'trend', 'index.html'), trendPage(S, x, ''));
    }
    fresh.stocks.push({ sym, file: x.file, first_day: day(x.D[0].t), last_day: day(x.lastDay), days: x.D.length, weeks: x.W.filter((w) => w.closed).length, dropped_forming: x.dropped, behind_trading_days: tradingDaysSince(x.lastDay, S.market) });
    homeRows.push({ slug, name: S.name, full: S.full, price: x.D[x.D.length - 1].c, last: day(x.lastDay), line: `Weekly read: <b>${esc(J.read.verdict)}</b> · Trade plan: <b>${esc(tp.verdict)}</b> · RSI(7) daily ${tp.rsi.d}, weekly ${tp.rsi.w}` });
    console.log(`${sym}: ${x.D.length} days to ${day(x.lastDay)} from ${x.file}; read ${J.read.verdict}; plan ${tp.verdict}`);
  } catch (e) {
    kept = 'Not rebuilt (' + String(e.message || e).slice(0, 160) + '); showing the last good build';
    fresh.kept.push({ sym, why: String(e.message || e) });
    console.warn(`${sym}: KEPT last good build: ${e.stack || e}`);
    const prev = read(path.join(PUB, 'freshness.json')), p = prev && prev.stocks.find((q) => q.sym === sym);
    if (p) fresh.stocks.push(p);
    homeRows.push({ slug, name: S.name, full: S.full, price: null, last: p ? p.last_day : null, line: 'See the stock page.', kept });
  }
}
write(path.join(PUB, 'index.html'), homePage(homeRows));
write(path.join(PUB, 'freshness.json'), JSON.stringify(fresh, null, 1));
fs.rmSync(md, { recursive: true, force: true });
if (!fresh.stocks.length) { console.error('No stock could be built.'); process.exit(1); }
