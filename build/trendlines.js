/* Stocks dashboard: "D Trend Line" tab (owner, 3 Dec 2026: trend lines on daily / weekly for support, resistance, buy and
   sell zones, plus bull and bear flags; CBA first). Everything is drawn by fixed rules, without hindsight, and backtested.

   Trend lines (per timeframe):
   - Pivot low/high = the lowest low / highest high of the k bars on each side; it is only known k bars later.
   - A support line joins two pivot lows and is "formed" when a third pivot low lands on it (within tol) with no close
     below the line (by more than tol) since the first point: a 3-touch line. Resistance is the mirror with pivot highs.
     For each new third pivot the longest such line is kept (earliest first point within maxAge bars).
   - After it forms, the line is followed bar by bar until it breaks (a close beyond it by more than tol) or gets too old.
       touch  = the bar's low comes within tol of a support line (high for resistance) and the close stays on the right side.
                Held = price then moves `move` away from the line (from that close) before a close through the line,
                within `horizon` bars. Touches closer than 5 bars count once.
       break  = first close through the line by more than tol. Real = price moves another `move` in the break direction
                within `follow` bars before closing back across the line; else a fakeout.
   - Baseline: the same target and the same stop distance from every bar of the history (how often an ordinary day
     would have "worked"), so a line only gets credit for doing better than chance.
   Flags:
   - Bull flag: a pole (rise of `pole`+ within `poleMax` bars, ending at the highest high), then a flag of fMin-fMax bars
     that drifts sideways or down (closes' slope <= 0), retraces at most half the pole and stays under the pole top;
     breakout = first close above the flag's high. Target = breakout close + pole height; stop = the flag's low.
     Success = target before a close under the stop, within `horizon` bars. Bear flag = mirror.
   Prices are closes/highs/lows of closed bars only. */
'use strict';
const DAY = 86400;
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const r2 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);
const r1 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10);
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const CH = 260, EXT = 10;   // chart: last 260 bars (about a year daily, five years weekly), lines drawn 10 bars past the last bar
const P = {
  daily: { k: 5, tol: 0.01, move: 0.05, horizon: 60, follow: 20, maxAge: 500, live: 750, pole: 0.08, poleMax: 10, fMin: 4, fMax: 15 },
  weekly: { k: 3, tol: 0.02, move: 0.10, horizon: 26, follow: 12, maxAge: 156, live: 260, pole: 0.15, poleMax: 8, fMin: 3, fMax: 10 },
};

// P(price reaches +a (dir 1) / -a (dir -1) from bar i's close before a close beyond -b / +b), within h bars
function hit(B, i, dir, a, b, h) {
  const c0 = B[i].c, tgt = c0 * (1 + dir * a), stop = c0 * (1 - dir * b);
  for (let j = i + 1; j <= Math.min(B.length - 1, i + h); j++) {
    if (dir > 0 ? B[j].h >= tgt : B[j].l <= tgt) return 1;
    if (dir > 0 ? B[j].c < stop : B[j].c > stop) return 0;
  }
  return i + h < B.length ? 0 : null;   // null = not finished yet (too recent)
}
function baseRate(B, dir, a, b, h, cache) {
  const key = dir + ':' + a.toFixed(3) + ':' + (Math.round(b * 200) / 200).toFixed(3);
  if (cache.has(key)) return cache.get(key);
  let n = 0, s = 0; const bb = Math.max(0.0025, Math.round(b * 200) / 200);
  for (let i = 0; i < B.length - h; i += 2) { const x = hit(B, i, dir, a, bb, h); if (x != null) { n++; s += x; } }
  const r = n ? s / n : null; cache.set(key, r); return r;
}

function pivots(B, k) {
  const lo = [], hi = [];
  for (let i = k; i < B.length - k; i++) {
    let isL = true, isH = true;
    for (let j = i - k; j <= i + k; j++) { if (B[j].l < B[i].l) isL = false; if (B[j].h > B[i].h) isH = false; }
    if (isL) lo.push(i); if (isH) hi.push(i);
  }
  return { lo, hi };
}

