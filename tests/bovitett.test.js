// Bővített névlista és nemzeti emléknapok. Futtatás: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../kalendarium-core.js');
const EXT = require('../nevek-bovitett.js');

const DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

test('bővített lista: szerkezet, érvényes napok, nincs szemét', () => {
  assert.ok(K.hasExtendedNames);
  let pairs = 0;
  for (let m = 1; m <= 12; m++) {
    assert.equal(EXT.days[m].length, DIM[m - 1], 'napok száma, hónap ' + m);
    EXT.days[m].forEach((names, i) => {
      const main = K.NAMEDAYS[m][i];
      names.forEach((n) => {
        pairs++;
        assert.match(n, /^[A-ZÁÉÍÓÖŐÚÜŰ][a-záéíóöőúüűäëïçñ]+(-[A-ZÁÉÍÓÖŐÚÜŰ]?[a-záéíóöőúüűäëïçñ]+)?$/, n);
        assert.ok(!main.includes(n), 'fő név nem ismétlődhet: ' + n);
      });
      assert.equal(new Set(names).size, names.length);
    });
  }
  assert.ok(pairs > 5000, 'pár: ' + pairs);
  assert.ok(K.UNIQUE_NAMES.length > 2500, 'név: ' + K.UNIQUE_NAMES.length);
});

test('a fő nevek változatlanok, a bővítés külön réteg', () => {
  assert.deepEqual(K.getNames(2026, 3, 17), ['Gertrúd', 'Patrik']);
  assert.ok(K.getExtraNames(2026, 3, 17).length > 0);
  assert.ok(!K.getExtraNames(2026, 3, 17).includes('Gertrúd'));
});

test('bővített nevek a szökőévi eltolással', () => {
  // Jázmin február 24. (közös év) → 2028-ban 25.
  assert.ok(K.getExtraNames(2027, 2, 24).includes('Jázmin'));
  assert.deepEqual(K.getExtraNames(2028, 2, 24), []);
  assert.ok(K.getExtraNames(2028, 2, 25).includes('Jázmin'));
  const o = K.nextOccurrence('Jázmin', { year: 2028, month: 1, day: 1 });
  assert.deepEqual([o.month, o.day], [2, 25]);
});

test('kereső: bővített név, fő nap kiemelése, fő nevek előre', () => {
  assert.deepEqual(K.findNames('alpar'), ['Alpár']);
  // Zoltán fő napjai márc. 8. és jún. 23.; december 10-től a következő FŐ nap márc. 8.,
  // akkor is, ha előtte van mellékes Zoltán-nap
  const occ = K.occurrences('Zoltán', { year: 2026, month: 12, day: 10 });
  assert.ok(occ.length > 2);
  const z = K.nextOccurrence('Zoltán', { year: 2026, month: 12, day: 10 });
  assert.equal(z.main, true);
  assert.deepEqual([z.month, z.day], [3, 8]);
  // csak bővített név: a legközelebbi napja
  const a = K.nextOccurrence('Alpár', { year: 2026, month: 12, day: 10 });
  assert.deepEqual([a.year, a.month, a.day], [2027, 1, 1]);
  const pre = K.findNames('Zs');
  assert.ok(K.isMainName(pre[0]));
});

test('követés: saját napok (fő név: csak fő napok; csak bővített név: mind)', () => {
  assert.equal(K.isOwnNameDay('Zoltán', 2026, 3, 8), true);
  const minor = K.occurrences('Zoltán', { year: 2026, month: 1, day: 1 }).find((o) => !o.main);
  assert.equal(K.isOwnNameDay('Zoltán', minor.year, minor.month, minor.day), false);
  assert.equal(K.isOwnNameDay('Alpár', 2027, 1, 1), true);
  const ics = K.buildFollowedIcs(['Alpár', 'Jázmin'], { now: new Date(Date.UTC(2026, 11, 10)), fromYear: 2026, years: 3 });
  assert.ok(ics.includes('SUMMARY:Alpár névnapja'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20280225')); // Jázmin szökőévben
});

test('keresés gyors több ezer névvel', () => {
  const t = process.hrtime.bigint();
  for (let i = 0; i < 200; i++) { K.findNames('a'); K.findNames('zs'); K.findNames('ndor'); }
  const ms = Number(process.hrtime.bigint() - t) / 1e6 / 600;
  assert.ok(ms < 5, 'egy keresés átlagosan ' + ms.toFixed(2) + ' ms');
});

test('nemzeti emléknapok: típus, kezdő év, munkaszüneti napok változatlanok', () => {
  const mem = (y, m, d) => K.getHolidays(y, m, d).filter((h) => h.types.includes('mem')).map((h) => h.label);
  assert.deepEqual(mem(2026, 2, 25), ['A kommunista diktatúrák áldozatainak emléknapja']);
  assert.deepEqual(mem(2000, 2, 25), []);
  assert.deepEqual(mem(2026, 6, 4), ['A nemzeti összetartozás napja']);
  assert.deepEqual(mem(2009, 6, 4), []);
  assert.deepEqual(mem(2026, 7, 22), ['A nándorfehérvári diadal emléknapja']);
  assert.deepEqual(mem(2026, 10, 6), ['Nemzeti gyásznap (aradi vértanúk)']);
  assert.deepEqual(mem(2026, 11, 4), ['Nemzeti gyásznap (1956)']);
  assert.deepEqual(mem(2013, 11, 4), []);
  // Hősök napja: május utolsó vasárnapja
  assert.deepEqual(mem(2026, 5, 31), ['A magyar hősök emlékünnepe']);
  assert.deepEqual(mem(2026, 5, 24), []);
  assert.deepEqual(mem(2027, 5, 30), ['A magyar hősök emlékünnepe']);
  assert.deepEqual(mem(2028, 5, 28), ['A magyar hősök emlékünnepe']);
  // nem igazolt jelöltek nincsenek benne
  [[4, 16], [6, 16], [8, 23]].forEach(([m, d]) => assert.deepEqual(mem(2026, m, d), []));
  // márc. 15. és okt. 23. munkaszüneti marad
  assert.deepEqual(K.getHolidays(2026, 10, 23).map((h) => h.types), [['nat']]);
  assert.deepEqual(K.getHolidays(2026, 3, 15).map((h) => h.types), [['nat']]);
});

test('ünnepexport: emléknap leírása külön', () => {
  const ics = K.buildHolidayIcs(2026, new Date(Date.UTC(2026, 11, 10))).replace(/\r\n /g, '');
  const ev = (summary) => ics.split('BEGIN:VEVENT').find((b) => b.includes('SUMMARY:' + summary));
  assert.ok(ev('A nemzeti összetartozás napja').includes('DESCRIPTION:Nemzeti emléknap'));
  assert.ok(ev('Nemzeti gyásznap (1956)').includes('DESCRIPTION:Nemzeti emléknap'));
  assert.ok(ev('Nemzeti ünnep').includes('DESCRIPTION:Nemzeti ünnep\r\n'));
  assert.ok(!ev('Pünkösdhétfő').includes('emléknap'));
});
