// A névoldalak (nev/*.html) és a nevtortenet.js előállítása a tools/nevtortenet.json adataiból.
// Futtatás a repó gyökeréből: node tools/nevoldalak.mjs
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import K from '../kalendarium-core.js';

const data = JSON.parse(readFileSync('tools/nevtortenet.json', 'utf8'));
const sources = JSON.parse(readFileSync('tools/nevforras.json', 'utf8')); // név -> Wikipédia-szócikk címe
const L = data.feliratok;
const famous = existsSync('tools/hiresek.json') ? JSON.parse(readFileSync('tools/hiresek.json', 'utf8')) : { nevek: {} }; // ellenőrzött híres névviselők
const BASE = 'https://menyuswin.github.io/nevnapnaptar/';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (all, k) => (k in v ? v[k] : all));
const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '-');
const wiki = (t) => 'https://hu.wikipedia.org/wiki/' + encodeURIComponent(t.replace(/ /g, '_'));

const names = Object.keys(data.nevek).sort((a, b) => a.localeCompare(b, 'hu'));
if (new Set(names.map(slug)).size !== names.length) throw new Error('Ütköző fájlnév');

function days(name) {
  const seen = new Set();
  return K.occurrences(name, { year: 2027, month: 1, day: 1 }).filter((o) => o.main)
    .map((o) => K.MONTH_NAMES[o.month - 1] + ' ' + o.day + '.').filter((d) => !seen.has(d) && seen.add(d));
}

const page = (title, description, path, body) => `<!doctype html>
<html lang="hu">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${BASE}${path}">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400..700&family=Karla:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#EEF3F1;--surface:#fff;--ink:#17241F;--muted:#55665F;--line:#D5E0DB;--accent:#0B6E5B}
@media (prefers-color-scheme:dark){:root{--bg:#0E1F1C;--surface:#152A26;--ink:#E8F1EE;--muted:#9DB3AC;--line:#27423C;--accent:#3ECBA3}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Karla,system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:16px}
article{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:18px}
h1,h2{font-family:Fraunces,Georgia,serif;line-height:1.25;margin:0 0 10px}
h2{font-size:1.15rem;margin-top:20px}
a{color:var(--accent)}
.back,.follow{display:inline-block;padding:10px 0;font-weight:700}
.days,.source{color:var(--muted)}
.source{font-size:.82rem;margin-top:20px}
blockquote{margin:10px 0;padding:2px 0 2px 12px;border-left:3px solid var(--accent)}
ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:4px 16px}
ul a{display:inline-block;padding:8px 0}
ol{padding-left:22px}
ol li{margin:6px 0}
</style>
</head>
<body>
<main>
<a class="back" href="../index.html">← ${esc(L.vissza)}</a>
<article>
${body}
</article>
</main>
</body>
</html>
`;

function famousHtml(name) {
  if (!(famous.nevek[name] || []).length) return '';
  return `<h2>${esc(fill(famous.cim, { nev: name }))}</h2>
${famousList(name)}`;
}

function famousList(name) {
  const list = famous.nevek[name] || [];
  if (!list.length) return '';
  const years = (p) => (p.szuletett ? ` (${p.szuletett}–${p.meghalt || ''})` : '');
  return `<ol>
${list.map((p) => `<li><a href="${wiki(p.wiki)}">${esc(p.nev)}</a> – ${esc(p.leiras)}${years(p)}</li>`).join('\n')}
</ol>
`;
}

rmSync('nev', { recursive: true, force: true });
mkdirSync('nev');
for (const name of names) {
  const e = data.nevek[name], title = sources[name];
  const body = `<h1>${esc(fill(L.oldal_cim, { nev: name }))}</h1>
<p class="days">${esc(days(name).join(' · '))}</p>
<a class="follow" href="../index.html#nev=${encodeURIComponent(name)}">☆ ${esc(L.kovetes)}</a>
<h2>${esc(L.eredet_cim)}</h2>
${e.tortenet.map((p) => `<p>${esc(p)}</p>`).join('\n')}
${famousHtml(name)}<h2>${esc(L.idezet_cim)}</h2>
${e.idezetek.map((q) => `<blockquote>${esc(q)}</blockquote>`).join('\n')}
<p class="source"><a href="${wiki(title)}">${esc(fill(L.forras, { cim: title }))}</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.hu">CC BY-SA 4.0</a></p>
<a class="back" href="index.html">${esc(L.nevlista_cim)}</a>`;
  writeFileSync(`nev/${slug(name)}.html`, page(fill(L.oldal_cim, { nev: name }) + ' – Kalendárium', fill(L.meta_leiras, { nev: name }), `nev/${slug(name)}.html`, body));
}
const list = (g) => '<ul>' + names.filter((n) => data.nevek[n].nem === g)
  .map((n) => `<li><a href="${slug(n)}.html">${esc(n)}</a></li>`).join('') + '</ul>';