// lines for one side: side 1 = support (pivot lows), -1 = resistance (pivot highs)
function lines(B, piv, side, p) {
  const px = (i) => (side > 0 ? B[i].l : B[i].h);
  const out = [];
  for (let q = 2; q < piv.length; q++) {
    const i3 = piv[q];
    let best = null;
    for (let a = 0; a < q - 1 && !best; a++) {
      const i1 = piv[a]; if (i3 - i1 > p.maxAge) continue;
      for (let b = a + 1; b < q; b++) {
        const i2 = piv[b];
        const slope = (px(i2) - px(i1)) / (i2 - i1), at = (i) => px(i1) + slope * (i - i1);
        if (Math.abs(px(i3) / at(i3) - 1) > p.tol || at(i3) <= 0) continue;
        let ok = true;   // no close through the line from the first point to the third
        for (let j = i1; j <= i3 && ok; j++) if (side > 0 ? B[j].c < at(j) * (1 - p.tol) : B[j].c > at(j) * (1 + p.tol)) ok = false;
        if (!ok) continue;
        const touches = piv.filter((x) => x >= i1 && x <= i3 && Math.abs(px(x) / at(x) - 1) <= p.tol).length;
        best = { i1, i2, i3, slope, at, touches }; break;
      }
    }
    if (best) out.push({ ...best, known: i3 + p.k, side });
  }
  // the same line found again from a later third point: keep the first time it formed
  const seen = new Set();
  return out.filter((L) => { const key = L.i1 + ':' + L.i2; if (seen.has(key)) return false; seen.add(key); return true; });
}

function follow(B, L, p, cache) {
  const side = L.side, ev = { touches: [], brk: null };
  let lastTouch = -99;
  for (let j = L.known + 1; j < B.length && j - L.i1 <= p.live; j++) {
    const v = L.at(j); if (v <= 0) break;
    const through = side > 0 ? B[j].c < v * (1 - p.tol) : B[j].c > v * (1 + p.tol);
    if (through) {
      const real = (() => { const c0 = B[j].c, tgt = c0 * (1 - side * p.move);
        for (let m = j + 1; m <= Math.min(B.length - 1, j + p.follow); m++) {
          if (side > 0 ? B[m].l <= tgt : B[m].h >= tgt) return 1;
          if (side > 0 ? B[m].c > L.at(m) : B[m].c < L.at(m)) return 0;
        }
        return j + p.follow < B.length ? 0 : null; })();
      const back = Math.abs(L.at(j) / B[j].c - 1);
      ev.brk = { i: j, real, base: baseRate(B, -side, p.move, back, p.follow, cache) };
      break;
    }
    const touch = side > 0 ? B[j].l <= v * (1 + p.tol) : B[j].h >= v * (1 - p.tol);
    if (touch && j - lastTouch >= 5) {
      lastTouch = j;
      const stopDist = side > 0 ? 1 - v * (1 - p.tol) / B[j].c : v * (1 + p.tol) / B[j].c - 1;
      // held: `move` away from the touch close before a close through the line
      let held = null; const c0 = B[j].c, tgt = c0 * (1 + side * p.move);
      for (let m = j + 1; m <= Math.min(B.length - 1, j + p.horizon); m++) {
        if (side > 0 ? B[m].h >= tgt : B[m].l <= tgt) { held = 1; break; }
        if (side > 0 ? B[m].c < L.at(m) * (1 - p.tol) : B[m].c > L.at(m) * (1 + p.tol)) { held = 0; break; }
      }
      if (held == null && j + p.horizon < B.length) held = 0;
      ev.touches.push({ i: j, held, base: baseRate(B, side, p.move, Math.max(stopDist, 0.0025), p.horizon, cache) });
    }
  }
  return ev;
}

