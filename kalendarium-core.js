// Kalendárium – közös dátum- és adatlogika (böngészőben window.Kalendarium, Node-ban module.exports).
// Függőség és build lépés nélkül; a tests/ mappa tesztjei ezt töltik be.
(function(root, factory){
  // a bővített névlista (nevek-bovitett.js) külön fájl, CC BY-SA 4.0; ha hiányzik, csak a fő nevek élnek
  var ext = (typeof module !== 'undefined' && module.exports)
    ? require('./nevek-bovitett.js') : (root.KalendariumNevek || null);
  var api = factory(ext);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Kalendarium = api;
})(typeof self !== 'undefined' ? self : this, function(EXT){
  "use strict";

  // month → array of day entries (index 0 = day 1), each entry = array of names
  var NAMEDAYS = {
    1: [["Fruzsina"],["Ábel"],["Genovéva","Benjámin"],["Titusz","Leona"],["Simon"],["Boldizsár"],["Attila","Ramóna"],["Gyöngyvér"],["Marcell"],["Melánia"],["Ágota"],["Ernő"],["Veronika"],["Bódog"],["Loránd","Lóránt"],["Gusztáv"],["Antal","Antónia"],["Piroska"],["Sára","Márió"],["Fábián","Sebestyén"],["Ágnes"],["Vince","Artúr"],["Zelma","Rajmund"],["Timót"],["Pál"],["Vanda","Paula"],["Angelika"],["Károly","Karola"],["Adél"],["Martina","Gerda"],["Marcella"]],
    2: [["Ignác"],["Karolina","Aida"],["Balázs"],["Csenge","Ráhel"],["Ágota","Ingrid"],["Dorottya","Dóra"],["Tódor","Rómeó"],["Aranka"],["Abigél","Alex"],["Elvira"],["Bertold","Marietta"],["Lívia","Lídia"],["Ella","Linda"],["Bálint","Valentin"],["Georgina","Kolos"],["Julianna","Lilla"],["Donát"],["Bernadett"],["Zsuzsanna"],["Aladár","Álmos"],["Eleonóra"],["Gerzson"],["Alfréd"],["Mátyás"],["Géza"],["Edina"],["Ákos","Bátor"],["Elemér"]],
    3: [["Albin"],["Lujza"],["Kornélia"],["Kázmér"],["Adorján","Adrián"],["Leonóra","Inez"],["Tamás"],["Zoltán"],["Fanni","Franciska"],["Ildikó"],["Szilárd"],["Gergely"],["Krisztián","Ajtony"],["Matild"],["Kristóf"],["Henrietta"],["Gertrúd","Patrik"],["Sándor","Ede"],["József","Bánk"],["Klaudia"],["Benedek"],["Beáta","Izolda"],["Emőke"],["Gábor","Karina"],["Írisz","Irén"],["Emánuel"],["Hajnalka"],["Gedeon","Johanna"],["Auguszta"],["Zalán"],["Árpád"]],
    4: [["Hugó"],["Áron"],["Buda","Richárd"],["Izidor"],["Vince"],["Vilmos","Bíborka"],["Herman"],["Dénes"],["Erhard"],["Zsolt"],["Leó","Szaniszló"],["Gyula"],["Ida"],["Tibor"],["Anasztázia","Tas"],["Csongor"],["Rudolf"],["Andrea","Ilma"],["Emma"],["Tivadar"],["Konrád"],["Csilla","Noémi"],["Béla"],["György"],["Márk"],["Ervin"],["Zita"],["Valéria"],["Péter"],["Katalin","Kitti"]],
    5: [["Fülöp","Jakab"],["Zsigmond"],["Irma","Tímea"],["Mónika","Flórián"],["Györgyi"],["Ivett","Frida"],["Gizella"],["Mihály"],["Gergely"],["Ármin","Pálma"],["Ferenc"],["Pongrác"],["Szervác","Imola"],["Bonifác"],["Szonja","Zsófia"],["Botond","Mózes"],["Paszkál"],["Erik","Alexandra"],["Ivó","Milán"],["Bernát","Felícia"],["Konstantin"],["Júlia","Rita"],["Dezső"],["Eszter","Eliza"],["Orbán"],["Fülöp","Evelin"],["Hella"],["Emil","Csanád"],["Magdolna"],["Janka","Zsanett"],["Angéla","Petronella"]],
    6: [["Tünde"],["Kármen","Anita"],["Klotild"],["Bulcsú"],["Fatime"],["Norbert","Cintia"],["Róbert"],["Medárd"],["Félix"],["Margit","Gréta"],["Barnabás"],["Villő"],["Antal","Anett"],["Vazul"],["Jolán","Vid"],["Jusztin"],["Alida","Laura"],["Arnold","Levente"],["Gyárfás"],["Rafael"],["Alajos","Leila"],["Paulina"],["Zoltán"],["Iván"],["Vilmos"],["János","Pál"],["László"],["Levente","Irén"],["Péter","Pál"],["Pál"]],
    7: [["Tihamér","Annamária"],["Ottó"],["Kornél","Soma"],["Ulrik"],["Emese","Sarolta"],["Csaba"],["Apollónia"],["Ellák"],["Lukrécia"],["Amália"],["Nóra","Lili"],["Izabella","Dalma"],["Jenő"],["Örs","Stella"],["Henrik","Roland"],["Valter"],["Elek","Endre"],["Frigyes"],["Emília"],["Illés"],["Dániel","Daniella"],["Magdolna"],["Lenke"],["Kinga","Kincső"],["Kristóf","Jakab"],["Anna","Anikó"],["Olga","Liliána"],["Szabolcs"],["Márta","Flóra"],["Judit","Xénia"],["Oszkár"]],
    8: [["Boglárka"],["Lehel"],["Hermina"],["Domonkos","Dominika"],["Krisztina"],["Berta","Bettina"],["Ibolya"],["László"],["Emőd"],["Lőrinc"],["Zsuzsanna","Tiborc"],["Klára"],["Ipoly"],["Marcell"],["Mária"],["Ábrahám"],["Jácint"],["Ilona"],["Huba"],["István"],["Sámuel","Hajna"],["Menyhért","Mirjam"],["Bence"],["Bertalan"],["Lajos","Patrícia"],["Izsó"],["Gáspár"],["Ágoston"],["Beatrix","Erna"],["Rózsa"],["Erika","Bella"]],
    9: [["Egyed","Egon"],["Rebeka","Dorina"],["Hilda"],["Rozália"],["Viktor","Lőrinc"],["Zakariás"],["Regina"],["Mária","Adrienn"],["Ádám"],["Nikolett","Hunor"],["Teodóra"],["Mária"],["Kornél"],["Szeréna","Roxána"],["Enikő","Melitta"],["Edit"],["Zsófia"],["Diána"],["Vilhelmina"],["Friderika"],["Máté","Mirella"],["Móric"],["Tekla"],["Gellért","Mercédesz"],["Eufrozina","Kende"],["Jusztina"],["Adalbert"],["Vencel"],["Mihály"],["Jeromos"]],
    10: [["Malvin"],["Petra"],["Helga"],["Ferenc"],["Aurél"],["Brúnó","Renáta"],["Amália"],["Koppány"],["Dénes"],["Gedeon"],["Brigitta"],["Miksa"],["Kálmán","Ede"],["Helén"],["Teréz"],["Gál"],["Hedvig"],["Lukács"],["Nándor"],["Vendel"],["Orsolya"],["Előd"],["Gyöngyi"],["Salamon"],["Blanka","Bianka"],["Dömötör"],["Szabina"],["Simon","Szimonetta"],["Nárcisz"],["Alfonz"],["Farkas"]],
    11: [["Marianna"],["Achilles"],["Győző"],["Károly"],["Imre"],["Lénárd"],["Rezső"],["Zsombor"],["Tivadar"],["Réka"],["Márton"],["Jónás","Renátó"],["Szilvia"],["Aliz"],["Albert","Lipót"],["Ödön"],["Gergő","Hortenzia"],["Jenő"],["Erzsébet"],["Jolán"],["Olivér"],["Cecília"],["Kelemen","Klementina"],["Emma"],["Katalin"],["Virág"],["Virgil"],["Stefánia"],["Taksony"],["András","Andor"]],
    12: [["Elza"],["Melinda","Vivien"],["Ferenc","Olívia"],["Barbara","Borbála"],["Vilma"],["Miklós"],["Ambrus"],["Mária"],["Natália"],["Judit"],["Árpád"],["Gabriella"],["Luca","Otília"],["Szilárda"],["Valér"],["Aletta","Etelka"],["Lázár","Olimpia"],["Auguszta"],["Viola"],["Teofil"],["Tamás"],["Zénó"],["Viktória"],["Ádám","Éva"],["Eugénia"],["István"],["János"],["Kamilla"],["Tamás","Tamara"],["Dávid"],["Szilveszter"]]
  };

  var MONTH_NAMES = ["január","február","március","április","május","június","július","augusztus","szeptember","október","november","december"];
  var WEEKDAY_FULL = ["vasárnap","hétfő","kedd","szerda","csütörtök","péntek","szombat"];
  var WEEKDAY_SHORT = ["V","H","K","Sze","Cs","P","Szo"];

  // ---- national (hivatalos munkaszüneti nap) és katolikus ünnepek ----
  var NATIONAL_FIXED = {
    "1-1": "Újév", "3-15": "Nemzeti ünnep", "5-1": "A munka ünnepe",
    "8-20": "Az államalapítás ünnepe", "10-23": "Nemzeti ünnep",
    "11-1": "Mindenszentek", "12-25": "Karácsony", "12-26": "Karácsony másnapja"
  };
  var CATHOLIC_FIXED = {
    "8-20": "Szent István király", "10-8": "Magyarok Nagyasszonya",
    "1-1": "Szűz Mária, Isten Anyja", "1-6": "Vízkereszt",
    "2-2": "Gyertyaszentelő Boldogasszony", "3-19": "Szent József",
    "3-25": "Gyümölcsoltó Boldogasszony", "6-24": "Keresztelő Szent János",
    "6-29": "Szent Péter és Pál", "8-15": "Nagyboldogasszony",
    "9-8": "Kisboldogasszony", "9-14": "Szent Kereszt felmagasztalása",
    "11-1": "Mindenszentek", "11-2": "Halottak napja",
    "12-8": "Szeplőtelen fogantatás", "12-25": "Karácsony",
    "12-26": "Szent István első vértanú"
  };
  // eltolás húsvétvasárnaptól (napban), [offset, megnevezés]
  var NATIONAL_MOVABLE = [[-2, "Nagypéntek"], [1, "Húsvéthétfő"], [50, "Pünkösdhétfő"]];
  var CATHOLIC_MOVABLE = [
    [-46, "Hamvazószerda"], [-7, "Virágvasárnap"], [-3, "Nagycsütörtök"], [-2, "Nagypéntek"],
    [0, "Húsvétvasárnap"], [1, "Húsvéthétfő"], [42, "Urunk mennybemenetele"],
    [49, "Pünkösdvasárnap"], [50, "Pünkösdhétfő"], [63, "Úrnapja"]
  ];

  var MONTH_NAMES = ["január","február","március","április","május","június","július","augusztus","szeptember","október","november","december"];
  var WEEKDAY_FULL = ["vasárnap","hétfő","kedd","szerda","csütörtök","péntek","szombat"];
  var WEEKDAY_SHORT = ["V","H","K","Sze","Cs","P","Szo"];

  // ---- nemzeti emléknapok és gyásznapok (nem munkaszüneti napok), [megnevezés, első év] ----
  // Jogalap: febr. 25.: 58/2000. (VI. 16.) OGY hat.; jún. 4.: 2010. évi XLV. tv.;
  // júl. 22.: 58/2011. (VII. 7.) OGY hat.; okt. 6. és nov. 4. (nemzeti gyásznap):
  // 237/2001. (XII. 10.) Korm. rend. 2. § (2), a nov. 4-et a 491/2013. (XII. 18.) Korm. rend. vette fel;
  // Hősök napja (május utolsó vasárnapja): 2001. évi LXIII. tv. 2. §, hatályos 2001. júl. 10-től.
  var MEMORIAL_FIXED = {
    "2-25": ["A kommunista diktatúrák áldozatainak emléknapja", 2001],
    // 2000-es döntés, először 2001-ben tartották meg; a határozat száma nincs ellenőrizve
    "4-16": ["A holokauszt magyarországi áldozatainak emléknapja", 2001],
    "6-4": ["A nemzeti összetartozás napja", 2010],
    "7-22": ["A nándorfehérvári diadal emléknapja", 2011],
    "10-6": ["Nemzeti gyásznap (aradi vértanúk)", 2002],
    "11-4": ["Nemzeti gyásznap (1956)", 2014]
  };
  var HEROES_LABEL = "A magyar hősök emlékünnepe", HEROES_FROM = 2002;
  function isHeroesDay(year, m, d){
    return m === 5 && d >= 25 && year >= HEROES_FROM && new Date(year, 4, d).getDay() === 0;
  }

  // Meeus/Jones/Butcher gregorián húsvét-algoritmus
  function easterSunday(year){
    var a = year % 19, b = Math.floor(year / 100), c = year % 100;
    var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  var movableCache = {};
  function movableMap(year, offsets){
    var key = year + ':' + offsets.length + (offsets === NATIONAL_MOVABLE ? 'n' : 'c');
    if (movableCache[key]) return movableCache[key];
    var easter = easterSunday(year), map = {};
    offsets.forEach(function(o){
      var d = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + o[0]);
      map[(d.getMonth() + 1) + '-' + d.getDate()] = o[1];
    });
    movableCache[key] = map;
    return map;
  }

  function getHolidays(year, m, d){
    var key = m + '-' + d, raw = [];
    if (NATIONAL_FIXED[key]) raw.push({ type: 'nat', label: NATIONAL_FIXED[key] });
    // december 24. 2026-tól munkaszüneti nap
    if (key === '12-24' && year >= 2026) raw.push({ type: 'nat', label: 'Szenteste' });
    var natMov = movableMap(year, NATIONAL_MOVABLE);
    if (natMov[key]) raw.push({ type: 'nat', label: natMov[key] });
    if (CATHOLIC_FIXED[key]) raw.push({ type: 'cat', label: CATHOLIC_FIXED[key] });
    var catMov = movableMap(year, CATHOLIC_MOVABLE);
    if (catMov[key]) raw.push({ type: 'cat', label: catMov[key] });
    var mem = MEMORIAL_FIXED[key];
    if (mem && year >= mem[1]) raw.push({ type: 'mem', label: mem[0] });
    if (isHeroesDay(year, m, d)) raw.push({ type: 'mem', label: HEROES_LABEL });
    // azonos nevű ünnepek (pl. "Karácsony" nemzeti + katolikus) összevonása
    var byLabel = {}, order = [];
    raw.forEach(function(h){
      if (!byLabel[h.label]) { byLabel[h.label] = { label: h.label, types: [] }; order.push(h.label); }
      if (byLabel[h.label].types.indexOf(h.type) === -1) byLabel[h.label].types.push(h.type);
    });
    return order.map(function(l){ return byLabel[l]; });
  }

  function isLeap(y){ return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m){ return new Date(y, m, 0).getDate(); }

  // ---- szökőévi szabály ----
  // A NAMEDAYS közös évre szól. Szökőévben február 24. a szökőnap (nincs névnapja),
  // a február 24–28-i névnapok egy nappal később vannak (Mátyás 25., ..., Elemér 29.).
  function isLeapDay(y, m, d){ return m === 2 && d === 24 && isLeap(y); }
  // naptári nap → névnaptári alapnap (közös év szerinti nap), vagy null ha nincs
  function baseDay(y, m, d){
    if (m === 2 && isLeap(y)) {
      if (d === 24) return null;
      if (d > 24) return d - 1;
    }
    if (m === 2 && d === 29) return null;
    return d;
  }
  // alapnap → az adott év tényleges napja
  function actualDay(y, m, d){
    return (m === 2 && d >= 24 && isLeap(y)) ? d + 1 : d;
  }
  function getNames(y, m, d){
    var b = baseDay(y, m, d);
    if (b === null) return [];
    return (NAMEDAYS[m] && NAMEDAYS[m][b - 1]) || [];
  }
  // Az adott nap további (nem fő) nevei a bővített listából; szökőévi eltolással.
  function getExtraNames(y, m, d){
    var b = baseDay(y, m, d);
    if (b === null || !EXT) return [];
    return (EXT.days[m] && EXT.days[m][b - 1]) || [];
  }

  function normalize(s){
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
  function pad2(n){ return n < 10 ? '0' + n : '' + n; }

  // ---- név → napok index ----
  // main: true = fő névnap (NAMEDAYS, a Wikipédia napi szócikkeinek félkövér nevei),
  // false = csak a bővített listában szereplő, mellékes névnap.
  var ENTRIES = []; // {month, day (alapnap), name, main}
  var BY_NAME = {}; // név → bejegyzései
  var MAIN_NAMES = {};
  function addEntry(mo, day, n, main){
    var e = { month: mo, day: day, name: n, main: main };
    ENTRIES.push(e);
    (BY_NAME[n] || (BY_NAME[n] = [])).push(e);
    if (main) MAIN_NAMES[n] = true;
  }
  for (var mo = 1; mo <= 12; mo++) {
    NAMEDAYS[mo].forEach(function(names, idx){
      names.forEach(function(n){ addEntry(mo, idx + 1, n, true); });
    });
    if (EXT) EXT.days[mo].forEach(function(names, idx){
      names.forEach(function(n){ addEntry(mo, idx + 1, n, false); });
    });
  }
  var UNIQUE_NAMES = Object.keys(BY_NAME).sort(function(a, b){ return a.localeCompare(b, 'hu'); });
  var UNIQUE_NORM = UNIQUE_NAMES.map(normalize);
  function isMainName(n){ return !!MAIN_NAMES[n]; }
  // Egy név "saját" napjai (követés, értesítő, .ics): a fő névnapjai, ha vannak,
  // különben a bővített lista szerinti összes napja.
  function ownEntries(name){
    var all = BY_NAME[name] || [];
    return isMainName(name) ? all.filter(function(e){ return e.main; }) : all;
  }
  function isOwnNameDay(name, y, m, d){
    var b = baseDay(y, m, d);
    if (b === null) return false;
    return ownEntries(name).some(function(e){ return e.month === m && e.day === b; });
  }

  function dayDiff(fromY, fromM, fromD, y, m, d){
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(fromY, fromM - 1, fromD)) / 86400000);
  }

  // Egy alapnap következő előfordulása a megadott naptól (azt is beleértve).
  function nextDateOfEntry(entry, from){
    for (var y = from.year; y <= from.year + 1; y++) {
      var d = actualDay(y, entry.month, entry.day);
      var diff = dayDiff(from.year, from.month, from.day, y, entry.month, d);
      if (diff >= 0) return { year: y, month: entry.month, day: d, diff: diff };
    }
    return null;
  }

  // Egy név összes névnapja a következő előfordulás szerint rendezve.
  function occurrences(name, from){
    var seen = {};
    return (BY_NAME[name] || [])
      .map(function(e){ var o = nextDateOfEntry(e, from); o.main = e.main; return o; })
      .filter(function(o){
        var k = o.month + '-' + o.day;
        if (seen[k]) return false;
        seen[k] = true;
        return true;
      })
      .sort(function(a, b){ return a.diff - b.diff; });
  }
  // A kiemelendő következő névnap: a legközelebbi fő névnap, ha a névnek van ilyen,
  // különben a legközelebbi (mellékes) névnap.
  function nextOccurrence(name, from){
    var all = occurrences(name, from);
    for (var i = 0; i < all.length; i++) if (all[i].main) return all[i];
    return all.length ? all[0] : null;
  }

  // Keresés névre: pontos egyezés, különben előtag, különben részlet.
  function findNames(query){
    var norm = normalize(query);
    if (!norm) return [];
    // a normalizált alakok előre kiszámolva: több ezer névnél is gyors
    function pick(test){
      var out = [];
      for (var i = 0; i < UNIQUE_NORM.length; i++) if (test(UNIQUE_NORM[i])) out.push(UNIQUE_NAMES[i]);
      // a fő névnapos nevek előre, egyébként betűrendben
      return out.filter(isMainName).concat(out.filter(function(n){ return !isMainName(n); }));
    }
    var exact = pick(function(n){ return n === norm; });
    if (exact.length) return exact;
    var pre = pick(function(n){ return n.indexOf(norm) === 0; });
    if (pre.length) return pre;
    return pick(function(n){ return n.indexOf(norm) !== -1; });
  }

  // Dátumkeresés: "márc 8", "március 8.", "03.08", "3/8", "2027-03-08".
  var MONTH_NORM = MONTH_NAMES.map(normalize);
  function parseDateQuery(q){
    var s = normalize(q).replace(/\s+/g, ' ');
    var r;
    if ((r = /^(\d{4})[-. ]\s*(\d{1,2})[-. ]\s*(\d{1,2})\.?$/.exec(s))) {
      return validDate(+r[2], +r[3], +r[1]);
    }
    if ((r = /^(\d{1,2})\s*[.\/-]\s*(\d{1,2})\.?$/.exec(s))) {
      return validDate(+r[1], +r[2], null);
    }
    if ((r = /^([a-z]{3,})\.?\s*(\d{1,2})\.?$/.exec(s))) {
      var m = monthFromWord(r[1]);
      return m ? validDate(m, +r[2], null) : null;
    }
    return null;
  }
  function monthFromWord(w){
    for (var i = 0; i < 12; i++) if (MONTH_NORM[i].indexOf(w) === 0) return i + 1;
    return null;
  }
  function validDate(m, d, y){
    if (m < 1 || m > 12 || d < 1) return null;
    var max = m === 2 ? 29 : daysInMonth(2001, m);
    if (d > max) return null;
    if (y !== null && d > daysInMonth(y, m)) return null;
    return { month: m, day: d, year: y };
  }
  // Hónap-nap következő előfordulása (február 29-nél a következő szökőév).
  function nextDate(m, d, from){
    for (var y = from.year; y <= from.year + 8; y++) {
      if (d > daysInMonth(y, m)) continue;
      if (dayDiff(from.year, from.month, from.day, y, m, d) >= 0) return { year: y, month: m, day: d };
    }
    return null;
  }

  // ---- iCalendar (RFC 5545) ----
  function icsEscape(s){
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
      .replace(/\r\n|\r|\n/g, '\\n');
  }
  function utf8Len(ch){
    var c = ch.codePointAt(0);
    return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  // Sorhajtás 75 oktetnél; a folytatósor szóközzel kezdődik (az is beleszámít).
  function icsFold(line){
    var out = [], cur = '', len = 0, limit = 75;
    Array.from(line).forEach(function(ch){
      var l = utf8Len(ch);
      if (len + l > limit) { out.push(cur); cur = ' '; len = 1; }
      cur += ch; len += l;
    });
    out.push(cur);
    return out.join('\r\n');
  }
  function icsDate(y, m, d){ return y + pad2(m) + pad2(d); }
  function icsStamp(now){
    return now.getUTCFullYear() + pad2(now.getUTCMonth() + 1) + pad2(now.getUTCDate()) + 'T' +
      pad2(now.getUTCHours()) + pad2(now.getUTCMinutes()) + pad2(now.getUTCSeconds()) + 'Z';
  }
  function nextDayIcs(y, m, d){
    var n = new Date(y, m - 1, d + 1);
    return icsDate(n.getFullYear(), n.getMonth() + 1, n.getDate());
  }
  function slug(s){ return normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function icsWrap(name, events){
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kalendarium//nevnapnaptar//HU',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEscape(name)];
    return lines.concat(events, ['END:VCALENDAR']).map(icsFold).join('\r\n') + '\r\n';
  }
  var UID_HOST = '@menyuswin.github.io';

  function buildHolidayIcs(year, now){
    var stamp = icsStamp(now || new Date()), ev = [];
    for (var m = 1; m <= 12; m++) {
      for (var d = 1; d <= daysInMonth(year, m); d++) {
        getHolidays(year, m, d).forEach(function(h){
          var both = h.types.indexOf('nat') !== -1 && h.types.indexOf('cat') !== -1;
          var typeLabel = both ? 'Nemzeti és katolikus ünnep' : h.types[0] === 'nat' ? 'Nemzeti ünnep'
            : h.types[0] === 'mem' ? 'Nemzeti emléknap' : 'Katolikus ünnep';
          ev.push('BEGIN:VEVENT',
            'UID:unnep-' + icsDate(year, m, d) + '-' + slug(h.label) + UID_HOST,
            'DTSTAMP:' + stamp,
            'DTSTART;VALUE=DATE:' + icsDate(year, m, d),
            'DTEND;VALUE=DATE:' + nextDayIcs(year, m, d),
            'SUMMARY:' + icsEscape(h.label),
            'DESCRIPTION:' + icsEscape(typeLabel),
            'TRANSP:TRANSPARENT',
            'END:VEVENT');
        });
      }
    }
    return icsWrap('Ünnepek ' + year, ev);
  }

  // Követett névnapok: évente visszatérő egész napos események, emlékeztetővel.
  // A február 24–28-i névnapok szökőévben csúsznak, ezért ezek évenként külön
  // eseményt kapnak (fromYear-től years évre), a többi RRULE:FREQ=YEARLY.
  // alarms: tömb, elemei 'morning' (aznap 9:00) és/vagy 'evening' (előző este 18:00).
  function buildFollowedIcs(names, opts){
    opts = opts || {};
    var now = opts.now || new Date();
    var fromYear = opts.fromYear || now.getFullYear();
    var years = opts.years || 10;
    var alarms = opts.alarms || ['morning'];
    var stamp = icsStamp(now), ev = [];
    function alarmLines(summary){
      var out = [];
      if (alarms.indexOf('morning') !== -1) {
        out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape(summary), 'TRIGGER:PT9H', 'END:VALARM');
      }
      if (alarms.indexOf('evening') !== -1) {
        out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape('Holnap: ' + summary), 'TRIGGER:-PT6H', 'END:VALARM');
      }
      return out;
    }
    names.forEach(function(name){
      var seen = {};
      ownEntries(name).forEach(function(e){
        var key = pad2(e.month) + pad2(e.day);
        if (seen[key]) return;
        seen[key] = true;
        var summary = name + ' névnapja';
        var uidBase = 'nevnap-' + slug(name) + '-' + key;
        var shifting = e.month === 2 && e.day >= 24;
        if (!shifting) {
          ev.push('BEGIN:VEVENT', 'UID:' + uidBase + UID_HOST, 'DTSTAMP:' + stamp,
            'DTSTART;VALUE=DATE:' + icsDate(fromYear, e.month, e.day),
            'DTEND;VALUE=DATE:' + nextDayIcs(fromYear, e.month, e.day),
            'RRULE:FREQ=YEARLY', 'SUMMARY:' + icsEscape(summary), 'TRANSP:TRANSPARENT');
          ev = ev.concat(alarmLines(summary), ['END:VEVENT']);
        } else {
          for (var y = fromYear; y < fromYear + years; y++) {
            var d = actualDay(y, e.month, e.day);
            ev.push('BEGIN:VEVENT', 'UID:' + uidBase + '-' + y + UID_HOST, 'DTSTAMP:' + stamp,
              'DTSTART;VALUE=DATE:' + icsDate(y, e.month, d),
              'DTEND;VALUE=DATE:' + nextDayIcs(y, e.month, d),
              'SUMMARY:' + icsEscape(summary), 'TRANSP:TRANSPARENT');
            ev = ev.concat(alarmLines(summary), ['END:VEVENT']);
          }
        }
      });
    });
    return icsWrap('Követett névnapok', ev);
  }

  return {
    NAMEDAYS: NAMEDAYS, MONTH_NAMES: MONTH_NAMES, WEEKDAY_FULL: WEEKDAY_FULL, WEEKDAY_SHORT: WEEKDAY_SHORT,
    ENTRIES: ENTRIES, UNIQUE_NAMES: UNIQUE_NAMES, getExtraNames: getExtraNames, isMainName: isMainName,
    isOwnNameDay: isOwnNameDay,
    hasExtendedNames: !!EXT,
    easterSunday: easterSunday, getHolidays: getHolidays, isLeap: isLeap, isLeapDay: isLeapDay,
    daysInMonth: daysInMonth, getNames: getNames, baseDay: baseDay, actualDay: actualDay,
    normalize: normalize, pad2: pad2, dayDiff: dayDiff,
    occurrences: occurrences, nextOccurrence: nextOccurrence, findNames: findNames,
    parseDateQuery: parseDateQuery, nextDate: nextDate,
    icsEscape: icsEscape, icsFold: icsFold, buildHolidayIcs: buildHolidayIcs, buildFollowedIcs: buildFollowedIcs
  };
});