writeFileSync('nev/index.html', page(L.nevlista_cim + ' – Kalendárium', L.nevlista_cim, 'nev/',
  `<h1>${esc(L.nevlista_cim)}</h1>\n<h2>${esc(L.noi_nevek)}</h2>\n${list('noi')}\n<h2>${esc(L.ferfi_nevek)}</h2>\n${list('ferfi')}`));

// napi oldalak (nap/hh-nn.html): közös év 365 napja
const N = JSON.parse(readFileSync('tools/napfelirat.json', 'utf8'));
const pad = (x) => String(x).padStart(2, '0');
const all = [];
for (let m = 1; m <= 12; m++) for (let d = 1; d <= new Date(2027, m, 0).getDate(); d++) all.push({ m, d, id: pad(m) + '-' + pad(d), date: K.MONTH_NAMES[m - 1] + ' ' + d + '.', names: [] });
const home = {}; // név -> az első olyan nap, amikor fő névnap
for (const n of K.UNIQUE_NAMES) for (const o of K.occurrences(n, { year: 2027, month: 1, day: 1 })) {
  if (!o.main || o.year !== 2027) continue;
  const day = all.find((x) => x.m === o.month && x.d === o.day);
  if (!day.names.includes(n)) day.names.push(n);
  if (!home[n] || day.id < home[n]) home[n] = day.id;
}
rmSync('nap', { recursive: true, force: true });
mkdirSync('nap');
all.forEach((day, i) => {
  const prev = all[(i + all.length - 1) % all.length], next = all[(i + 1) % all.length];
  const v = { datum: day.date, nevek: day.names.join(', ') };
  const raw = day.names.length ? fill(N.cim, v) : day.date;
  const head = raw[0].toUpperCase() + raw.slice(1);
  const body = `<h1>${esc(head)}</h1>
${day.names.map((n) => `<h2>${esc(n)}</h2>
<a class="follow" href="../index.html#nev=${encodeURIComponent(n)}">☆ ${esc(L.kovetes)}</a>${data.nevek[n] ? ` · <a class="follow" href="../nev/${slug(n)}.html">${esc(N.tortenet_link)}</a>` : ''}
${famousList(n)}`).join('\n')}
<p><a class="back" href="${prev.id}.html">← ${esc(fill(N.elozo, { datum: prev.date }))}</a><br><a class="back" href="${next.id}.html">${esc(fill(N.kovetkezo, { datum: next.date }))} →</a></p>
<a class="back" href="index.html">${esc(N.lista_cim)}</a>`;
  writeFileSync(`nap/${day.id}.html`, page(head + ' – Kalendárium', day.names.length ? fill(N.meta, v) : head, `nap/${day.id}.html`, body));
});
writeFileSync('nap/index.html', page(N.lista_cim + ' – Kalendárium', N.lista_cim, 'nap/', `<h1>${esc(N.lista_cim)}</h1>
${K.MONTH_NAMES.map((mn, m) => `<h2>${esc(mn)}</h2>\n<ul>${all.filter((x) => x.m === m + 1).map((x) => `<li><a href="${x.id}.html">${x.d}. ${esc(x.names.join(', '))}</a></li>`).join('')}</ul>`).join('\n')}`));

// oldaltérkép (a Search Console-ban kell beküldeni: github.io alatt az alkönyvtári robots.txt nem számít)
const urls = ['', 'nev/', ...names.map((n) => `nev/${slug(n)}.html`), 'nap/', ...all.map((x) => `nap/${x.id}.html`)];
writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${BASE}${u}</loc></url>`).join('\n')}
</urlset>
`);

const app = { feliratok: { idezet_valaszto: L.idezet_valaszto, idezet_nincs: L.idezet_nincs }, nevek: {} };
for (const [n, id] of Object.entries(home)) app.nevek[n] = { url: `nap/${id}.html`, idezetek: [] };
for (const n of names) app.nevek[n] = { url: `nev/${slug(n)}.html`, idezetek: data.nevek[n].idezetek };
writeFileSync('nevtortenet.js', `// Generált fájl (tools/nevoldalak.mjs). Forrás: magyar Wikipédia, átfogalmazva, CC BY-SA 4.0.
window.KalendariumTortenet = ${JSON.stringify(app)};
`);
console.log(names.length + ' névoldal és ' + all.length + ' napi oldal elkészült');
