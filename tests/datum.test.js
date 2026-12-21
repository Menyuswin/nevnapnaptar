// Futtatás: node --test tests/*.test.js   (függőség nélkül, Node 18+)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../kalendarium-core.js');

const iso = (d) => d.getFullYear() + '-' + K.pad2(d.getMonth() + 1) + '-' + K.pad2(d.getDate());

test('húsvétvasárnap ismert évekre', () => {
  assert.equal(iso(K.easterSunday(2024)), '2024-03-31');
  assert.equal(iso(K.easterSunday(2025)), '2025-04-20');
  assert.equal(iso(K.easterSunday(2026)), '2026-04-05');
  assert.equal(iso(K.easterSunday(2027)), '2027-03-28');
  assert.equal(iso(K.easterSunday(2028)), '2028-04-16');
  assert.equal(iso(K.easterSunday(2038)), '2038-04-25');
});

test('mozgó ünnepek a húsvéthoz igazodnak', () => {
  const labels = (y, m, d) => K.getHolidays(y, m, d).map((h) => h.label);
  assert.ok(labels(2026, 4, 3).includes('Nagypéntek'));
  assert.ok(labels(2026, 5, 25).includes('Pünkösdhétfő'));
  assert.ok(labels(2026, 2, 18).includes('Hamvazószerda'));
  // Karácsony összevonva: egy címke két típussal
  const xmas = K.getHolidays(2026, 12, 25).find((h) => h.label === 'Karácsony');
  assert.deepEqual(xmas.types.sort(), ['cat', 'nat']);
});

test('szökőév szabálya', () => {
  assert.equal(K.isLeap(2028), true);
  assert.equal(K.isLeap(2100), false);
  assert.equal(K.isLeap(2000), true);
  assert.equal(K.isLeap(2027), false);
});

test('közös évben február 24–28. változatlan, 29. nincs', () => {
  assert.deepEqual(K.getNames(2027, 2, 23), ['Alfréd']);
  assert.deepEqual(K.getNames(2027, 2, 24), ['Mátyás']);
  assert.deepEqual(K.getNames(2027, 2, 28), ['Elemér']);
});

test('szökőévben február 24. szökőnap, 25–29. eltolva', () => {
  assert.deepEqual(K.getNames(2028, 2, 23), ['Alfréd']);
  assert.deepEqual(K.getNames(2028, 2, 24), []);
  assert.equal(K.isLeapDay(2028, 2, 24), true);
  assert.equal(K.isLeapDay(2027, 2, 24), false);
  assert.deepEqual(K.getNames(2028, 2, 25), ['Mátyás']);
  assert.deepEqual(K.getNames(2028, 2, 26), ['Géza']);
  assert.deepEqual(K.getNames(2028, 2, 27), ['Edina']);
  assert.deepEqual(K.getNames(2028, 2, 28), ['Ákos', 'Bátor']);
  assert.deepEqual(K.getNames(2028, 2, 29), ['Elemér']);
  assert.deepEqual(K.getNames(2028, 3, 1), ['Albin']);
});

test('következő előfordulás: szökőév és évváltás', () => {
  const o = K.nextOccurrence('Mátyás', { year: 2027, month: 12, day: 1 });
  assert.deepEqual([o.year, o.month, o.day], [2028, 2, 25]);
  const e = K.nextOccurrence('Elemér', { year: 2028, month: 2, day: 28 });
  assert.deepEqual([e.year, e.month, e.day, e.diff], [2028, 2, 29, 1]);
  const e2 = K.nextOccurrence('Elemér', { year: 2028, month: 3, day: 1 });
  assert.deepEqual([e2.year, e2.month, e2.day], [2029, 2, 28]);
  const z = K.nextOccurrence('Zoltán', { year: 2026, month: 3, day: 8 });
  assert.equal(z.diff, 0);
  // Mátyás 2028. február 24-én már nincs: a 25-i a következő
  const m24 = K.nextOccurrence('Mátyás', { year: 2028, month: 2, day: 24 });
  assert.deepEqual([m24.month, m24.day, m24.diff], [2, 25, 1]);
});

test('egy név összes névnapja, legközelebbi elöl', () => {
  const all = K.occurrences('Mária', { year: 2026, month: 12, day: 10 }).filter((o) => o.main);
  assert.equal(all.length, 4);
  assert.deepEqual([all[0].month, all[0].day], [8, 15]);
  const istvan = K.occurrences('István', { year: 2026, month: 12, day: 10 }).filter((o) => o.main);
  assert.deepEqual(istvan.map((o) => o.month + '-' + o.day), ['12-26', '8-20']);
});

test('névkeresés: pontos, előtag, több találat', () => {
  assert.deepEqual(K.findNames('maria'), ['Mária']);
  assert.ok(K.findNames('Zs').length > 1);
  assert.deepEqual(K.findNames('xyzq'), []);
});

test('dátumkeresés', () => {
  const p = (q) => { const r = K.parseDateQuery(q); return r && [r.year, r.month, r.day]; };
  assert.deepEqual(p('márc 8'), [null, 3, 8]);
  assert.deepEqual(p('március 8.'), [null, 3, 8]);
  assert.deepEqual(p('Márc. 8'), [null, 3, 8]);
  assert.deepEqual(p('03.08'), [null, 3, 8]);
  assert.deepEqual(p('3.8.'), [null, 3, 8]);
  assert.deepEqual(p('2027-03-08'), [2027, 3, 8]);
  assert.deepEqual(p('febr 29'), [null, 2, 29]);
  assert.equal(p('2027-02-29'), null);
  assert.equal(p('13.01'), null);
  assert.equal(p('Mária'), null);
  const n = K.nextDate(2, 29, { year: 2026, month: 12, day: 10 });
  assert.deepEqual([n.year, n.month, n.day], [2028, 2, 29]);
});

