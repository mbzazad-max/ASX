/* Stocks: read-only stand-in for the claude.ai page database (same as the Stablecoin RSI dashboard's shim.js). The page reads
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
