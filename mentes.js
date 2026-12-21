// Mentés és visszaállítás: a készüléken tárolt adatok egy JSON-fájlban. Tiszta logika, hálózat nélkül.
(function (root) {
  "use strict";
  var APP = 'kalendarium', VERSION = 1;
  var D = typeof require === 'function' ? require('./sajat-datumok.js') : root.KalendariumDatumok;

  function build(data, now) {
    return JSON.stringify({ app: APP, version: VERSION, saved: (now || new Date()).toISOString(),
      followed: data.followed, notes: data.notes, done: data.done, email: data.email || '', dates: data.dates || [] }, null, 2);
  }
  function plain(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

  // A meglévőhöz hozzáad, a készüléken lévő megjegyzést és címet nem írja felül. Hibás fájlnál kivétel.
  function merge(current, text, names) {
    var file = JSON.parse(text);
    if (!file || file.app !== APP || file.version !== VERSION || !Array.isArray(file.followed)) throw new Error('nem mentésfájl');
    var known = new Set(names);
    var out = { followed: current.followed.slice(), notes: Object.assign({}, current.notes),
      done: Object.assign({}, current.done), email: current.email || '', added: 0 };
    // régi mentésben nincs „dates”: akkor a meglévő dátumok maradnak
    out.dates = D.merge(current.dates || [], file.dates);
    var ids = new Set(out.dates.map(function (x) { return 'd:' + x.id; }));
    file.followed.forEach(function (n) {
      if (known.has(n) && out.followed.indexOf(n) === -1) { out.followed.push(n); out.added++; }
    });
    var notes = plain(file.notes);
    Object.keys(notes).forEach(function (n) {
      if (known.has(n) && !out.notes[n] && typeof notes[n] === 'string') out.notes[n] = notes[n].slice(0, 40);
    });
    Object.keys(plain(file.done)).forEach(function (k) {
      var p = k.split('|');
      if ((known.has(p[0]) || ids.has(p[0])) && /^\d{4}-\d{2}-\d{2}$/.test(p[1])) out.done[k] = 1;
    });
    if (!out.email && typeof file.email === 'string') out.email = file.email.slice(0, 254);
    return out;
  }

  var api = { build: build, merge: merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KalendariumMentes = api;
})(this);