function flags(B, p, cache) {
  const out = [];
  for (const side of [1, -1]) {
    let lastEnd = -99;
    for (let t = p.poleMax + p.fMax + 2; t < B.length; t++) {
      if (t - lastEnd < p.fMin) continue;
      for (let m = p.fMin; m <= p.fMax; m++) {
        const s = t - m, e = s - 1;   // flag = [s, t-1], pole ends at e
        if (e - p.poleMax < 0) break;
        const F = B.slice(s, t);
        const top = side > 0 ? B[e].h : B[e].l;
        // pole end must be the extreme of the pole + flag
        let ext = true; for (let j = e - p.poleMax; j < t; j++) if (side > 0 ? B[j].h > top : B[j].l < top) { ext = false; break; }
        if (!ext) continue;
        let base = side > 0 ? Infinity : -Infinity;
        for (let j = e - p.poleMax; j <= e; j++) base = side > 0 ? Math.min(base, B[j].l) : Math.max(base, B[j].h);
        const pole = side > 0 ? top / base - 1 : 1 - top / base;
        if (pole < p.pole) continue;
        const fHi = Math.max(...F.map((x) => x.h)), fLo = Math.min(...F.map((x) => x.l)), height = Math.abs(top - base);
        if (side > 0 ? fLo < top - height / 2 : fHi > top + height / 2) continue;
        const xs = F.map((_, k) => k), ys = F.map((x) => x.c), mx = (m - 1) / 2, my = ys.reduce((a, b) => a + b) / m;
        const slope = xs.reduce((a, x, k) => a + (x - mx) * (ys[k] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
        if (side > 0 ? slope > 0 : slope < 0) continue;
        const brk = side > 0 ? B[t].c > fHi : B[t].c < fLo;
        if (!brk) continue;
        const target = B[t].c + side * height, stop = side > 0 ? fLo : fHi;
        const a = Math.abs(target / B[t].c - 1), b = Math.abs(1 - stop / B[t].c);
        out.push({ side, i: t, s, e, top, base, pole, target, stop, a, b, res: hit(B, t, side, a, b, p.horizon), baseRate: baseRate(B, side, a, b, p.horizon, cache) });
        lastEnd = t; break;
      }
    }
  }
  return out;
}

// a flag forming now (pole + flag, no breakout yet): the breakout level, target and stop if it breaks
function formingFlags(B, p) {
  const out = [], n = B.length;
  for (const side of [1, -1]) {
    for (let m = p.fMin; m <= p.fMax; m++) {
      const s = n - m, e = s - 1; if (e - p.poleMax < 0) continue;
      const F = B.slice(s, n), top = side > 0 ? B[e].h : B[e].l;
      let ext = true; for (let j = e - p.poleMax; j < n; j++) if (side > 0 ? B[j].h > top : B[j].l < top) { ext = false; break; }
      if (!ext) continue;
      let base = side > 0 ? Infinity : -Infinity; for (let j = e - p.poleMax; j <= e; j++) base = side > 0 ? Math.min(base, B[j].l) : Math.max(base, B[j].h);
      const pole = side > 0 ? top / base - 1 : 1 - top / base; if (pole < p.pole) continue;
      const fHi = Math.max(...F.map((x) => x.h)), fLo = Math.min(...F.map((x) => x.l)), height = Math.abs(top - base);
      if (side > 0 ? fLo < top - height / 2 : fHi > top + height / 2) continue;
      const trig = side > 0 ? fHi : fLo;
      out.push({ side: side > 0 ? 'bull' : 'bear', pole_from: day(B[e - p.poleMax].t), pole_top: r2(top), pole_pct: r1(pole * 100), flag_from: day(B[s].t), bars: m,
        trigger: r2(trig), target: r2(trig + side * height), stop: r2(side > 0 ? fLo : fHi) });
      break;
    }
  }
  return out;
}

function summarise(list, key, baseKey) {
  const done = list.filter((x) => x[key] != null);
  const rate = done.length ? done.filter((x) => x[key] === 1).length / done.length : null;
  const base = done.length ? done.reduce((a, x) => a + (x[baseKey] || 0), 0) / done.length : null;
  return { n: done.length, rate: rate == null ? null : Math.round(rate * 100), base: base == null ? null : Math.round(base * 100), edge: rate == null ? null : Math.round((rate - base) * 100) };
}

function analyse(B, tf, halfT, scale = 1, over = {}) {
  const p = { ...P[tf], tol: P[tf].tol * scale, move: P[tf].move * scale, pole: P[tf].pole * scale, near: Math.min(60, (tf === 'daily' ? 20 : 30) * scale), ...over }, cache = new Map(), pv = pivots(B, p.k);
  const L = [...lines(B, pv.lo, 1, p), ...lines(B, pv.hi, -1, p)];
  const T = [], K = [];
  for (const x of L) { const ev = follow(B, x, p, cache); x.ev = ev; ev.touches.forEach((t) => T.push({ ...t, side: x.side })); if (ev.brk) K.push({ ...ev.brk, side: x.side }); }
  const F = flags(B, p, cache);
  const split = (arr, f) => ({ all: f(arr), early: f(arr.filter((x) => B[x.i].t < halfT)), late: f(arr.filter((x) => B[x.i].t >= halfT)) });
  const rec = {
    support_hold: split(T.filter((x) => x.side > 0), (a) => summarise(a, 'held', 'base')),
    resistance_hold: split(T.filter((x) => x.side < 0), (a) => summarise(a, 'held', 'base')),
    support_break: split(K.filter((x) => x.side > 0), (a) => summarise(a, 'real', 'base')),
    resistance_break: split(K.filter((x) => x.side < 0), (a) => summarise(a, 'real', 'base')),
    bull_flag: split(F.filter((x) => x.side > 0).map((x) => ({ ...x, base: x.baseRate })), (a) => summarise(a, 'res', 'base')),
    bear_flag: split(F.filter((x) => x.side < 0).map((x) => ({ ...x, base: x.baseRate })), (a) => summarise(a, 'res', 'base')),
    lines: L.length,
  };
  // live lines: formed, not broken, still young enough
  const n = B.length, last = B[n - 1];
  const live = L.filter((x) => !x.ev.brk && n - 1 - x.i1 <= p.live && x.known < n).map((x) => {
    const v = x.at(n - 1), vNext = x.at(n);
    return { kind: x.side > 0 ? 'support' : 'resistance', from: day(B[x.i1].t), p2: day(B[x.i2].t), p3: day(B[x.i3].t), touches: x.touches + x.ev.touches.length,
      pts: (() => { const cs = n - CH, i0 = Math.max(x.i1, cs); return [[i0 - cs, r2(x.at(i0))], [n - 1 - cs + EXT, r2(x.at(n - 1 + EXT))]]; })(), now: r2(v), next: r2(vNext), pct: r1((v / last.c - 1) * 100),
      slope_month: r1(((x.at(n - 1 + (tf === 'daily' ? 21 : 4.33)) / v) - 1) * 100), zone: [r2(v * (1 - p.tol)), r2(v * (1 + p.tol))] };
  }).filter((x) => x.kind === 'support' ? x.now < last.c * (1 + p.tol) : x.now > last.c * (1 - p.tol))
    .filter((x) => x.now > 0 && Math.abs(x.pct) <= p.near)   // near enough to matter (a steep old line can sit far away)
    .sort((a, b) => Math.abs(a.pct) - Math.abs(b.pct));
  // when nothing is near: why (owner, 3 Dec 2026: "for some assets you didn't draw any trend line")
  const allLive = L.filter((x) => !x.ev.brk && n - 1 - x.i1 <= p.live && x.known < n && x.at(n - 1) > 0);
  const recentBreaks = L.filter((x) => x.ev.brk && n - 1 - x.ev.brk.i <= (tf === 'daily' ? 120 : 26)).length;
  const farthest = allLive.map((x) => ({ kind: x.side > 0 ? 'support' : 'resistance', pct: r1((x.at(n - 1) / last.c - 1) * 100) }))
    .filter((x) => Math.abs(x.pct) > p.near).sort((a, b) => Math.abs(a.pct) - Math.abs(b.pct));
  const none = { recent_breaks: recentBreaks, recent_window: tf === 'daily' ? '6 months' : '6 months', far: farthest.slice(0, 2), near: p.near };
  const liveNear = [...live.filter((x) => x.kind === 'support').slice(0, 3), ...live.filter((x) => x.kind === 'resistance').slice(0, 3)].sort((a, b) => Math.abs(a.pct) - Math.abs(b.pct));
  const recentFlags = F.slice().sort((a, b) => b.i - a.i).slice(0, 6).map((x) => ({ side: x.side > 0 ? 'bull' : 'bear', day: day(B[x.i].t), close: r2(B[x.i].c), target: r2(x.target), stop: r2(x.stop),
    result: x.res == null ? 'open' : x.res ? 'target hit' : 'stopped' }));
  return { tf, params: p, record: rec, live: liveNear, none, forming: formingFlags(B, p), recent_flags: recentFlags,
    chart: B.slice(-CH).map((b) => [day(b.t), r2(b.c), r2(b.h), r2(b.l)]), ext: EXT };
}

/* scale (config "trend_scale", default 1 = CBA): the stock's weekly volatility / CBA's; multiplies the margin, the target and
   the flag pole, so a volatile stock is judged on moves of its own size. over = test overrides (robustness checks). */
function trend(D, W, scale = 1, over = {}) {
  const halfT = D[Math.floor(D.length / 2)].t;
  return { first: day(D[0].t), scale, daily: analyse(D, 'daily', halfT, scale, over.daily || {}), weekly: analyse(W, 'weekly', halfT, scale, over.weekly || {}), half: day(halfT), last_day: day(D[D.length - 1].t), last_week: day(W[W.length - 1].t), close: r2(D[D.length - 1].c) };
}
/* trend() plus the robustness check (template Part B 3): the record re-run with pivots 3/8 days (2/5 weeks), margins x0.5
   and x2, targets x0.6 and x1.6. Each record gets `signs` (the edge's sign in each variant) so a verdict only stands if it
   keeps its direction in all of them. */
function trendRobust(D, W, scale = 1) {
  const T = trend(D, W, scale);
  const V = [{ daily: { k: 3 }, weekly: { k: 2 } }, { daily: { k: 8 }, weekly: { k: 5 } }]
    .concat([0.5, 2].map((m) => ({ daily: { tol: P.daily.tol * scale * m }, weekly: { tol: P.weekly.tol * scale * m } })))
    .concat([0.6, 1.6].map((m) => ({ daily: { move: P.daily.move * scale * m }, weekly: { move: P.weekly.move * scale * m } })))
    .map((o) => trend(D, W, scale, o));
  for (const tf of ['daily', 'weekly']) for (const k of Object.keys(T[tf].record)) {
    if (k === 'lines') continue;
    T[tf].record[k].signs = V.map((t) => { const a = t[tf].record[k].all; return a.n ? Math.sign(a.edge) : 0; });
  }
  T.robust = 'pivots 3/8 days (2/5 weeks), margins x0.5 / x2, targets x0.6 / x1.6';
  return T;
}
module.exports = { trend, trendRobust, P };
