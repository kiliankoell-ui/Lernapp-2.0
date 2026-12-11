// Veröffentlichen: prüft vor dem Deploy, dass die Version in src/neuigkeiten.json zum Release passt,
// und gibt die Release-Notiz als Markdown aus.
//   node scripts/release.mjs pruefen v1.1.0   → Fehler, wenn die oberste Version nicht 1.1.0 ist oder kein Datum hat
//   node scripts/release.mjs notiz v1.1.0     → Markdown für den GitHub-Release
import { readFileSync } from 'node:fs';

const [befehl, tag = ''] = process.argv.slice(2);
const { versionen } = JSON.parse(readFileSync(new URL('../src/neuigkeiten.json', import.meta.url), 'utf8'));
const version = tag.replace(/^v/, '');
const eintrag = versionen.find((v) => v.version === version);

function fehler(text) { console.error(text); process.exit(1); }

if (!/^\d+\.\d+\.\d+$/.test(version)) fehler(`Ungültiger Tag „${tag}“ – erwartet z. B. v1.1.0`);
if (!eintrag) fehler(`Version ${version} steht nicht in src/neuigkeiten.json`);
if (befehl === 'pruefen') {
  if (versionen[0].version !== version) fehler(`Oberste Version in src/neuigkeiten.json ist ${versionen[0].version}, nicht ${version}`);
  if (!eintrag.datum) fehler(`Version ${version} hat noch kein Datum (noch nicht zum Veröffentlichen freigegeben)`);
  console.log(`Version ${version} vom ${eintrag.datum}: ${eintrag.punkte.length} Punkte – ok`);
} else if (befehl === 'notiz') {
  console.log(eintrag.punkte.map((p) => `- ${p}`).join('\n'));
} else fehler('Befehl: pruefen | notiz');
