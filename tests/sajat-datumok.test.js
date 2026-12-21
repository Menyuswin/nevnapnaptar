const test = require('node:test');
const assert = require('node:assert');
const D = require('../sajat-datumok.js');
const anna = { id: 'a1', tipus: 'szuletesnap', nev: 'Anna', ho: 3, nap: 5, ev: 1990 };

test('ellenőrzés: hibás adat kiesik, a szöveg rövidül', () => {
  assert.deepStrictEqual(D.clean(anna), anna);
  assert.strictEqual(D.clean({ ...anna, nev: '  ' }), null);
  assert.strictEqual(D.clean({ ...anna, ho: 4, nap: 31 }), null);
  assert.strictEqual(D.clean({ ...anna, tipus: 'más' }), null);
  assert.strictEqual(D.clean({ ...anna, id: 'x|y' }), null);
  assert.strictEqual(D.clean({ ...anna, ho: 2, nap: 29, ev: 2001 }), null);
  assert.strictEqual(D.clean({ ...anna, nev: 'x'.repeat(60) }).nev.length, 40);
});

test('következő alkalom és hányadik', () => {
  assert.deepStrictEqual(D.next(anna, { year: 2026, month: 3, day: 5 }), { year: 2026, month: 3, day: 5, diff: 0 });
  assert.deepStrictEqual(D.next(anna, { year: 2026, month: 3, day: 6 }), { year: 2027, month: 3, day: 5, diff: 364 });
  assert.strictEqual(D.nth(anna, 2027), 37);
  assert.strictEqual(D.nth({ ...anna, ev: undefined }, 2027), 0);
});

test('február 29. nem szökőévben 28-án', () => {
  const x = { ...anna, ho: 2, nap: 29, ev: 2000 };
  assert.ok(D.matches(x, 2027, 2, 28));
  assert.ok(D.matches(x, 2028, 2, 29));
  assert.ok(!D.matches(x, 2028, 2, 28));
});

test('összefésülés: ismétlődés és hibás tétel kimarad', () => {
  const got = D.merge([anna], [anna, { ...anna, id: 'a2' }, { ...anna, id: 'a3', nev: 'Béla' }, { id: 'a4' }]);
  assert.deepStrictEqual(got.map((x) => x.id), ['a1', 'a3']);
});
