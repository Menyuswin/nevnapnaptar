// Kalendárium névnap-értesítő: Web Push feliratkozás (KV) és 5 percenkénti cron.
import { decodeKey, receiverKey, sendPush } from "./webpush.js";
import { allowedOrigin, buildMessage, EVENING_HOURS, localParts, MORNING_HOURS, needsNames, prefsMask, shardOf, shardOfTime, slotFor, validEndpoint, validNames, validPrefs, greetUrl } from "./logika.js";

const routes = new Set(["/subscribe", "/unsubscribe", "/test"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BODY_LIMIT = 4096;
const TEST_INTERVAL = 10 * 60000;
const RUN_MARK_TTL = 86400; // a futásjelző kulcs egy nap után magától törlődik

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function intIn(value, allowed, name) {
  if (value === null) return null; // az adott napszak kikapcsolva
  if (!Number.isInteger(value) || !allowed.includes(value)) throw new HttpError(400, "Hibás " + name);
  return value;
}

// Bemenet → tárolt rekord. Minden mezőt ellenőriz, ismeretlen mezőt nem tárol.
export async function subscriptionData(data) {
  const { subscription } = data;
  if (!subscription || typeof subscription !== "object" || !validEndpoint(subscription.endpoint))
    throw new HttpError(400, "Hibás push endpoint");
  const { p256dh, auth } = subscription.keys ?? {};
  try {
    decodeKey(auth, 16);
    await receiverKey(p256dh);
  } catch { throw new HttpError(400, "Hibás feliratkozási kulcsok"); }
  const prefs = validPrefs(data.prefs);
  if (!prefs) throw new HttpError(400, "Hibás vagy üres értesítési beállítás");
  const reggel = intIn(data.reggel ?? null, MORNING_HOURS, "reggel");
  const este = intIn(data.este ?? null, EVENING_HOURS, "este");
  const nevek = validNames(data.nevek);
  if (!nevek) throw new HttpError(400, "Hibás névlista");
  return { subscription: { endpoint: subscription.endpoint, keys: { p256dh, auth } }, prefs, reggel, este, nevek };
}

export function metadataOf(record) {
  return { r: record.reggel, e: record.este, p: prefsMask(record.prefs) };
}

export async function readJson(request) {
  if (Number(request.headers.get("Content-Length")) > BODY_LIMIT) throw new HttpError(413, "Túl nagy kérés");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Üres kérés");
  const buffer = new Uint8Array(BODY_LIMIT);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > BODY_LIMIT) {
        await reader.cancel();
        throw new HttpError(413, "Túl nagy kérés");
      }
      buffer.set(value, length);
      length += value.length;
    }
  } finally { reader.releaseLock(); }
  try {
    const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)));
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch { /* lent jelezzük */ }
  throw new HttpError(400, "JSON objektum szükséges");
}

// true = kézbesítve, false = a feliratkozás megszűnt (törölve)
async function deliver(record, env, key, message) {
  const status = await sendPush(record.subscription, env, message);
  if (status === 404 || status === 410) {
    await env.SUBS.delete(key);
    return false;
  }
  if (status < 200 || status >= 300) throw new HttpError(502, "A push szolgáltató elutasította az üzenetet (" + status + ")");
  return true;
}

