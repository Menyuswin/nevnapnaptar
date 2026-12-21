# Saját dátumok – terv (2026-12-21, 1–4. lépés kész, élesítés még nincs)

## Cél
Születésnap, házassági évforduló és egyéb alkalom is megjelenjen a „Kit köszöntsek ma?” blokkban, a névnapok mellett.

## Adat (csak a készüléken)
`localStorage['kalendarium-datumok']`:
`[{id, tipus: 'szuletesnap'|'evfordulo'|'egyeb', nev, ho, nap, ev?, megjegyzes?}]`
- Az év elhagyható; ha megvan, kiírjuk, hányadik alkalom.
- Február 29.: nem szökőévben február 28-án jelenik meg.
- A megjegyzés nem kerül a köszöntő szövegébe (mint a „Kinek?”).

## Lépések
1. `sajat-datumok.js` (tiszta logika, DOM nélkül) + `tests/sajat-datumok.test.js`: ellenőrzés, következő alkalom, hányadik, február 29.
2. Felület: „Saját dátumok” kártya (hozzáadás, szerkesztés, törlés), a lista a következő alkalom szerint rendezve.
3. Köszöntés: a ma, holnap és 7 napon belüli tételek a névnapokkal együtt; alkalmankénti sablonok (szöveg: Codex); „felköszöntve” jelölés tételenként.
4. Mentés és visszaállítás: a `mentes.js` tartalmazza a dátumokat is, régi mentés továbbra is betölthető.
5. Naptárfájl: évente ismétlődő `.ics` esemény, egy héttel és egy nappal előtti jelzéssel.
6. Névjegyek: `.vcf` fájlból a `BDAY` mező átvétele. A telefonos névjegyválasztó születésnapot nem ad át.
7. Értesítés (külön lépés, Worker-módosítás): a szerver csak hónapot, napot és véletlen azonosítót kap; a nevet és az alkalmat a service worker a készüléken teszi a szövegbe. Előjelzés: 7 és 1 nappal előtte.

Sorrend: 1–4 egyben élesíthető, 5–6 utána, 7 utoljára (telefonos próbával).
