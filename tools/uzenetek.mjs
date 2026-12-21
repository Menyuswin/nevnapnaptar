// tools/uzenetek.json (a Codex írta) -> uzenetek.js. Futtatás: node tools/uzenetek.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const lib = JSON.parse(readFileSync(new URL('./uzenetek.json', import.meta.url), 'utf8'));
const out = '// Generált fájl (tools/uzenetek.mjs); kézzel ne szerkeszd.\n' +
  'window.KalendariumUzenetek = ' + JSON.stringify(lib, null, 1).replace(/<\//g, '<\\/') + ';\n';
writeFileSync(new URL('../uzenetek.js', import.meta.url), out);
console.log('uzenetek.js kész');
