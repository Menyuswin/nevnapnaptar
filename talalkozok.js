// Naptárfájl (.ics) → közelgő találkozók. Tiszta logika, DOM és hálózat nélkül; minden a készüléken történik.
(function (root) {
  "use strict";
  var DAY = 864e5;

  // ---- beolvasás ----
  function unfold(text) {
    var out = [];
    String(text).replace(/\r\n?/g, '\n').split('\n').forEach(function (l) {
      if (out.length && /^[ \t]/.test(l)) out[out.length - 1] += l.slice(1); else out.push(l);
    });
    return out;
  }
  function unescapeText(v) { return v.replace(/\\([nN,;\\])/g, function (a, c) { return /n/i.test(c) ? '\n' : c; }); }
  // NÉV;PARAM=ÉRTÉK;PARAM="É,R;TÉK":érték
  function prop(line) {
    var i = 0, q = false;
    for (; i < line.length; i++) { if (line[i] === '"') q = !q; else if (line[i] === ':' && !q) break; }
    if (i >= line.length) return null;
    var head = line.slice(0, i), value = line.slice(i + 1), parts = [], cur = '';
    q = false;
    for (var k = 0; k < head.length; k++) {
      if (head[k] === '"') { q = !q; cur += head[k]; } else if (head[k] === ';' && !q) { parts.push(cur); cur = ''; } else cur += head[k];
    }
    parts.push(cur);
    var params = {};
    parts.slice(1).forEach(function (p) {
      var e = p.indexOf('='); if (e < 0) return;
      params[p.slice(0, e).toUpperCase()] = p.slice(e + 1).replace(/^"|"$/g, '');
    });
    return { name: parts[0].toUpperCase(), params: params, value: value };
  }
  // 20261222T090000Z | 20261222T090000 | 20261222 → { y, m, d, h, mi, utc, allDay, tz }
  function parseTime(value, params) {
    var m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value).trim());
    if (!m) return null;
    var allDay = m[4] === undefined || (params && params.VALUE === 'DATE');
    return { y: +m[1], m: +m[2], d: +m[3], h: +(m[4] || 0), mi: +(m[5] || 0), utc: !!m[7], allDay: allDay, tz: (params && params.TZID) || '' };
  }
  function parseIcs(text) {
    var events = [], ev = null;
    unfold(text).forEach(function (line) {
      if (/^BEGIN:VEVENT/i.test(line)) { ev = { summary: '', attendees: [], exdates: [], status: '' }; return; }
      if (/^END:VEVENT/i.test(line)) { if (ev && ev.start) events.push(ev); ev = null; return; }
      if (!ev) return;
      var p = prop(line);
      if (!p) return;
      if (p.name === 'SUMMARY') ev.summary = unescapeText(p.value).trim();
      else if (p.name === 'UID') ev.uid = p.value.trim();
      else if (p.name === 'STATUS') ev.status = p.value.trim().toUpperCase();
      else if (p.name === 'DTSTART') ev.start = parseTime(p.value, p.params);
      else if (p.name === 'DTEND') ev.end = parseTime(p.value, p.params);
      else if (p.name === 'RRULE') ev.rrule = p.value;
      else if (p.name === 'RECURRENCE-ID') ev.override = true;
      else if (p.name === 'EXDATE') p.value.split(',').forEach(function (v) { var t = parseTime(v, p.params); if (t) ev.exdates.push(t); });
      else if (p.name === 'ATTENDEE' || p.name === 'ORGANIZER') {
        var mail = p.value.replace(/^mailto:/i, '').trim().toLowerCase();
        ev.attendees.push({ cn: unescapeText(p.params.CN || '').trim(), email: mail, resource: /RESOURCE|ROOM/i.test(p.params.CUTYPE || ''),
          declined: /DECLINED/i.test(p.params.PARTSTAT || '') });
      }
    });
    return events;
  }

  // ---- időzóna ----
  function offsetAt(ms, tz) {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    var o = {}; f.formatToParts(new Date(ms)).forEach(function (x) { o[x.type] = +x.value; });
    return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(ms / 1000) * 1000;
  }
  // a fali idő (y, m, d, h, mi) a megadott zónában → időpillanat (ms); ismeretlen zóna és lebegő idő: a készülék zónája
  function toMs(w, tz) {
    if (w.utc || tz === 'UTC') return Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi);
    if (tz) {
      try {
        var guess = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi), t = guess - offsetAt(guess, tz);
        return guess - offsetAt(t, tz);
      } catch (e) { /* ismeretlen zónanév */ }
    }
    return new Date(w.y, w.m - 1, w.d, w.h, w.mi).getTime();
  }

  // ---- ismétlődés ----
  var WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  function parseRule(r) {
    var o = {}; String(r).split(';').forEach(function (p) { var e = p.indexOf('='); if (e > 0) o[p.slice(0, e).toUpperCase()] = p.slice(e + 1); });
    return o;
  }
  function ymd(date) { return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() }; }
  function addDays(w, n) { var t = new Date(Date.UTC(w.y, w.m - 1, w.d + n)); return ymd(t); }
  function nthWeekday(y, m, wd, n) { // n>0: n-edik, n<0: utolsó
    var days = new Date(Date.UTC(y, m, 0)).getUTCDate(), list = [];
    for (var d = 1; d <= days; d++) if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === wd) list.push(d);
    return list[n > 0 ? n - 1 : list.length + n] || 0;
  }
  // a kezdéstől a keretig (fali dátumok) a szabály szerinti napok
  function ruleDays(start, rule, limit) {
    var r = parseRule(rule), freq = r.FREQ, step = Math.max(1, +r.INTERVAL || 1), count = +r.COUNT || Infinity, until = r.UNTIL ? parseTime(r.UNTIL, {}) : null;
    var untilKey = until ? until.y * 10000 + until.m * 100 + until.d : Infinity, out = [], first = { y: start.y, m: start.m, d: start.d };
    var by = r.BYDAY ? r.BYDAY.split(',').map(function (x) { var m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x); return m ? { n: m[1] ? +m[1] : 0, wd: WD[m[2]] } : null; }).filter(Boolean) : [];
    var limitKey = limit.y * 10000 + limit.m * 100 + limit.d;
    function push(w) {
      var key = w.y * 10000 + w.m * 100 + w.d;
      if (key < first.y * 10000 + first.m * 100 + first.d) return true;
      if (key > untilKey || out.length >= count) return false;
      out.push(w); return true;
    }
    var guard = 0, cur;
    if (freq === 'DAILY') {
      for (cur = first; guard++ < 6000; cur = addDays(cur, step)) { if (cur.y * 10000 + cur.m * 100 + cur.d > limitKey || !push(cur)) break; }
    } else if (freq === 'WEEKLY') {
      var wds = by.length ? by.map(function (b) { return b.wd; }) : [new Date(Date.UTC(first.y, first.m - 1, first.d)).getUTCDay()];
      var monday = addDays(first, -((new Date(Date.UTC(first.y, first.m - 1, first.d)).getUTCDay() + 6) % 7));
      for (cur = monday; guard++ < 2000; cur = addDays(cur, 7 * step)) {
        if (cur.y * 10000 + cur.m * 100 + cur.d > limitKey) break;
        var days = wds.map(function (wd) { return (wd + 6) % 7; }).sort(function (a, b) { return a - b; }), stop = false;
        for (var i = 0; i < days.length; i++) { if (!push(addDays(cur, days[i]))) { stop = true; break; } }
        if (stop) break;
      }
    } else if (freq === 'MONTHLY') {
      var mday = r.BYMONTHDAY ? +r.BYMONTHDAY.split(',')[0] : first.d;
      for (var mo = 0; guard++ < 600; mo += step) {
        var yy = first.y + Math.floor((first.m - 1 + mo) / 12), mm = (first.m - 1 + mo) % 12 + 1, dd = mday;
        if (by.length && by[0].n) dd = nthWeekday(yy, mm, by[0].wd, by[0].n);
        if (!dd || dd > new Date(Date.UTC(yy, mm, 0)).getUTCDate()) { if (yy * 10000 + mm * 100 > limitKey) break; continue; }
        var w = { y: yy, m: mm, d: dd };
        if (w.y * 10000 + w.m * 100 + w.d > limitKey || !push(w)) break;
      }
    } else if (freq === 'YEARLY') {
      for (var yr = 0; guard++ < 200; yr += step) {
        var wy = { y: first.y + yr, m: first.m, d: first.d };
        if (wy.m === 2 && wy.d === 29 && new Date(Date.UTC(wy.y, 2, 0)).getUTCDate() !== 29) continue;
        if (wy.y * 10000 + wy.m * 100 + wy.d > limitKey || !push(wy)) break;
      }
    }
    return out;
  }

  // az esemény előfordulásai [from, to) között: [{ start, end }] (ms)
  function occurrences(ev, from, to) {
    var s = ev.start, tz = s.utc ? 'UTC' : s.tz, startMs = toMs(s, tz), dur = 0;
    if (ev.end) dur = Math.max(0, toMs(ev.end, ev.end.utc ? 'UTC' : ev.end.tz || tz) - startMs);
    var wall = [{ y: s.y, m: s.m, d: s.d }];
    if (ev.rrule) {
      var lim = new Date(to + DAY); wall = ruleDays(s, ev.rrule, { y: lim.getUTCFullYear(), m: lim.getUTCMonth() + 1, d: lim.getUTCDate() });
    }
    var ex = new Set(ev.exdates.map(function (x) { return x.y * 10000 + x.m * 100 + x.d; }));
    return wall.filter(function (w) { return !ex.has(w.y * 10000 + w.m * 100 + w.d); }).map(function (w) {
      var a = toMs({ y: w.y, m: w.m, d: w.d, h: s.h, mi: s.mi, utc: s.utc }, tz);
      return { start: a, end: a + dur };
    }).filter(function (o) { return o.end >= from && o.start < to; });
  }

  // a naptár tulajdonosa: aki a résztvevős alkalmak legalább felében szerepel (legalább 3 alkalom esetén)
  function selfEmails(events) {
    var withPeople = events.filter(function (e) { return e.attendees.length; }), count = {};
    withPeople.forEach(function (e) { new Set(e.attendees.map(function (a) { return a.email; })).forEach(function (m) { count[m] = (count[m] || 0) + 1; }); });
    return Object.keys(count).filter(function (m) { return withPeople.length >= 3 && count[m] >= withPeople.length / 2; });
  }

  // opts: { days, self: [e-mail], nameOfPerson(cn) → keresztnév|'', nameInTitle(szó) → keresztnév|'' }
  function meetings(events, now, opts) {
    opts = opts || {};
    var days = opts.days || 14, from = now, to = now + days * DAY;
    var self = new Set((opts.self || []).map(function (m) { return String(m).trim().toLowerCase(); }).filter(Boolean));
    selfEmails(events).forEach(function (m) { self.add(m); });
    var out = [], seen = new Set(), total = 0;
    events.forEach(function (ev) {
      if (ev.status === 'CANCELLED' || ev.override || ev.start.allDay) return;
      var people = [];
      ev.attendees.forEach(function (a) {
        if (a.resource || a.declined || self.has(a.email)) return;
        var n = opts.nameOfPerson ? opts.nameOfPerson(a.cn) : '';
        if (n && people.indexOf(n) === -1) people.push(n);
      });
      if (!people.length && !ev.attendees.length && opts.nameInTitle) {
        ev.summary.split(/[\s,;:()\-–/]+/).forEach(function (w) { var n = w && opts.nameInTitle(w); if (n && people.indexOf(n) === -1) people.push(n); });
      }
      occurrences(ev, from, to).forEach(function (o) {
        total++;
        people.slice(0, 3).forEach(function (n) {
          var id = (ev.uid || ev.summary) + '@' + o.start + '#' + n;
          if (seen.has(id)) return;
          seen.add(id);
          out.push({ id: id, cim: ev.summary, start: o.start, vege: o.end, nev: n });
        });
      });
    });
    out.sort(function (a, b) { return a.start - b.start; });
    out.total = total;
    return out;
  }

  var api = { parseIcs: parseIcs, occurrences: occurrences, selfEmails: selfEmails, meetings: meetings, toMs: toMs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KalendariumTalalkozok = api;
})(this);
