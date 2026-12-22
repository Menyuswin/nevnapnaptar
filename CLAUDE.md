# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Kalendárium" (formerly "Névnapnaptár") — a Hungarian name-day calendar with national and Catholic holidays, a year overview, `.ics` export, printing, localStorage-based followed names, and opt-in push notifications via a small Cloudflare Worker (`worker/`). Static files, no package.json, no build step, no dependency beyond two Google Fonts. Served from the `/nevnapnaptar/` sub-path, so every URL in the HTML, manifest and service worker is **relative** — never start one with `/`.

- `kalendarium-core.js` — data (`NAMEDAYS`, holidays) and all date logic (Easter, leap-year rule, next occurrence, name/date search, `.ics` building). UMD-style: `window.Kalendarium` in the browser, `module.exports` in Node. No DOM access in here.
- `index.html` — styles, markup and the UI script (an IIFE that reads `window.Kalendarium` as `K`).
- `sw.js`, `manifest.webmanifest`, `icon.svg` (+ PNGs rendered from it: `icon-192/512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) — the installable/offline PWA.
- `nevek-bovitett.js` — extended name list (only the *additional*, non-main names per day, common year), generated from two hu.wikipedia lists. **CC BY-SA 4.0** (attribution in its header, the page footer and README.md) — unlike the rest of the repo. Loaded before the core (`window.KalendariumNevek` / `require` in Node); if it's missing the core still works with main names only.
- `tests/datum.test.js`, `tests/bovitett.test.js` — Node built-in test runner, no dependencies.
- `ertesites.js` — the "Értesítések" card (push subscribe/unsubscribe/test, settings sync). `worker/` — the Cloudflare Worker behind it (not served by GitHub Pages' app logic, deployed separately with Wrangler).

## Commands

Run locally:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Stop the server by its pid (no `pkill -f`).

Tests: `node --test tests/*.test.js worker/test/*.test.js` (pass files, not directories). UI changes still need a look in a browser at 390 px and desktop, light and dark. Note: `python3 -m http.server` does not send a `charset` in its `Content-Type` header, so if `<!doctype html>`/`<meta charset="utf-8">` (top of file) were ever removed, Hungarian accented characters would render as Windows-1252 mojibake under this exact server — this already happened once and was fixed; don't strip those two lines.

Deployment is GitHub Pages serving directly from the `main` branch root — a push to `main` is a push to production. Live URL: `https://menyuswin.github.io/nevnapnaptar/`.

## Architecture

**Name-day data**: `NAMEDAYS` is `{month: [ [names-for-day-1], ... ]}` — array index `day - 1`, describing a **common (non-leap) year**. Always read names through `K.getNames(year, month, day)`, never `NAMEDAYS` directly: in a leap year Feb 24 is the leap day (no names, `K.isLeapDay()`), and the Feb 24–28 names move one day later (Mátyás 25th … Elemér 29th). `baseDay()`/`actualDay()` convert between calendar days and the data's common-year days. `K.ENTRIES` / `K.UNIQUE_NAMES` are the search index; `K.occurrences(name, from)` gives every name-day of a name sorted by next occurrence, with the leap shift applied.

**Extended names.** `NAMEDAYS` (main names) is untouched and is the only thing the grid, hero card and upcoming list show. `K.getExtraNames(y,m,d)` (leap shift applied) feeds the collapsible "További névnapok" in the selected-day strip. `ENTRIES` carry `main: true|false`; `occurrences()` marks each date's `main`; `nextOccurrence()` returns the next **main** date if the name has one (search highlight, followed list), else the next date. `findNames()` uses precomputed normalized names and puts main names first. Followed-name logic uses a name's *own* days (`ownEntries` / `K.isOwnNameDay`): main days if it has any, otherwise all its extended days — so following "Zoltán" doesn't fire on its minor dates, and `.ics` export follows the same rule. The datalist (~2900 options) is filled on first focus of the search box. Regenerating the data: the build scripts lived in a scratchpad (W1 date list + W3 alphabetical list, union, wiki markup stripped, main names excluded); keep the header attribution if you redo it.

**Holiday data — three categories** (`nat` = munkaszüneti nap, `cat` = Catholic, `mem` = nemzeti emléknap/gyásznap, not a day off; `mem` dots are hollow rings in `--mem` blue so they differ in shape too). `MEMORIAL_FIXED` is `"m-d" → [label, firstYear]`, each with its legal basis in a comment; Hősök napja (last Sunday of May, from 2002) is computed by `isHeroesDay()`. In `.ics` their DESCRIPTION is "Nemzeti emléknap". Apr 16, Jun 16 and Aug 23 were deliberately left out (no Hungarian legal text found). Mar 15 and Oct 23 stay `nat`.

**Holiday data — the original two categories, fixed + movable, merged per day**:
- `NATIONAL_FIXED` / `CATHOLIC_FIXED`: plain objects keyed `"month-day"` → label string.
- `NATIONAL_MOVABLE` / `CATHOLIC_MOVABLE`: arrays of `[offsetFromEasterSunday, label]`. `easterSunday(year)` is the Meeus/Jones/Butcher algorithm; `movableMap(year, offsets)` resolves offsets to that year's actual dates and is memoized in `movableCache` (cache key includes which list it is — don't reuse the same key shape for a third movable list without adjusting it).
- `getHolidays(year, m, d)` collects from all four sources, then **merges entries whose label text is identical** (e.g. Dec 25 "Karácsony" is both a national and a Catholic entry — it becomes one chip with two colored dots) and keeps distinct labels separate (e.g. Dec 26 "Karácsony másnapja" vs "Szent István első vértanú" stay as two chips). Any new holiday source should feed into this same merge step, not bypass it.

**The `[hidden]` attribute is not enough on its own here.** Several elements (`.cal-grid`, `.weekrow`, `.selected-strip`, `.year-view`, `.followed-export`) have their own `display: grid|flex` CSS rule, which beats the UA stylesheet's `[hidden] { display: none }` on specificity grounds. There's a single consolidated rule (search for `[hidden]{ display:none !important; }`) that overrides this — if you add a new element that gets toggled via the `hidden` attribute and it doesn't visually disappear, it's missing from that rule, not a JS bug.

**Year view is a mode switch, not a separate page.** `renderCalendar()` (month grid) and `renderYearView()` (chronological list of the year's holidays only, grouped by month, no name-days) are mutually exclusive; `setMode()` toggles which is visible and repoints what `prev-btn`/`next-btn` do (month ± 1 vs. year ± 1). `view` (`{year, month}`) is the single source of truth for both modes. It is still written to `localStorage['kalendarium-view']` for compatibility, but **not read back**: the page always opens on the current month (or on the `#nap=`/`#nev=` target). "Today" (`todayY/M/D`) is re-read on `visibilitychange`, `focus` and once a minute; `onDayChange()` re-renders when the date has changed.

**Followed names and greetings are client-only.** `followed` (array of exact name strings) and an optional `reminderEmail` string live in `localStorage` (`kalendarium-followed`, `kalendarium-reminder-email`). The `#greet` block („Kit köszöntsek ma?”, `renderGreet()`) lists followed names with an own name-day today, tomorrow and in the next 7 days; its panel fills an editable template (texts in the `T` object, written by Codex), then share / copy / `mailto:` — nothing is sent by the site itself. The „felköszöntve” marks are in `localStorage['kalendarium-koszontve']` (`name|YYYY-MM-DD`, pruned after 30 days). Notes („Kinek?”) are shown next to the name but never put into the greeting.

**Push notifications (opt-in, server-side) — `ertesites.js` + `worker/`.** Added on an explicit, separately scoped request. Only when the visitor presses "Értesítések bekapcsolása" does data leave the browser: the push subscription (endpoint + keys), the chosen notification types, the morning (6–11) / evening (17–21) hour and the followed names go to the Cloudflare Worker `nevnap-ertesito` (KV `SUBS`, key `sub:<uuid>`, KV metadata `{r, e, p}` = hours + preference bitmask). "Kikapcsolás" deletes the record (`/unsubscribe`). Client state is `localStorage['kalendarium-ertesites']` (`id`, `on`, prefs, hours); the Worker URL and VAPID public key are the two constants at the top of `ertesites.js`. `toggleFollowed()` dispatches a `kalendarium-followed` document event and `window.KalendariumFollowed()` returns the list, so the server copy is re-synced (debounced) when the followed list changes. The Worker imports the root `kalendarium-core.js` (no copy of the data) — `worker/src/logika.js` builds one merged message per slot (morning = today's content, evening = tomorrow's), using `K.isOwnNameDay` / `K.getNames` / `K.getHolidays`, so leap-year shift and holiday merging come for free. Cron runs every 5 minutes; each run handles only the subscribers in its 1/12 shard (by id) and only in Budapest morning/evening hours; a `kor:<5-min slot>` KV key (TTL 1 day) stops a re-run from sending twice; 404/410 deletes the subscription. Tests: `node --test worker/test/ertesito.test.js`. Deploy steps are in `worker/README.md`; the VAPID private key is only in `worker/.dev.vars` (gitignored) and as a Wrangler secret. `sw.js` has the `push` / `notificationclick` handlers. Messages that mention a followed name (and the test push) carry `url: ./#koszontes=YYYY-MM-DD` (`greetUrl()`), which opens the greeting panel; an already open window receives it by `postMessage` (`kalendarium-open`).

**Star-toggle UI is event-delegated, not per-element listeners.** Name chips (`nameChipHtml()`) are re-created on every render (hero, selected-day strip, calendar cells all call it), so clicks are caught by a single delegated `document.addEventListener('click', ...)` that matches `.name-chip` / `.fl-remove` via `closest()`. Add new interactive chip-like elements through this same delegation point rather than attaching listeners after each render.

**Search and links.** `runSearch()` tries `K.parseDateQuery()` first ("márc 8", "03.08" = month.day, "2027-03-08"), then `K.findNames()` (exact → prefix → substring). One name: all its dates as buttons, the next one highlighted, a star chip and a share button. Several names: pick buttons (`.sr-pick`). Shareable links are `#nev=<name>` and `#nap=YYYY-MM-DD`; the hash is kept in sync with `history.replaceState` (no history spam) and read on load and on `hashchange`. All these buttons go through the single delegated click handler.

**`.ics` export and printing are both zero-backend, browser-native:** `K.buildHolidayIcs(year)` (holidays of the viewed year) and `K.buildFollowedIcs(names, {fromYear, years, alarms})` (followed names) produce RFC 5545 text: CRLF, `DTSTAMP`, folding at 75 octets (`icsFold`), escaping of `\ ; , newline` (`icsEscape`), stable UIDs (`nevnap-<slug>-<MMDD>@menyuswin.github.io`, holidays `unnep-<date>-<slug>@…`). Followed names are yearly all-day events (`RRULE:FREQ=YEARLY`) with `VALARM`s (`TRIGGER:PT9H` = that morning 9:00, `-PT6H` = 18:00 the evening before). Names on Feb 24–28 can't use a plain yearly rule because of the leap shift, so they get one separate event per year for 10 years (UID suffixed with the year). This calendar file is the real, serverless reminder; Google Calendar ignores imported `VALARM`s, Apple/Outlook honour them. Download is a `Blob` + temporary `<a download>`. Printing uses a `@media print` block that hides the search box, nav buttons and sidebar cards, leaving just the visible calendar/year-view content, and resets the colour variables to the light palette (`html:root:root:root` — it has to out-rank the dark-theme selectors) so dark mode still prints light; `window.print()` is the only JS involved.

**Keyboard focus survives re-renders.** Cells carry `data-date`; `renderCalendar()` remembers the focused cell's date and refocuses the new cell with the same date.

**PWA / service worker.** `sw.js` is network-first for HTML (so a new deploy is never stuck behind a cached page; offline falls back to the cached `index.html`) and stale-while-revalidate for the other own files and Google Fonts. When you add a new static file the page needs offline, add it to `CORE` and bump `VERSION` in `sw.js`. The icons are rendered from `icon.svg`; if you change it, re-render the PNGs (headless Chromium screenshot + PIL was used).

**Emoji choice matters for cross-platform rendering** — the print button intentionally uses `🖨️` (U+1F5A8 + VS16), not the visually-similar but poorly-supported `🖶` (U+1F5B6), which renders as a broken/tofu glyph on several platforms. If adding another icon-only button, check real-world font coverage before picking the codepoint.

## Mobil elrendezés és megjegyzések (2026-12-10)

- 760 px alatt a `.rail` `display:contents`, a sorrendet CSS `order` adja (mai nap, következő napok, naptár, beállítások). 480 px alatt a `#selected-strip` a koppintott sor alá kerül a rácsba; a rács ürítése előtt vissza kell tenni a `.cal-card`-ba.
- „Kinek?” megjegyzés: `localStorage[kalendarium-notes]`, másolata a `nevnap-jegyzetek` gyorsítótárban a service workernek. A szerverre nem kerül fel. A gyorsítótár neve szándékosan nem `kalendarium-` kezdetű, hogy verzióváltáskor ne törlődjön.

## Névjegyek (2026-12-21)

`nevjegyek.js` (tiszta logika, `tests/nevjegyek.test.js`): vCard-olvasás és keresztnév-egyeztetés. A felület a „Követett névnapok” kártyán: `navigator.contacts` (gyakorlatilag csak Android Chrome) vagy `.vcf` fájl. A névjegyek nem hagyják el a készüléket; a teljes nevek a megjegyzésbe kerülnek.

## Mentés és oldaltérkép (2026-12-21)

`mentes.js` (tiszta logika, `tests/mentes.test.js`): JSON-mentés és hozzáadó visszaállítás a „Követett névnapok” kártyán; a push-beállítás nincs benne. `sitemap.xml`-t a `tools/nevoldalak.mjs` írja.

## Telepítés és aláírássor (2026-12-21)

Az `#install-card` telepített (standalone) módban rejtve. A köszöntő aláírássora (`outgoing()`) alapból ki van kapcsolva (`kalendarium-alairas`), és csak a küldött/másolt szöveghez kerül hozzá.

## Névtörténetek (2026-12-21)

100 névoldal (`nev/*.html`), a névlista (`nev/index.html`) és `nevtortenet.js` **generált**: `node tools/nevoldalak.mjs` a `tools/nevtortenet.json` (szöveg, a Codex írta) és `tools/nevforras.json` (név → Wikipédia-szócikk) alapján; kézzel ne szerkeszd. A szövegek CC BY-SA 4.0 alattiak, az oldalak a forrásszócikkre mutatnak. A köszöntőbe illesztett mondatok megszólítás nélküliek (tegező és magázó sablonhoz is illeniük kell). A névre koppintás a történetre visz, a követés a csillag.

A „híres névviselők” lista a `tools/hiresek.json`-ból jön (nevenként legfeljebb 5 személy; a lista a Codexé (magyarok; ahol nincs magyar, külföldi is lehet, elsősorban magyar vonatkozással), ellenőrizve: létező magyar Wikipédia-szócikk, nem egyértelműsítő lap, az évszámok a Wikidatából). A `nap/*.html` (365 napi oldal, közös év) ugyanebből a generátorból jön (`tools/napfelirat.json` feliratok); történet nélküli névnél a névre koppintás a napi oldalra visz. Új személyt csak ugyanígy ellenőrizve vegyél fel; ha a Wikidata nem egyértelmű, évszám ne legyen.

## Saját dátumok (2026-12-21)

`sajat-datumok.js` (tiszta logika, `tests/sajat-datumok.test.js`): születésnap, évforduló, egyéb; `localStorage['kalendarium-datumok']`, a mentésfájlban `dates`. A köszöntő blokkban `d:<id>|<dátum>` kulccsal jelennek meg; feliratok az `SD` objektumban (Codex). Szerverre nem kerülnek. Még nincs: `.ics`, `BDAY` import, push (`docs/sajat-datumok-terv.md` 5–7.).

`nevnem.js` (generált, `tests/nevnem.test.js`): a nevek neme a Nyelvtudományi Kutatóközpont utónévlistáiból; a „Kinek?” mező példája (apu/anyu) ettől függ.

## Üzenetíró segéd (2026-12-22)

`uzenet.js` (tiszta logika, `tests/uzenet.test.js`): névragozás (-nak/-nek) és az üzenettár kiválasztása. Az üzenettár (`tools/uzenetek.json`, a Codex írta, JEV-es lektorálás után javítva) névnapra és születésnapra: 4 kapcsolat (család, barát, kollega, tisztelt = magázva) × 4 hangnem (meghitt, vicces, ünnepélyes, rövid) × 3 üzenet; a `feliratok` kulcs a felület szövege és az oldal bevezetője. `node tools/uzenetek.mjs` generálja az `uzenetek.js`-t, kézzel ne szerkeszd. A választott kapcsolat névenként, a hangnem általánosan a készüléken marad (`kalendarium-uzenet`). Évfordulóra és egyébre a régi sablonok maradnak. Új szöveget csak a Codex írjon, a Claude ellenőriz és beépít.

## Találkozók (2026-12-22)

`talalkozok.js` (tiszta logika, `tests/talalkozok.test.js`): `.ics` beolvasás (idézett CN, összefűzött sorok, TZID/UTC/lebegő idő, RRULE: napi/heti BYDAY/havi/éves, COUNT, UNTIL, EXDATE), a naptár tulajdonosának kiszűrése (a résztvevős alkalmak felében szereplő e-mail-cím vagy a megadott saját cím), a résztvevők keresztneve a `nevjegyek.js` `firstNames`-éből; résztvevő nélküli alkalomnál a címben álló fő keresztnév. Az egész napos, lemondott és felülírt (RECURRENCE-ID) alkalmak kimaradnak. Mentés: `kalendarium-talalkozok` (cím, idő, keresztnév; 14 napos ablak), `kalendarium-sajat-email`; szerverre nem megy. A köszöntő blokkban `m:<id>|<dátum>` kulccsal, „találkozó előtt/után” üzenettel (`talalkozo_elott`/`talalkozo_utana` az üzenettárban; a „utána” a találkozó vége után, aznap). Telefonról általában nem exportálható naptárfájl: ezért van kézi felvétel. Android share target és naptár-előfizetés (URL) még nincs: az URL szerveroldali letöltést kívánna.

## Beköszönő és irány (2026-12-22)

Zoltán iránya: az oldal az **üzenetek és jókívánságok oldala**; célja, hogy emlékeztessen, és segítsen szép, kedves üzeneteket küldeni barátoknak, ismerősöknek, szeretteknek (a névnap, születésnap, évforduló, találkozó csak az alkalom). A nyitóoldali beköszönő (`#welcome`, élesben 13119eb, sw v22) szövegét a Codex írta (`tools/uzenetek.json` `koszono` kulcs: eyebrow, cim, lead, pontok, gomb_ertem, lablec, meta_cim, meta_leiras); az `index.html` title/meta/og-ja is ebből van. Csak akkor látszik, ha nincs követett név, saját dátum vagy találkozó, és az „Értem” gomb elrejti (`kalendarium-koszono`). Szöveg csak a Codextől jöhet; újraíráskor a `tools/uzenetek.json`-t módosítsd, és `node tools/uzenetek.mjs`, majd az `index.html` megfelelő helyeit igazítsd.

## Nemzetközi testvérváltozatok (2026-12-22, nincsenek élesben)

Gépen, nem git (kivéve wish-en): `~/Projects/namenstag-de` (német, Wikipedia-alapú névnaplista, Ausztria), `~/Projects/fete-fr` (francia „Fête du jour”), `~/Projects/wish-en` (angol „Wishes”, nem névnap-alapú; privát repó Menyuswin/wish-en, élesben Cloudflare Pages: wish-en.pages.dev, noindex). Mindhárom anyanyelvi átnézésre vár. Döntés: a magyar oldalon valódi használati adat nélkül ne bővítsük (egy közönség, egy termék, egy csatorna).
