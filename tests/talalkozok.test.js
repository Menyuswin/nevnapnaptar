const test = require('node:test');
const assert = require('node:assert');
const T = require('../talalkozok.js');

const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'UID:a1', 'SUMMARY:Ebéd', 'DTSTART;TZID=Europe/Budapest:20261223T120000', 'DTEND;TZID=Europe/Budapest:20261223T130000',
  'ORGANIZER;CN="Mányai Zoltán":mailto:ZOLI@example.com', 'ATTENDEE;CN="Kovács Anna":mailto:anna@example.com',
  'ATTENDEE;CN=Szoba 4;CUTYPE=ROOM:mailto:room4@example.com', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a2', 'SUMMARY:Heti megbeszélés\\, hosszú', 'DTSTART:20261222T080000Z', 'DTEND:20261222T083000Z',
  'RRULE:FREQ=WEEKLY;BYDAY=TU,TH;COUNT=6', 'EXDATE:20261224T080000Z', 'ORGANIZER;CN=Mányai Zoltán:mailto:zoli@example.com',
  'ATTENDEE;CN=Nagy Péter:mailto:peter@example.com', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a3', 'SUMMARY:Születésnap', 'DTSTART;VALUE=DATE:20261225', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a4', 'SUMMARY:Lemondva', 'STATUS:CANCELLED', 'DTSTART:20261223T100000Z', 'ATTENDEE;CN=Kis Éva:mailto:eva@example.com', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a5', 'SUMMARY:Kávé Béla', 'DTSTART:20261222T150000Z', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a6', 'SUMMARY:Hosszú összefűzött', 'DTSTART:20261224T100000Z',
  ' ', 'ATTENDEE;CN=Horváth', '  Ilona:mailto:ilona@example.com', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');

const names = { anna: 'Anna', péter: 'Péter', béla: 'Béla', ilona: 'Ilona' };
const opts = {
  nameOfPerson: (cn) => { const w = cn.split(/\s+/).reverse(); for (const x of w) if (names[x.toLowerCase()]) return names[x.toLowerCase()]; return ''; },
  nameInTitle: (w) => names[w.toLowerCase()] || '',
};
const now = Date.UTC(2026, 11, 22, 0, 0);

test('beolvasás: mezők, idézett név, összefűzött sor, szövegkarakterek', () => {
  const ev = T.parseIcs(ics);
  assert.strictEqual(ev.length, 6);
  assert.strictEqual(ev[0].attendees[0].cn, 'Mányai Zoltán');
  assert.strictEqual(ev[1].summary, 'Heti megbeszélés, hosszú');
  assert.ok(ev[2].start.allDay);
  assert.strictEqual(ev[5].attendees[0].cn, 'Horváth Ilona');
});

test('időzóna: budapesti dél = 11:00 UTC télen', () => {
  const [o] = T.occurrences(T.parseIcs(ics)[0], now, now + 14 * 864e5);
  assert.strictEqual(o.start, Date.UTC(2026, 11, 23, 11, 0));
  assert.strictEqual(o.end - o.start, 36e5);
});

test('ismétlődés: heti kedd-csütörtök, kivétel és darabszám', () => {
  const occ = T.occurrences(T.parseIcs(ics)[1], now, now + 14 * 864e5).map((o) => new Date(o.start).toISOString().slice(0, 10));
  // 22 kedd, 24 csütörtök (kivétel), 29 kedd, 31 csütörtök; a 14 napos ablak január 5-én éjfélkor véget ér
  assert.deepStrictEqual(occ, ['2026-12-22', '2026-12-29', '2026-12-31']);
  // a COUNT=6 a kivételes napot is számolja: az 5. és 6. alkalom (jan. 5., 7.) a későbbi ablakban jön
  const later = T.occurrences(T.parseIcs(ics)[1], now, now + 30 * 864e5).map((o) => new Date(o.start).toISOString().slice(0, 10));
  assert.deepStrictEqual(later, ['2026-12-22', '2026-12-29', '2026-12-31', '2027-01-05', '2027-01-07']);
});

test('találkozók: a tulajdonos, a szoba, a lemondott és a egész napos kimarad; a cím neve számít, ha nincs résztvevő', () => {
  const list = T.meetings(T.parseIcs(ics), now, opts);
  const key = list.map((m) => m.nev + '@' + new Date(m.start).toISOString().slice(0, 13));
  assert.ok(key.includes('Anna@2026-12-23T11'));
  assert.ok(key.includes('Péter@2026-12-22T08'));
  assert.ok(key.includes('Béla@2026-12-22T15'));
  assert.ok(!list.some((m) => m.cim === 'Lemondva' || m.cim === 'Születésnap'));
  assert.ok(!list.some((m) => m.nev === 'Zoltán'));
});

test('saját e-mail megadva kiszűri a tulajdonost', () => {
  const list = T.meetings(T.parseIcs(ics), now, { ...opts, nameOfPerson: (cn) => (/Zoltán/.test(cn) ? 'Zoltán' : opts.nameOfPerson(cn)), self: ['zoli@example.com'] });
  assert.ok(!list.some((m) => m.nev === 'Zoltán'));
});

test('hibás vagy üres bemenet nem dob kivételt', () => {
  assert.deepStrictEqual(T.parseIcs('semmi'), []);
  assert.strictEqual(T.meetings([], now, opts).length, 0);
});
