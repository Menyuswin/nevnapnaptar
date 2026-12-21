const test = require('node:test');
const assert = require('node:assert');
const G = require('../nevnem.js');
const K = require('../kalendarium-core.js');

test('minden fő névnek ismert a neme', () => {
  assert.deepStrictEqual(K.UNIQUE_NAMES.filter((n) => K.isMainName(n) && !G.nem(n)), []);
});

test('férfi, női, ismeretlen', () => {
  assert.strictEqual(G.nem('Zoltán'), 'ferfi');
  assert.strictEqual(G.nem('Anna'), 'noi');
  assert.strictEqual(G.nem('Garfield'), '');
});
