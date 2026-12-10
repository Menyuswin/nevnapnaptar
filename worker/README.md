# Kalendárium – névnap-értesítő (Cloudflare Worker)

Web Push értesítések a Kalendáriumhoz. A kliens a gyökér `ertesites.js`, a service worker `push` kezelője a `sw.js`-ben van. A névnap- és ünneplogikát a gyökér `kalendarium-core.js` adja (a Wrangler a csomagba fordítja), másolat nincs.

## Telepítés (egyszer)

A `worker/` mappából:

```sh
npx wrangler@4 kv namespace create SUBS      # a kapott id-t írd a wrangler.toml-ba
npx wrangler@4 secret put VAPID_PRIVATE_KEY  # értéke a worker/.dev.vars fájlban
npx wrangler@4 deploy
```

A cím `https://nevnap-ertesito.nyugatioldalon.workers.dev` lesz; ezt és a nyilvános kulcsot a gyökér `ertesites.js` elején lévő két konstans tartalmazza. Ellenőrzés: `GET /vapid-public-key`.

Teszt a repó gyökeréből: `node --test worker/test/ertesito.test.js`.

## Végpontok

| Végpont | Kérés |
| --- | --- |
| `GET /vapid-public-key` | `{ publicKey }` |
| `POST /subscribe` | `{ id, subscription, prefs, reggel, este, nevek }`. `prefs`: a hat kulcs (`kovetettAznap`, `kovetettElozo`, `napiNevek`, `munkaszunet`, `katolikus`, `emlek`) logikai értékkel, legalább egy igaz. `reggel` 6–11, `este` 17–21 (vagy `null`). `nevek`: legfeljebb 50, a naptárban létező név. Változatlan adatnál nincs KV-írás. |
| `POST /unsubscribe` | `{ id }`, törli a rekordot. |
| `POST /test` | `{ id }`, próbaértesítés, 10 percenként egy. |

POST csak `application/json`, legfeljebb 4096 bájt, kötelező `Origin` (`https://menyuswin.github.io` vagy `http://localhost|127.0.0.1|[::1]`). Push-cím csak az Apple, Google (FCM), Mozilla és Microsoft (WNS) https végpontja lehet.

## Ütemezés és korlátok

- A cron 5 percenként fut. Csak a budapesti 6–11 és 17–21 órában dolgozik; minden futás a feliratkozók azonosító szerinti 1/12 szeletét kezeli, így az üzenet a választott órán belül, a szelettől függő percben érkezik.
- Egy futás KV- és push-kéréseinek száma legfeljebb `MAX_ALKERES` (45; az ingyenes csomag 50 alkérést enged). Egy szeletből futásonként kb. 20 értesítés megy ki, tehát egy adott órát választók közül nagyjából 240 főig garantált a kézbesítés; e fölött a kimaradókat naplózza. Fizetős csomagon a `MAX_ALKERES` emelhető.
- KV ingyenes kvóta: napi 1000 írás és 1000 lista. Lista csak a 11 aktív órában, szeletenként legfeljebb egy (≤ 132/nap, ha 1000-nél kevesebb a feliratkozó). Írás: feliratkozás és beállítás-változás, próbaértesítés, valamint futásjelző kulcs csak olyan futásban, amelyben van küldendő üzenet (≤ 132/nap).
- Ismétlés elleni védelem: a `kor:<5 perces sáv>` kulcs. A KV végleges konzisztenciája miatt két, másodpercen belül párhuzamosan induló futás elvben mindkettő küldhet; ez közelítő garancia.
- A nyilvános `/subscribe` végpontot hitelesítés nélkül sok hamis azonosítóval el lehet árasztani, ami a napi írási kvótát kimerítheti. Ha ez előfordul, a Cloudflare sebességkorlátozó szabálya (WAF / Rate Limiting) kapcsolható be a Worker útvonalára.
