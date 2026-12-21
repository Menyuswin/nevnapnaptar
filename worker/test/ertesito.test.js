// Futtatás a repó gyökeréből: node --test worker/test/*.test.js   (függőség nélkül, Node 20+)
import test from "node:test";
import assert from "node:assert/strict";
import { base64url } from "../src/webpush.js";
import { buildMessage, localParts, prefsMask, shardOf, validEndpoint, validNames, validPrefs, allowedOrigin } from "../src/logika.js";
import worker, { runScheduled } from "../src/index.js";

// ---- segédek ----
function memoryKv() {
  const store = new Map();
  const kv = {
    store, ops: { list: 0, get: 0, put: 0, delete: 0 },
    async get(key, type) { kv.ops.get++; const e = store.get(key); return e ? (type === "json" ? JSON.parse(e.value) : e.value) : null; },
    async put(key, value, opts = {}) { kv.ops.put++; store.set(key, { value, metadata: opts.metadata ?? null }); },
    async delete(key) { kv.ops.delete++; store.delete(key); },
    async list({ prefix }) {
      kv.ops.list++;
      const keys = [...store.entries()].filter(([k]) => k.startsWith(prefix)).map(([name, e]) => ({ name, metadata: e.metadata }));
      return { keys, list_complete: true };
    }
  };
  return kv;
}

async function pushKeys() {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { p256dh: base64url(raw), auth: base64url(crypto.getRandomValues(new Uint8Array(16))) };
}

const ALL_OFF = { kovetettAznap: false, kovetettElozo: false, napiNevek: false, munkaszunet: false, katolikus: false, emlek: false };
const ID0 = "00000000-0000-4000-8000-000000000001"; // 0. szelet: a cron 0–4. percében
const ID1 = "0c000000-0000-4000-8000-000000000002"; // 0x0c % 12 = 0, szintén 0. szelet
const ID5 = "05000000-0000-4000-8000-000000000003"; // 5. szelet: 25–29. perc

async function addSub(env, id, { prefs, reggel = 7, este = 18, nevek = [] }) {
  const record = { subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/" + id, keys: await pushKeys() },
    prefs: { ...ALL_OFF, ...prefs }, reggel, este, nevek, lastTest: null };
  await env.SUBS.put("sub:" + id, JSON.stringify(record), { metadata: { r: reggel, e: este, p: prefsMask(record.prefs) } });
}

function recorder(status = 201) {
  const calls = [];
  const send = async (sub, env, message) => { calls.push({ endpoint: sub.endpoint, message }); return status; };
  return { calls, send };
}

const at = (iso) => Date.parse(iso);

// ---- időzóna, nyári idő ----
test("budapesti helyi idő télen (UTC+1) és nyáron (UTC+2)", () => {
  assert.deepEqual(localParts(at("2027-01-15T06:00:00Z")), { y: 2027, m: 1, d: 15, hour: 7, minute: 0 });
  assert.deepEqual(localParts(at("2027-07-15T05:00:00Z")), { y: 2027, m: 7, d: 15, hour: 7, minute: 0 });
  // átállás napjai: 2027. márc. 28. (tavasz) és okt. 31. (ősz)
  assert.equal(localParts(at("2027-03-28T05:00:00Z")).hour, 7);
  assert.equal(localParts(at("2027-03-27T06:00:00Z")).hour, 7);
  assert.equal(localParts(at("2027-10-31T06:00:00Z")).hour, 7);
  assert.equal(localParts(at("2027-10-30T05:00:00Z")).hour, 7);
  // UTC éjfél előtt már másnap van Budapesten
  assert.deepEqual(localParts(at("2026-12-31T23:30:00Z")), { y: 2027, m: 1, d: 1, hour: 0, minute: 30 });
});

test("a cron a választott helyi órában küld, télen és nyáron is", async () => {
  for (const [utc, expected] of [["2027-01-15T06:00:00Z", 1], ["2027-01-15T05:00:00Z", 0],
    ["2027-07-15T05:00:00Z", 1], ["2027-07-15T06:00:00Z", 0]]) {
    const env = { SUBS: memoryKv() };
    await addSub(env, ID0, { prefs: { napiNevek: true }, reggel: 7 });
    const r = recorder();
    assert.equal(await runScheduled(env, at(utc), r.send), expected, utc);
  }
});

