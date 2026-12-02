/* Applies a fixed list of text edits to an original file. Every edit must match exactly `n` times (default 1); otherwise the
   build stops, so an original that changed upstream can never be patched silently in the wrong place. */
'use strict';
module.exports = function patch(src, edits, label) {
  let out = src;
  edits.forEach(([find, repl, n = 1], i) => {
    const parts = out.split(find);
    if (parts.length - 1 !== n) throw new Error(`${label}: edit ${i + 1} expected ${n} match(es), found ${parts.length - 1}: ${JSON.stringify(find.slice(0, 80))}`);
    out = parts.join(typeof repl === 'function' ? repl() : repl);
  });
  return out;
};
