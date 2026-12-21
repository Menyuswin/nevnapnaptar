const test = require('node:test');
const assert = require('node:assert');
const U = require('../uzenet.js');

test('részeshatározó: magánhangzó-illeszkedés', () => {
  const ok = { Zoltán: 'nak', Anna: 'nak', Béla: 'nak', Ildikó: 'nak', Gyula: 'nak', Mihály: 'nak', Judit: 'nak', Mari: 'nak',
    Péter: 'nek', Ágnes: 'nek', Imre: 'nek', Dezső: 'nek', Edit: 'nek', Ervin: 'nek', Tibi: 'nek', Dániel: 'nek', Eszter: 'nek' };
  for (const [n, s] of Object.entries(ok)) assert.strictEqual(U.dativ(n), n + s, n);
});

test('több szavas névnél az utolsó szó dönt, a név egészében marad', () => {
  assert.strictEqual(U.dativ('Kovács Anna'), 'Kovács Annanak');
  assert.strictEqual(U.dativ('Anna-Mária'), 'Anna-Máriának'.replace('Máriának', 'Márianak'));
});

test('behelyettesítés', () => {
  assert.strictEqual(U.fill('Kedves {nev}! Szeretettel {nevnak}.', 'Péter'), 'Kedves Péter! Szeretettel Péternek.');
});

test('választás: körbejár, hiányzó csoportra üres', () => {
  const lib = { nevnap: { csalad: { meghitt: ['a {nev}', 'b {nev}'] } } };
  assert.strictEqual(U.pick(lib, 'nevnap', 'csalad', 'meghitt', 0, 'Anna'), 'a Anna');
  assert.strictEqual(U.pick(lib, 'nevnap', 'csalad', 'meghitt', 3, 'Anna'), 'b Anna');
  assert.strictEqual(U.pick(lib, 'nevnap', 'barat', 'meghitt', 0, 'Anna'), '');
  assert.ok(U.has(lib, 'nevnap') && !U.has(lib, 'egyeb'));
});
