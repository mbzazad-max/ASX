/* Every original this repo builds from (reference/*.original.*) must still match reference/SOURCE_SHA256SUMS: the code that
   does the analysis is copied from the other dashboards unchanged, and every change to it is a listed edit in tools/. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
module.exports = function check() {
  const dir = path.join(__dirname, '..', 'reference');
  const lines = fs.readFileSync(path.join(dir, 'SOURCE_SHA256SUMS'), 'utf8').trim().split('\n');
  for (const ln of lines) {
    const [sum, f] = ln.trim().split(/\s+/);
    const got = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex');
    if (got !== sum) throw new Error('reference/' + f + ' changed (sha256 ' + got + ', expected ' + sum + ')');
  }
  const same = (a, b) => fs.readFileSync(path.join(dir, a), 'utf8') === fs.readFileSync(path.join(__dirname, '..', 'build', b), 'utf8');
  if (!same('structure.original.js', 'structure.js') || !same('levels_core.original.js', 'levels_core.js')) throw new Error('build/structure.js or build/levels_core.js differs from its reference copy');
  return true;
};
if (require.main === module) { module.exports(); console.log('reference sources OK'); }
