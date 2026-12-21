// Saját dátumok (születésnap, évforduló, egyéb): tiszta logika, DOM és hálózat nélkül.
(function (root) {
  "use strict";
  var TYPES = ['szuletesnap', 'evfordulo', 'egyeb'];
  var MAX_DAY = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  function leap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function text(v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; }

  // Ellenőrzött másolat, hibás adatnál null.
  function clean(x) {
    if (!x || typeof x !== 'object') return null;
    var nev = text(x.nev, 40), ho = Number(x.ho), nap = Number(x.nap);
    if (!nev || TYPES.indexOf(x.tipus) === -1 || !/^[A-Za-z0-9_-]{1,40}$/.test(x.id)) return null;
    if (!Number.isInteger(ho) || !Number.isInteger(nap) || ho < 1 || ho > 12 || nap < 1 || nap > MAX_DAY[ho - 1]) return null;
    var out = { id: x.id, tipus: x.tipus, nev: nev, ho: ho, nap: nap };
    if (x.ev !== undefined && x.ev !== null && x.ev !== '') {
      var ev = Number(x.ev);
      if (!Number.isInteger(ev) || ev < 1900 || ev > 2100 || (ho === 2 && nap === 29 && !leap(ev))) return null;
      out.ev = ev;
    }
    var note = text(x.megjegyzes, 80);
    if (note) out.megjegyzes = note;
    return out;
  }
  function cleanList(list) { return (Array.isArray(list) ? list : []).map(clean).filter(Boolean); }

  // Február 29. nem szökőévben február 28-ra esik.
  function dayIn(item, year) {
    return { year: year, month: item.ho, day: item.ho === 2 && item.nap === 29 && !leap(year) ? 28 : item.nap };
  }
  function matches(item, y, m, d) {
    var x = dayIn(item, y);
    return x.month === m && x.day === d && !(item.ev && y < item.ev);
  }
  function utc(o) { return Date.UTC(o.year, o.month - 1, o.day); }
  function next(item, today) {
    var year = Math.max(today.year, item.ev || 0), x = dayIn(item, year);
    if (utc(x) < utc(today)) x = dayIn(item, year + 1);
    x.diff = Math.round((utc(x) - utc(today)) / 864e5);
    return x;
  }
  // hányadik alkalom; évszám nélkül vagy a kezdő évben 0
  function nth(item, year) { return item.ev && year > item.ev ? year - item.ev : 0; }

  // Hozzáad: a meglévőt nem írja felül, az azonos azonosítójú vagy tartalmú tételt kihagyja.
  function merge(current, incoming) {
    var key = function (x) { return [x.tipus, x.nev.toLowerCase(), x.ho, x.nap].join('|'); };
    var out = current.slice(), ids = new Set(out.map(function (x) { return x.id; })), keys = new Set(out.map(key));
    cleanList(incoming).forEach(function (x) {
      if (ids.has(x.id) || keys.has(key(x))) return;
      out.push(x); ids.add(x.id); keys.add(key(x));
    });
    return out;
  }

  var api = { TYPES: TYPES, clean: clean, cleanList: cleanList, dayIn: dayIn, matches: matches, next: next, nth: nth, merge: merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KalendariumDatumok = api;
})(this);
