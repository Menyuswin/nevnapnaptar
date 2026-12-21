// Névjegyek → követendő keresztnevek. Minden a készüléken történik, semmi nem megy a hálózatra.
(function (root) {
  "use strict";

  // vCard-sorok: a folytatósorok (szóközzel/tabbal kezdődő, illetve QP "=" végű) összefűzve
  function lines(text) {
    var out = [];
    String(text).replace(/\r\n?/g, '\n').split('\n').forEach(function (l) {
      var last = out.length - 1;
      if (last >= 0 && /^[ \t]/.test(l)) out[last] += l.slice(1);
      else if (last >= 0 && /ENCODING=QUOTED-PRINTABLE/i.test(out[last]) && /=$/.test(out[last])) out[last] = out[last].slice(0, -1) + l;
      else out.push(l);
    });
    return out;
  }
  function decodeQp(v) {
    var bytes = v.replace(/=([0-9A-F]{2})|[^=]|=/gi, function (all, hex) {
      return hex ? '%' + hex : encodeURIComponent(all);
    });
    try { return decodeURIComponent(bytes); } catch (e) { return v; }
  }
  // [{ full: megjelenítendő név, given: utónevek vagy '' }]
  function parseVcf(text) {
    var cards = [], card = null;
    lines(text).forEach(function (l) {
      if (/^BEGIN:VCARD/i.test(l)) { card = { fn: '', n: [] }; return; }
      if (!card) return;
      if (/^END:VCARD/i.test(l)) {
        var given = [card.n[1], card.n[2]].filter(Boolean).join(' ');
        var full = card.fn || [card.n[0], given].filter(Boolean).join(' ');
        if (full) cards.push({ full: full, given: given });
        card = null; return;
      }
      var m = /^(?:[A-Za-z0-9-]+\.)?(FN|N)((?:;[^:]*)?):(.*)$/i.exec(l);
      if (!m) return;
      var value = /QUOTED-PRINTABLE/i.test(m[2]) ? decodeQp(m[3]) : m[3];
      var parts = value.split(/(?<!\\);/).map(function (p) { return p.replace(/\\([,;\\])/g, '$1').trim(); });
      if (m[1].toUpperCase() === 'FN') card.fn = parts.join(';'); else card.n = parts;
    });
    return cards;
  }

  // Az utónév a naptárból; ha nincs külön utónév-mező, a magyar névsorrend szerint az első szót (vezetéknév) utoljára nézzük.
  function firstName(contact, known) {
    var words = String(contact.given || '').split(/[\s,()]+/).filter(Boolean);
    if (!words.length) {
      words = String(contact.full || '').split(/[\s,()]+/).filter(Boolean);
      if (words.length > 1) words = words.slice(1).concat(words[0]);
    }
    for (var i = 0; i < words.length; i++) {
      var hit = known.get(words[i].normalize('NFC').toLocaleLowerCase('hu'));
      if (hit) return hit;
    }
    return null;
  }

  // [{ name: keresztnév, people: [teljes nevek] }], magyar ábécérendben
  function match(contacts, names) {
    var known = new Map(names.map(function (n) { return [n.toLocaleLowerCase('hu'), n]; }));
    var found = new Map();
    contacts.forEach(function (c) {
      var name = firstName(c, known);
      if (!name) return;
      if (!found.has(name)) found.set(name, []);
      if (found.get(name).indexOf(c.full) === -1) found.get(name).push(c.full);
    });
    return Array.from(found.keys()).sort(function (a, b) { return a.localeCompare(b, 'hu'); })
      .map(function (n) { return { name: n, people: found.get(n) }; });
  }

  var api = { parseVcf: parseVcf, match: match };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KalendariumNevjegyek = api;
})(this);
