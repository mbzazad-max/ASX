/* Render test: serves public/ under /asx/ (as the home site does) and opens the Stocks list, the CBA RSI Analysis tab and the
   CBA Cycle tab in headless Chrome at desktop and phone width. Fails on page errors, failed requests, "undefined"/"NaN" text,
   a missing card, or sideways scroll. usage: node tests/render.js <node_modules with playwright-core> [chrome path] [shots dir] */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const NM = path.resolve(process.argv[2] || 'node_modules'), CHROME = process.argv[3] || '/usr/bin/google-chrome', SHOTS = process.argv[4] || null;
const { chromium } = require(path.join(NM, 'playwright-core'));
const PUB = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (!p.startsWith('/asx/')) { s.writeHead(404); return s.end(); }
  p = p.slice(4); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(PUB, p);
  if (!f.startsWith(PUB) || !fs.existsSync(f)) { s.writeHead(404); return s.end('nf'); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}/asx/`;
  const br = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const bad = [];
  for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
    const SY = require('../config/stocks.json').order, DIVS = require('../config/dividends.json');
    const PAGES = [['', SY, 'home']].concat(...SY.map((y) => [[y.toLowerCase() + '/', ['RSI(7) now', 'Weekly gate', 'Daily', 'Weekly'], y + ' rsi'],
      ...(require('../config/stocks.json').coins[y].trend ? [[y.toLowerCase() + '/trend/', ['D Trend Line', 'what has worked', 'Daily trend lines', 'Weekly trend lines', 'Bull and bear flags', 'How the lines are drawn'], y + ' trend']] : []),
      [y.toLowerCase() + '/cycle/', ['Trade plan', 'Spot buy checklist', 'Key levels', "This week's read", 'Levels to watch next', 'what restarts it', 'Investor entry', 'Weekly buy zones', 'Show the daily signs'].concat(DIVS[y] ? ['Dividends'] : []), y + ' cycle']]));
    for (const [url, need, name] of PAGES) {
      const pg = await br.newPage({ viewport: { width: w, height: h } });
      const D3 = path.join(NM, 'd3', 'dist', 'd3.min.js');   // the CDN copy, served locally when the test machine has no internet
      if (fs.existsSync(D3)) await pg.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/d3\//, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(D3, 'utf8') }));
      await pg.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      pg.on('pageerror', (e) => bad.push(`${tag} ${name}: page error ${e.message}`));
      pg.on('requestfailed', (r) => { if (!/fonts\.g|cdnjs/.test(r.url())) bad.push(`${tag} ${name}: request failed ${r.url()}`); });
      pg.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push(`${tag} ${name}: HTTP ${r.status()} ${r.url()}`); });
      await pg.goto(base + url, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1500);
      const txt = await pg.evaluate(() => document.body.innerText);
      for (const n of need) if (!txt.includes(n)) bad.push(`${tag} ${name}: missing "${n}"`);
      const m = txt.match(/.{0,40}\b(undefined|NaN|null)\b.{0,40}/); if (m) bad.push(`${tag} ${name}: "${m[0]}"`);
      const sx = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (sx > 2) bad.push(`${tag} ${name}: sideways scroll ${sx}px`);
      if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `${name}-${tag}.png`), fullPage: true });
      await pg.close();
    }
  }
  await br.close(); srv.close();
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  console.log('render OK: home, RSI Analysis and Cycle at desktop and phone width');
})();
