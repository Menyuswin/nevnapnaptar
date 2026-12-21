const test = require('node:test');
const assert = require('node:assert');
const N = require('../nevjegyek.js');
const K = require('../kalendarium-core.js');

test('iPhone-féle vCard 3.0: az utónév számít, nem a vezetéknév', () => {
  const vcf = 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Péter;Anna;;;\r\nFN:Péter Anna\r\nEND:VCARD\r\n';
  assert.deepStrictEqual(N.match(N.parseVcf(vcf), K.UNIQUE_NAMES), [{ name: 'Anna', people: ['Péter Anna'] }]);
});

test('Android-féle vCard 2.1, quoted-printable és sortörés', () => {
  const vcf = 'BEGIN:VCARD\nVERSION:2.1\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Kov=C3=A1cs;Zolt=\n=C3=A1n;;;\nEND:VCARD\n';
  assert.deepStrictEqual(N.match(N.parseVcf(vcf), K.UNIQUE_NAMES).map((x) => x.name), ['Zoltán']);
});

test('névválasztóból érkező teljes név: magyar és nyugati sorrend, ismeretlen kimarad', () => {
  const got = N.match([{ full: 'Nagy László' }, { full: 'Éva Szabó' }, { full: 'Pizzafutár' }, { full: 'Kis László' }], K.UNIQUE_NAMES);
  assert.deepStrictEqual(got, [{ name: 'Éva', people: ['Éva Szabó'] }, { name: 'László', people: ['Nagy László', 'Kis László'] }]);
});