async function handle(request, env) {
  const headers = { Vary: "Origin", "Cache-Control": "no-store" };
  const json = (body, status = 200) => Response.json(body, { status, headers });
  try {
    const origin = request.headers.get("Origin");
    if (origin !== null) {
      if (!allowedOrigin(origin)) throw new HttpError(403, "Tiltott origin");
      headers["Access-Control-Allow-Origin"] = origin;
    }
    const path = new URL(request.url).pathname;
    const method = path === "/vapid-public-key" ? "GET" : routes.has(path) ? "POST" : null;
    if (method && request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...headers, "Access-Control-Max-Age": "86400",
        "Access-Control-Allow-Methods": method + ", OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
    }
    if (method !== request.method) throw new HttpError(404, "Ismeretlen végpont");
    if (method === "GET") return json({ publicKey: env.VAPID_PUBLIC_KEY });
    // A böngészőn kívüli (Origin nélküli) POST-ot is elutasítjuk: a kliens mindig küld Origint.
    if (origin === null) throw new HttpError(403, "Hiányzó origin");
    if (!/^application\/json\b/i.test(request.headers.get("Content-Type") || ""))
      throw new HttpError(415, "JSON kérés szükséges");
    const data = await readJson(request);
    if (typeof data.id !== "string" || !uuid.test(data.id)) throw new HttpError(400, "Hibás azonosító");
    const key = "sub:" + data.id;
    const kv = env.SUBS;
    if (path === "/unsubscribe") {
      await kv.delete(key);
    } else if (path === "/subscribe") {
      const next = await subscriptionData(data);
      const old = await kv.get(key, "json");
      next.lastTest = old?.lastTest ?? null;
      // Változatlan beállításnál nincs KV-írás (napi írási kvóta).
      if (!old || JSON.stringify(old) !== JSON.stringify(next))
        await kv.put(key, JSON.stringify(next), { metadata: metadataOf(next) });
    } else {
      const record = await kv.get(key, "json");
      if (!record) throw new HttpError(404, "Ismeretlen feliratkozás");
      const now = Date.now();
      if (record.lastTest != null && now - record.lastTest < TEST_INTERVAL)
        throw new HttpError(429, "Próbaértesítés 10 percenként egyszer kérhető");
      record.lastTest = now;
      await kv.put(key, JSON.stringify(record), { metadata: metadataOf(record) });
      if (!await deliver(record, env, key, { title: "Kalendárium", body: "Megérkezett a próbaértesítés.", tag: "proba", url: greetUrl(localParts(now)) }))
        throw new HttpError(410, "Megszűnt feliratkozás");
    }
    return json({ ok: true });
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error("Worker API hiba", error?.name);
    return json({ error: "Belső kiszolgálóhiba" }, 500);
  }
}

// Egy cron-futás. A cron 5 percenként jön; csak a reggeli/esti órákban dolgozik,
// és csak az azonosítójuk szerint ehhez az 5 perces szelethez tartozó feliratkozókkal.
// Visszaadja, hány értesítés ment ki (teszteléshez).
export async function runScheduled(env, now, send = sendPush) {
  const local = localParts(now);
  if (!MORNING_HOURS.includes(local.hour) && !EVENING_HOURS.includes(local.hour)) return 0;
  const shard = shardOfTime(now);
  const budget = Number(env.MAX_ALKERES) || 45;
  let ops = 0;
  const due = [];
  let cursor;
  do {
    const page = await env.SUBS.list({ prefix: "sub:", cursor });
    ops++;
    for (const { name, metadata } of page.keys) {
      if (!metadata || shardOf(name.slice(4)) !== shard) continue;
      const slot = slotFor(metadata, local);
      if (!slot) continue;
      // névtől független tartalom sincs és nevek sem kellenek: a rekordot be sem olvassuk
      if (!needsNames(metadata.p, slot) && !buildMessage(metadata.p, null, slot, local)) continue;
      due.push({ name, slot });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && ops < budget);
  if (!due.length) return 0;

  // Ismétlés elleni védelem: ugyanarra az 5 perces időpontra csak egy futás küld.
  const mark = "kor:" + Math.floor(now / 300000);
  if (await env.SUBS.get(mark)) return 0;
  await env.SUBS.put(mark, "1", { expirationTtl: RUN_MARK_TTL });
  ops += 2;

  let sent = 0;
  for (let i = 0; i < due.length; i++) {
    const { name, slot } = due[i];
    if (ops + 3 > budget) { // get + küldés + esetleges törlés
      console.error("Alkérés-keret kimerült, kimaradt:", due.length - i);
      break;
    }
    try {
      ops++;
      const record = await env.SUBS.get(name, "json");
      if (!record) continue;
      const message = buildMessage(prefsMask(record.prefs), record.nevek, slot, local);
      if (!message) continue;
      ops++;
      const status = await send(record.subscription, env, message);
      if (status === 404 || status === 410) { ops++; await env.SUBS.delete(name); }
      else if (status >= 200 && status < 300) sent++;
      else console.error("Push szolgáltatói hiba", status);
    } catch (error) { console.error("Ütemezett értesítő hibája", error?.message); }
  }
  return sent;
}

export default {
  fetch: handle,
  async scheduled(controller, env) {
    await runScheduled(env, controller.scheduledTime);
  }
};
