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

  // Ismertebb becenevek. Ahol több teljes név is szóba jön, a felhasználó választ (nincs előre bejelölve).
  var NICKS = {};
  ('Laci:László|Laca:László|Pisti:István|Pista:István|Isti:István|Józsi:József|Jóska:József|Jocó:József|Jani:János|Jancsi:János|' +
   'Zoli:Zoltán|Zolika:Zoltán|Sanyi:Sándor|Gabi:Gábor,Gabriella|Feri:Ferenc|Ati:Attila|Peti:Péter|Tomi:Tamás|Zsolti:Zsolt|Tibi:Tibor|' +
   'Bandi:András|Andris:András|Csabi:Csaba|Imi:Imre|Lali:Lajos|Lajcsi:Lajos|Gyuri:György|Gyurka:György|Balu:Balázs|Gyuszi:Gyula|Misi:Mihály|' +
   'Miska:Mihály|Karcsi:Károly|Robi:Róbert|Dani:Dániel|Krisz:Krisztián,Krisztina|Miki:Miklós|Norbi:Norbert|Bencus:Bence|Matyi:Mátyás,Máté|Pali:Pál|' +
   'Szabi:Szabolcs|Rolcsi:Roland|Tóni:Antal|Ricsi:Richárd|Levi:Levente|Geri:Gergely,Gergő|Ákoska:Ákos|Viki:Viktor,Viktória|Árpi:Árpád|Marci:Márton,Marcell|' +
   'Szili:Szilárd,Szilvia|Endi:Endre|Bandika:András|Gyusza:Gyula|Vili:Vilmos|Frici:Frigyes|Guszti:Gusztáv|Gazsi:Gáspár|' +
   'Marika:Mária|Mari:Mária|Marcsi:Mária|Manci:Mária,Margit|Erzsi:Erzsébet|Bözsi:Erzsébet|Zsóka:Erzsébet|Kati:Katalin|Katica:Katalin|Évi:Éva|Évike:Éva|' +
   'Ili:Ilona|Ica:Ilona|Ilcsi:Ilona|Panni:Anna|Anni:Anna|Zsuzsi:Zsuzsanna|Zsuzsa:Zsuzsanna|Margó:Margit|Juci:Judit|Jutka:Judit|Ági:Ágnes|Julcsi:Julianna|' +
   'Juli:Julianna,Júlia|Andi:Andrea|Ildi:Ildikó|Kriszta:Krisztina|Eszti:Eszter|Magdi:Magdolna|Moni:Mónika|Editke:Edit|Szilvi:Szilvia|' +
   'Márti:Márta|Rózsi:Rózsa,Rozália|Klári:Klára|Timi:Tímea|Piri:Piroska|Vera:Veronika|Vero:Veronika|Niki:Nikolett,Nikoletta|Tündi:Tünde|' +
   'Bea:Beáta|Dorka:Dóra,Dorottya|Zsófi:Zsófia|Bogi:Boglárka|Orsi:Orsolya|Hajni:Hajnalka|Adri:Adrienn|Heni:Henrietta|Vivi:Vivien|Noncsi:Noémi|Reni:Renáta|Lili:Liliána,Lilla')
    .split('|').forEach(function (pair) {
      var p = pair.split(':');
      NICKS[p[0].toLocaleLowerCase('hu')] = p[1].split(',');
    });

  // Az utónév a naptárból; ha nincs külön utónév-mező, a magyar névsorrend szerint az első szót (vezetéknév) utoljára nézzük.
  function firstNames(contact, known, isMain) {
    var words = String(contact.given || '').split(/[\s,()]+/).filter(Boolean);
    if (!words.length) {
      words = String(contact.full || '').split(/[\s,()]+/).filter(Boolean);
      if (words.length > 1) words = words.slice(1).concat(words[0]);
    }
    for (var i = 0; i < words.length; i++) {
      var word = words[i].normalize('NFC').toLocaleLowerCase('hu');
      var hit = known.get(word);
      // a főnévnap az első; a becenév megelőzi a naptár ritka, mellékes neveit
      if (hit && isMain(hit)) return [hit];
      var full = (NICKS[word] || []).map(function (n) { return known.get(n.toLocaleLowerCase('hu')); }).filter(Boolean);
      if (full.length) return full;
      if (hit) return [hit];
    }
    return [];
  }

  // [{ name: keresztnév, people: [teljes nevek], sure: egyértelmű-e }], magyar ábécérendben
  function match(contacts, names, isMain) {
    isMain = isMain || function () { return true; };
    var known = new Map(names.map(function (n) { return [n.toLocaleLowerCase('hu'), n]; }));
    var found = new Map();
    contacts.forEach(function (c) {
      var hits = firstNames(c, known, isMain);
      hits.forEach(function (name) {
        if (!found.has(name)) found.set(name, { people: [], sure: false });
        var f = found.get(name);
        if (hits.length === 1) f.sure = true;
        if (f.people.indexOf(c.full) === -1) f.people.push(c.full);
      });
    });
    return Array.from(found.keys()).sort(function (a, b) { return a.localeCompare(b, 'hu'); })
      .map(function (n) { return { name: n, people: found.get(n).people, sure: found.get(n).sure }; });
  }

  var api = { parseVcf: parseVcf, match: match, firstNames: firstNames };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KalendariumNevjegyek = api;
})(this);