test("napközben (nem reggeli/esti órában) KV-lista sincs", async () => {
  const env = { SUBS: memoryKv() };
  await addSub(env, ID0, { prefs: { napiNevek: true } });
  await runScheduled(env, at("2027-01-15T12:00:00Z"), recorder().send);
  assert.equal(env.SUBS.ops.list, 0);
});

test("szeletelés: a feliratkozó csak a saját 5 perces sávjában kap üzenetet", async () => {
  assert.equal(shardOf(ID0), 0);
  assert.equal(shardOf(ID5), 5);
  const env = { SUBS: memoryKv() };
  await addSub(env, ID0, { prefs: { napiNevek: true } });
  await addSub(env, ID5, { prefs: { napiNevek: true } });
  const r = recorder();
  await runScheduled(env, at("2027-01-15T06:00:00Z"), r.send);
  await runScheduled(env, at("2027-01-15T06:25:00Z"), r.send);
  await runScheduled(env, at("2027-01-15T06:50:00Z"), r.send);
  assert.deepEqual(r.calls.map(c => c.endpoint.slice(-36)), [ID0, ID5]);
});

// ---- összevonás ----
test("egy időpontban egy összevont értesítés", async () => {
  const env = { SUBS: memoryKv() };
  // 2027. okt. 6.: Brúnó, Renáta névnapja és nemzeti gyásznap
  await addSub(env, ID0, { prefs: { kovetettAznap: true, napiNevek: true, emlek: true, katolikus: true }, nevek: ["Renáta"] });
  const r = recorder();
  await runScheduled(env, at("2027-10-06T05:00:00Z"), r.send); // nyári idő: 7:00
  assert.equal(r.calls.length, 1);
  const { title, body } = r.calls[0].message;
  assert.equal(title, "Kalendárium – október 6.");
  assert.match(r.calls[0].message.url, /^\.\/#koszontes=\d{4}-10-06$/);
  assert.match(body, /^Ma van Renáta névnapja\.\nMai fő névnapok: Brúnó, Renáta\.\nEmléknap: /);
  assert.ok(!/Katolikus/.test(body));
});

test("esti értesítés: másnapi követett névnap és munkaszüneti nap együtt", () => {
  const mask = prefsMask({ ...ALL_OFF, kovetettElozo: true, munkaszunet: true });
  const msg = buildMessage(mask, ["István"], "este", { y: 2027, m: 8, d: 19, hour: 18 });
  assert.equal(msg.title, "Kalendárium – holnap, augusztus 20.");
  assert.equal(msg.body, "Holnap lesz István névnapja.\nHolnap munkaszüneti nap: " +
    msg.body.split("munkaszüneti nap: ")[1]);
  assert.equal(msg.body.split("\n").length, 2);
});

test("nincs tartalom → nincs értesítés, a rekordot sem olvassa be", async () => {
  const env = { SUBS: memoryKv() };
  await addSub(env, ID0, { prefs: { katolikus: true, munkaszunet: true } });
  const r = recorder();
  await runScheduled(env, at("2027-01-13T06:00:00Z"), r.send); // jan. 13. reggel: nincs katolikus ünnep
  await runScheduled(env, at("2027-01-13T17:00:00Z"), r.send); // jan. 14. nem munkaszüneti nap
  assert.equal(r.calls.length, 0);
  assert.equal(env.SUBS.ops.get, 0);
});

test("évforduló: dec. 31. este a jan. 1. munkaszüneti napot jelzi", () => {
  const mask = prefsMask({ ...ALL_OFF, munkaszunet: true });
  const msg = buildMessage(mask, [], "este", { y: 2027, m: 12, d: 31, hour: 20 });
  assert.match(msg.title, /január 1\./);
});

// ---- szökőév ----
test("szökőév: febr. 24. szökőnap, Mátyás 25-én; közös évben 24-én", () => {
  const all = prefsMask({ ...ALL_OFF, kovetettAznap: true, napiNevek: true, kovetettElozo: true });
  assert.equal(buildMessage(all, ["Mátyás"], "reggel", { y: 2028, m: 2, d: 24 }).body, "Ma szökőnap van, nincs névnap.");
  assert.match(buildMessage(all, ["Mátyás"], "reggel", { y: 2028, m: 2, d: 25 }).body, /^Ma van Mátyás névnapja/);
  assert.match(buildMessage(all, ["Mátyás"], "reggel", { y: 2027, m: 2, d: 24 }).body, /^Ma van Mátyás névnapja/);
  assert.equal(buildMessage(all, ["Mátyás"], "este", { y: 2028, m: 2, d: 23 }), null);
  assert.equal(buildMessage(all, ["Mátyás"], "este", { y: 2028, m: 2, d: 24 }).body, "Holnap lesz Mátyás névnapja.");
  assert.equal(buildMessage(all, ["Elemér"], "este", { y: 2028, m: 2, d: 28 }).body, "Holnap lesz Elemér névnapja.");
});

test("a követés a név saját (fő) napjára szól, a mellékes napjára nem", () => {
  const mask = prefsMask({ ...ALL_OFF, kovetettAznap: true });
  assert.ok(buildMessage(mask, ["Zoltán"], "reggel", { y: 2027, m: 3, d: 8 }));
  assert.ok(buildMessage(mask, ["Zoltán"], "reggel", { y: 2027, m: 6, d: 23 }));
  assert.equal(buildMessage(mask, ["Zoltán"], "reggel", { y: 2027, m: 3, d: 9 }), null);
});

// ---- ismétlés elleni védelem, lejárt feliratkozás ----
test("ugyanarra az időpontra újrafutó cron nem küld kétszer", async () => {
  const env = { SUBS: memoryKv() };
  await addSub(env, ID0, { prefs: { napiNevek: true } });
  await addSub(env, ID1, { prefs: { napiNevek: true } });
  const r = recorder();
  const now = at("2027-01-15T06:00:00Z");
  assert.equal(await runScheduled(env, now, r.send), 2);
  assert.equal(await runScheduled(env, now, r.send), 0);
  assert.equal(r.calls.length, 2);
});

test("404/410 válasznál a feliratkozás törlődik", async () => {
  for (const status of [404, 410]) {
    const env = { SUBS: memoryKv() };
    await addSub(env, ID0, { prefs: { napiNevek: true } });
    await runScheduled(env, at("2027-01-15T06:00:00Z"), recorder(status).send);
    assert.equal(env.SUBS.store.has("sub:" + ID0), false);
  }
});

test("az alkérés-keret betartása: egy futás legfeljebb MAX_ALKERES KV/push kérést tesz", async () => {
  const env = { SUBS: memoryKv(), MAX_ALKERES: "20" };
  for (let i = 0; i < 30; i++) {
    const id = "00" + String(i).padStart(6, "0") + "-0000-4000-8000-000000000000";
    await addSub(env, id, { prefs: { napiNevek: true } });
  }
  env.SUBS.ops = { list: 0, get: 0, put: 0, delete: 0 };
  const r = recorder();
  await runScheduled(env, at("2027-01-15T06:00:00Z"), r.send);
  const ops = env.SUBS.ops;
  assert.ok(ops.list + ops.get + ops.put + ops.delete + r.calls.length <= 20);
  assert.ok(r.calls.length > 0);
});

// ---- bemenet-ellenőrzés ----
test("push endpoint: csak a valódi szolgáltatók https címei", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/abc", "https://web.push.apple.com/QW1",
    "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=x"]) assert.ok(validEndpoint(ok), ok);
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://169.254.169.254/",
    "https://localhost/x", "https://fcm.googleapis.com:8443/x", "https://user:pw@fcm.googleapis.com/x",
    "https://evilpush.services.mozilla.com/x", "javascript:alert(1)", 42, null, "https://fcm.googleapis.com/" + "a".repeat(1100)])
    assert.equal(validEndpoint(bad), false, String(bad).slice(0, 60));
});