test('ics: escape és sorhajtás 75 oktetnél', () => {
  assert.equal(K.icsEscape('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  const long = 'SUMMARY:' + 'árvíztűrő tükörfúrógép '.repeat(10);
  const folded = K.icsFold(long);
  const lines = folded.split('\r\n');
  assert.ok(lines.length > 1);
  lines.forEach((l, i) => {
    assert.ok(Buffer.byteLength(l, 'utf8') <= 75, 'túl hosszú sor: ' + i);
    if (i > 0) assert.equal(l[0], ' ');
  });
  assert.equal(lines.map((l, i) => (i ? l.slice(1) : l)).join(''), long);
});

function parseEvents(ics){
  return ics.replace(/\r\n /g, '').split('BEGIN:VEVENT').slice(1).map((b) => {
    const ev = {};
    b.split('\r\n').forEach((l) => { const i = l.indexOf(':'); if (i > 0 && !(l.slice(0, i) in ev)) ev[l.slice(0, i)] = l.slice(i + 1); });
    ev.alarms = (b.match(/BEGIN:VALARM/g) || []).length;
    return ev;
  });
}

test('ünnepexport: kötelező mezők, CRLF, egyedi UID', () => {
  const ics = K.buildHolidayIcs(2028, new Date(Date.UTC(2026, 11, 10, 8, 0, 0)));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'csak CRLF sorvég');
  const evs = parseEvents(ics);
  assert.ok(evs.length > 20);
  evs.forEach((e) => { assert.equal(e.DTSTAMP, '20261210T080000Z'); assert.ok(e.UID); assert.ok(e['DTSTART;VALUE=DATE']); });
  assert.equal(new Set(evs.map((e) => e.UID)).size, evs.length);
  ics.split('\r\n').forEach((l) => assert.ok(Buffer.byteLength(l, 'utf8') <= 75));
});

test('követett névnapok exportja: ismétlődés, szökőéves eltolás, emlékeztetők', () => {
  const ics = K.buildFollowedIcs(['Zoltán', 'Mátyás'], { now: new Date(Date.UTC(2026, 11, 10)), fromYear: 2026, years: 5, alarms: ['morning', 'evening'] });
  const evs = parseEvents(ics);
  const zoltan = evs.filter((e) => e.SUMMARY === 'Zoltán névnapja');
  assert.equal(zoltan.length, 2); // március 8. és június 23.
  zoltan.forEach((e) => { assert.equal(e.RRULE, 'FREQ=YEARLY'); assert.equal(e.alarms, 2); });
  const matyas = evs.filter((e) => e.SUMMARY === 'Mátyás névnapja');
  assert.equal(matyas.length, 5); // évenként külön
  assert.deepEqual(matyas.map((e) => e['DTSTART;VALUE=DATE']), ['20260224', '20270224', '20280225', '20290224', '20300224']);
  matyas.forEach((e) => assert.equal(e.RRULE, undefined));
  assert.equal(new Set(evs.map((e) => e.UID)).size, evs.length);
  // stabil UID: újragenerálva ugyanaz
  const again = parseEvents(K.buildFollowedIcs(['Zoltán', 'Mátyás'], { fromYear: 2026, years: 5 }));
  assert.deepEqual(again.map((e) => e.UID), evs.map((e) => e.UID));
  assert.ok(ics.includes('TRIGGER:PT9H') && ics.includes('TRIGGER:-PT6H'));
});

test('2026-os adatjavítások: szenteste, magyar vasárnapi ünnepek, pótolt nevek', () => {
  const C = require('../kalendarium-core.js');
  const labels = (y, m, d) => C.getHolidays(y, m, d).map(h => h.label);
  assert.ok(labels(2026, 12, 24).includes('Szenteste'));
  assert.ok(!labels(2025, 12, 24).includes('Szenteste'));
  assert.ok(labels(2026, 5, 17).includes('Urunk mennybemenetele'));
  assert.ok(labels(2026, 6, 7).includes('Úrnapja'));
  assert.ok(C.NAMEDAYS[3][16].includes('Patrik'));
  assert.ok(C.NAMEDAYS[3][18].includes('Bánk'));
  assert.ok(!C.NAMEDAYS[10][2].includes('Ida'));
});

test('követett névnap megjegyzése az .ics címében', () => {
  const C = require('../kalendarium-core.js');
  const ics = C.buildFollowedIcs(['Zoltán'], { fromYear: 2027, notes: { 'Zoltán': 'apu, a nagy' } });
  assert.ok(ics.replace(/\r\n /g, '').includes('SUMMARY:Zoltán névnapja (apu\\, a nagy)'));
});

test('service worker: a megjegyzés csak a követett névnapok sorába kerül', async () => {
  const src = require('node:fs').readFileSync(require.resolve('../sw.js'), 'utf8');
  const caches = { match: async () => ({ json: async () => ({ 'Mária': 'anyu' }) }) };
  const addNotes = new Function('self', 'caches', src + '; return addNotes;')({ addEventListener(){} }, caches);
  assert.equal(await addNotes('Ma van Mária, Adrienn névnapja.\nMai fő névnapok: Mária'),
    'Ma van Mária (anyu), Adrienn névnapja.\nMai fő névnapok: Mária');
});
