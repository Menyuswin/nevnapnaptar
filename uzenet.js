// Üzenetíró segéd: az üzenettárból választ (alkalom, kapcsolat, hangnem), és behelyettesíti a nevet.
// Tiszta logika, DOM és hálózat nélkül. A tár az uzenetek.js-ben van (generált).
(function (root) {
  "use strict";
  var KAPCSOLAT = ['csalad', 'barat', 'kollega', 'tisztelt'];
  var HANGNEM = ['meghitt', 'vicces', 'unnepelyes', 'rovid'];

  // Részeshatározó (-nak/-nek) magánhangzó-illeszkedéssel; a névnek az utolsó szava dönt.
  function dativ(name) {
    var w = String(name).trim().split(/[\s-]+/).pop();
    var lower = w.toLowerCase();
    var vowels = lower.replace(/[^aáeéiíoóöőuúüű]/g, '');
    if (!vowels) return w;
    var last = vowels[vowels.length - 1];
    var back = /[aáoóuú]/.test(last);
    var front = /[eéöőüű]/.test(last);
    if (!back && !front) back = /[aáoóuú]/.test(vowels.slice(0, -1));
    return String(name).trim() + (back ? 'nak' : 'nek');
  }

  function fill(text, name) {
    var n = String(name).trim();
    return text.replace(/\{nevnak\}/g, dativ(n)).replace(/\{nev\}/g, n);
  }

  function pool(lib, occasion, kapcsolat, hangnem) {
    var o = lib && lib[occasion], k = o && o[kapcsolat], h = k && k[hangnem];
    return Array.isArray(h) ? h : [];
  }
  function has(lib, occasion) { return !!(lib && lib[occasion]); }

  // A következő üzenet indexe (körbejár); i = az eddigi próbálkozások száma.
  function pick(lib, occasion, kapcsolat, hangnem, i, name) {
    var p = pool(lib, occasion, kapcsolat, hangnem);
    if (!p.length) return '';
    return fill(p[((i % p.length) + p.length) % p.length], name);
  }

  var api = { KAPCSOLAT: KAPCSOLAT, HANGNEM: HANGNEM, dativ: dativ, fill: fill, pool: pool, has: has, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KalendariumUzenet = api;
})(this);