test("beállítások és névlista ellenőrzése", () => {
  assert.deepEqual(validPrefs({ napiNevek: true }), { ...ALL_OFF, napiNevek: true });
  assert.equal(validPrefs({}), null);
  assert.equal(validPrefs({ napiNevek: "igen" }), null);
  assert.equal(validPrefs({ napiNevek: true, rossz: true }), null);
  assert.equal(validPrefs([true]), null);
  assert.deepEqual(validNames(["Zoltán", "Zoltán", "Mátyás"]), ["Zoltán", "Mátyás"]);
  assert.deepEqual(validNames(undefined), []);
  assert.equal(validNames(["<script>"]), null);
  assert.equal(validNames(["zoltán"]), null);
  assert.equal(validNames("Zoltán"), null);
  assert.equal(validNames(Array(51).fill("Zoltán")), null);
});

test("CORS: csak a github.io és a helyi fejlesztői eredet", () => {
  assert.ok(allowedOrigin("https://menyuswin.github.io"));
  assert.ok(allowedOrigin("http://localhost:8000"));
  assert.equal(allowedOrigin("https://evil.github.io"), false);
  assert.equal(allowedOrigin("https://menyuswin.github.io.evil.com"), false);
  assert.equal(allowedOrigin("http://menyuswin.github.io"), false);
  assert.equal(allowedOrigin("null"), false);
});

