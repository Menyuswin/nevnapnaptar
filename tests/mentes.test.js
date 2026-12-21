const test = require('node:test');
const assert = require('node:assert');
const M = require('../mentes.js');
const K = require('../kalendarium-core.js');
const empty = { followed: [], notes: {}, done: {}, email: '', dates: [] };

test('oda-vissza: a mentett adat visszaáll', () => {
  const data = { followed: ['Anna'], notes: { Anna: 'anyu' }, done: { 'Anna|2026-07-26': 1 }, email: 'a@example.com', dates: [{ id: 'a1', tipus: 'egyeb', nev: 'Pali', ho: 1, nap: 2 }] };
  assert.deepStrictEqual(M.merge(empty, M.build(data), K.UNIQUE_NAMES), { ...data, added: 1 });
});

test('hozzáad, a meglévő megjegyzést nem írja felül, ismeretlen nevet kihagy', () => {
  const file = M.build({ followed: ['Anna', 'Zoltán', 'Nincsilyen'], notes: { Anna: 'régi', Nincsilyen: 'x' }, done: {}, email: 'b@example.com' });
  const got = M.merge({ followed: ['Anna'], notes: { Anna: 'új' }, done: {}, email: 'a@example.com' }, file, K.UNIQUE_NAMES);
  assert.deepStrictEqual(got, { followed: ['Anna', 'Zoltán'], notes: { Anna: 'új' }, done: {}, email: 'a@example.com', dates: [], added: 1 });
});

test('idegen vagy hibás fájlra kivételt dob', () => {
  assert.throws(() => M.merge(empty, '{"followed":[]}', K.UNIQUE_NAMES));
  assert.throws(() => M.merge(empty, 'nem json', K.UNIQUE_NAMES));
});
