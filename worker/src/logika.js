// A névnap-értesítő tiszta logikája (KV és hálózat nélkül, így Node-ban tesztelhető).
// A névnap- és ünnepadatot a gyökér kalendarium-core.js adja (a nevek-bovitett.js-t ő tölti be),
// itt nincs belőle másolat.
import K from "../../kalendarium-core.js";

export const ZONE = "Europe/Budapest";

// A választható értesítések; a sorrend a KV-metaadat bitmaszkjáé, ne cseréld fel.
export const PREFS = ["kovetettAznap", "kovetettElozo", "napiNevek", "munkaszunet", "katolikus", "emlek"];
export const MORNING_PREFS = ["kovetettAznap", "napiNevek", "katolikus", "emlek"]; // aznapi tartalom
export const EVENING_PREFS = ["kovetettElozo", "munkaszunet"];                  // másnapi tartalom
export const MORNING_HOURS = [6, 7, 8, 9, 10, 11];
export const EVENING_HOURS = [17, 18, 19, 20, 21];
export const MAX_NAMES = 50;
export const SHARDS = 12; // a cron 5 percenként fut, egy órán belül 12 szelet

const partsFormat = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, year: "numeric", month: "2-digit",
  day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// Budapesti helyi dátum és óra (a nyári időszámítást az Intl kezeli).
export function localParts(now) {
  const p = Object.fromEntries(partsFormat.formatToParts(now).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hour: +p.hour, minute: +p.minute };
}

export function addDays(date, n) {
  const t = new Date(Date.UTC(date.y, date.m - 1, date.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function prefsMask(prefs) {
  return PREFS.reduce((mask, key, i) => mask | (prefs[key] ? 1 << i : 0), 0);
}
export function maskHas(mask, key) { return (mask & (1 << PREFS.indexOf(key))) !== 0; }

// A feliratkozás azonosítójából képzett szelet: ebben az 5 perces sávban kap üzenetet.
export function shardOf(id) { return parseInt(id.slice(0, 2), 16) % SHARDS; }
export function shardOfTime(now) { return Math.floor(new Date(now).getUTCMinutes() / 5) % SHARDS; }

// Az értesítésre koppintva ennek a napnak a köszöntése nyílik meg (index.html: #koszontes=).
export const greetUrl = (x) => "./#koszontes=" + x.y + "-" + String(x.m).padStart(2, "0") + "-" + String(x.d).padStart(2, "0");
const dateText = (x) => K.MONTH_NAMES[x.m - 1] + " " + x.d + ".";
const holidays = (x, type) => K.getHolidays(x.y, x.m, x.d).filter(h => h.types.includes(type)).map(h => h.label);

// Melyik napszak esedékes most ennél a feliratkozásnál ("reggel" / "este" / null).
export function slotFor(meta, local) {
  if (meta.r === local.hour && MORNING_PREFS.some(k => maskHas(meta.p, k))) return "reggel";
  if (meta.e === local.hour && EVENING_PREFS.some(k => maskHas(meta.p, k))) return "este";
  return null;
}

// Egy időpontra egyetlen, összevont értesítés. Ha nincs mit mondani, null.
// A követett nevek nélkül hívva (names = null) csak azt mondja meg, lesz-e
// névtől független tartalom: így a cron a rekord beolvasása nélkül átugorhat.
export function buildMessage(mask, names, slot, local) {
  const lines = [];
  let greet = null; // csak akkor van hivatkozás, ha követett névnap is szerepel az üzenetben
  if (slot === "reggel") {
    const day = { y: local.y, m: local.m, d: local.d };
    if (maskHas(mask, "kovetettAznap") && names) {
      const hits = names.filter(n => K.isOwnNameDay(n, day.y, day.m, day.d));
      if (hits.length) { lines.push("Ma van " + hits.join(", ") + " névnapja."); greet = greetUrl(day); }
    }
    if (maskHas(mask, "napiNevek")) {
      const today = K.getNames(day.y, day.m, day.d);
      lines.push(today.length ? "Mai fő névnapok: " + today.join(", ") + "."
        : "Ma szökőnap van, nincs névnap.");
    }
    if (maskHas(mask, "katolikus")) {
      const cat = holidays(day, "cat");
      if (cat.length) lines.push("Katolikus ünnep: " + cat.join(", ") + ".");
    }
    if (maskHas(mask, "emlek")) {
      const mem = holidays(day, "mem");
      if (mem.length) lines.push("Emléknap: " + mem.join(", ") + ".");
    }
    return lines.length ? { title: "Kalendárium – " + dateText(day), body: lines.join("\n"), tag: "reggel", ...(greet && { url: greet }) } : null;
  }
  if (slot === "este") {
    const next = addDays(local, 1);
    if (maskHas(mask, "kovetettElozo") && names) {
      const hits = names.filter(n => K.isOwnNameDay(n, next.y, next.m, next.d));
      if (hits.length) { lines.push("Holnap lesz " + hits.join(", ") + " névnapja."); greet = greetUrl(next); }
    }
    if (maskHas(mask, "munkaszunet")) {
      const nat = holidays(next, "nat");
      if (nat.length) lines.push("Holnap munkaszüneti nap: " + nat.join(", ") + ".");
    }
    return lines.length ? { title: "Kalendárium – holnap, " + dateText(next), body: lines.join("\n"), tag: "este", ...(greet && { url: greet }) } : null;
  }
  return null;
}

// Kell-e ehhez a napszakhoz a követett nevek listája (azaz a teljes rekord)?
export function needsNames(mask, slot) {
  return slot === "reggel" ? maskHas(mask, "kovetettAznap") : slot === "este" ? maskHas(mask, "kovetettElozo") : false;
}

// ---- bemenet-ellenőrzés ----
export function validPrefs(prefs) {
  if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) return null;
  const out = {};
  for (const key of Object.keys(prefs)) if (!PREFS.includes(key)) return null;
  for (const key of PREFS) {
    const v = prefs[key] ?? false;
    if (typeof v !== "boolean") return null;
    out[key] = v;
  }
  return PREFS.some(k => out[k]) ? out : null;
}

// Csak a naptárban ténylegesen szereplő nevek fogadhatók el (pontos egyezés).
const KNOWN = new Set(K.UNIQUE_NAMES);
export function validNames(names) {
  if (names == null) return [];
  if (!Array.isArray(names) || names.length > MAX_NAMES) return null;
  const out = [];
  for (const n of names) {
    if (typeof n !== "string" || !KNOWN.has(n)) return null;
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

export function validEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 1024) return false;
  try {
    const url = new URL(endpoint);
    const host = url.hostname;
    return url.protocol === "https:" && !url.port && !url.username && !url.password && !url.hash
      && (host === "web.push.apple.com" || host === "fcm.googleapis.com"
        || host.endsWith(".push.services.mozilla.com") || host.endsWith(".notify.windows.com"));
  } catch { return false; }
}

export function allowedOrigin(origin) {
  if (origin === "https://menyuswin.github.io") return true;
  try {
    const url = new URL(origin);
    return url.origin === origin && url.protocol === "http:"
      && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}