// ---- HTTP végpontok ----
const ORIGIN = "https://menyuswin.github.io";
function post(path, body, headers = {}) {
  return new Request("https://nevnap-ertesito.example.workers.dev" + path, { method: "POST",
    headers: { Origin: ORIGIN, "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body) });
}

test("feliratkozás, névlista-frissítés, leiratkozás", async () => {
  const env = { SUBS: memoryKv(), VAPID_PUBLIC_KEY: "x" };
  const keys = await pushKeys();
  const base = { id: ID0, subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/a", keys, expirationTime: null },
    prefs: { kovetettAznap: true }, reggel: 8, este: null, nevek: ["Zoltán"] };
  let res = await worker.fetch(post("/subscribe", base), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const stored = env.SUBS.store.get("sub:" + ID0);
  assert.deepEqual(stored.metadata, { r: 8, e: null, p: 1 });
  assert.deepEqual(JSON.parse(stored.value).nevek, ["Zoltán"]);
  // változatlan beállítás: nincs újabb írás
  const puts = env.SUBS.ops.put;
  await worker.fetch(post("/subscribe", base), env);
  assert.equal(env.SUBS.ops.put, puts);
  // a követett nevek változása frissíti a tárolt listát
  await worker.fetch(post("/subscribe", { ...base, nevek: ["Zoltán", "Mátyás"] }), env);
  assert.deepEqual(JSON.parse(env.SUBS.store.get("sub:" + ID0).value).nevek, ["Zoltán", "Mátyás"]);
  res = await worker.fetch(post("/unsubscribe", { id: ID0 }), env);
  assert.equal(res.status, 200);
  assert.equal(env.SUBS.store.has("sub:" + ID0), false);
});

test("hibás kérések elutasítása", async () => {
  const env = { SUBS: memoryKv() };
  const keys = await pushKeys();
  const good = { id: ID0, subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/a", keys },
    prefs: { napiNevek: true }, reggel: 7, este: 18, nevek: [] };
  const cases = [
    [post("/subscribe", { ...good, reggel: 5 }), 400],
    [post("/subscribe", { ...good, este: 22 }), 400],
    [post("/subscribe", { ...good, reggel: 7.5 }), 400],
    [post("/subscribe", { ...good, id: "nem-uuid" }), 400],
    [post("/subscribe", { ...good, id: "0C000000-0000-4000-8000-00000000000A" }), 400],
    [post("/subscribe", { ...good, prefs: {} }), 400],
    [post("/subscribe", { ...good, nevek: ["Nincsilyen"] }), 400],
    [post("/subscribe", { ...good, subscription: { ...good.subscription, endpoint: "https://10.0.0.1/x" } }), 400],
    [post("/subscribe", { ...good, subscription: { ...good.subscription, keys: { p256dh: "AAAA", auth: "BBBB" } } }), 400],
    [post("/subscribe", "x".repeat(5000)), 413],
    [post("/subscribe", "{nem json"), 400],
    [post("/subscribe", good, { Origin: "https://evil.example" }), 403],
    [post("/subscribe", good, { "Content-Type": "text/plain" }), 415],
    [new Request("https://w.example/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(good) }), 403],
    [new Request("https://w.example/subscribe", { method: "GET", headers: { Origin: ORIGIN } }), 404],
    [post("/admin", good), 404]
  ];
  for (const [req, status] of cases) {
    const res = await worker.fetch(req, env);
    assert.equal(res.status, status, req.url + " " + status + " " + cases.findIndex(c => c[0] === req));
  }
  assert.equal(env.SUBS.store.size, 0);
});

test("próbaértesítés: ismeretlen azonosítónál 404, ismétlésnél 429", async () => {
  const env = { SUBS: memoryKv() };
  let res = await worker.fetch(post("/test", { id: ID0 }), env);
  assert.equal(res.status, 404);
  await addSub(env, ID0, { prefs: { napiNevek: true } });
  const rec = JSON.parse(env.SUBS.store.get("sub:" + ID0).value);
  rec.lastTest = Date.now() - 60000;
  await env.SUBS.put("sub:" + ID0, JSON.stringify(rec), { metadata: { r: 7, e: 18, p: 4 } });
  res = await worker.fetch(post("/test", { id: ID0 }), env);
  assert.equal(res.status, 429);
});
