// Regel-Check an einem echten PDF (Bauauftrag Phase 3 §3.1). Nutzt dieselben Funktionen wie die App.
//   npm run regelcheck -- lokal/unterlage.pdf [--seed 42]   → Bericht lokal/regelcheck-<datum>.md
//   npm run regelcheck -- --auswerten lokal/regelcheck-<datum>.md   → zählt [ok]/[ändern]/[weg]
// Der Bericht enthält Folientext und gehört deshalb nur nach lokal/ (nie committen).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const args = process.argv.slice(2);
const wurzel = resolve(import.meta.dirname, '..');

if (args[0] === '--auswerten') {
  const text = readFileSync(resolve(args[1] ?? ''), 'utf8');
  const abschnitt = (titel) => (text.split(`## ${titel}`)[1] ?? '').split('\n## ')[0];
  const zaehle = (t, m) => (t.match(new RegExp(`^- \\[${m}\\]`, 'gm')) ?? []).length;
  const s = abschnitt('Stichprobe');
  const ok = zaehle(s, 'ok'), aendern = zaehle(s, 'ändern'), weg = zaehle(s, 'weg'), offen = zaehle(s, ' ');
  const markiert = ok + aendern + weg;
  console.log(`Stichprobe markiert: ${markiert} (offen: ${offen}) · ok: ${ok} · ändern: ${aendern} · weg: ${weg}`);
  if (markiert) console.log(`Ohne Änderung annehmbar: ${(100 * ok / markiert).toFixed(1)} % (Ziel ≥ 70 %)`);
  const w = abschnitt('Widersprüche');
  console.log(`Widersprüche: echt ${zaehle(w, 'echt')} · falsch ${zaehle(w, 'falsch')} (Ziel 0) · offen ${zaehle(w, ' ')}`);
  process.exit(0);
}

const pdfPfad = args.find((a) => !a.startsWith('--'));
if (!pdfPfad) { console.error('Aufruf: npm run regelcheck -- <pdf> [--seed n]'); process.exit(1); }
const seedIndex = args.indexOf('--seed');
const seed = seedIndex >= 0 ? Number(args[seedIndex + 1]) : 20261209;

const { module: regel } = await runnerImport(resolve(wurzel, 'src/domain/regelcheck.ts'), { root: wurzel, logLevel: 'error' });
const { module: bild } = await runnerImport(resolve(wurzel, 'src/domain/bildflaeche.ts'), { root: wurzel, logLevel: 'error' });
const seiten = [];
if (pdfPfad.endsWith('.json')) {
  // Erfundene Struktur-Seiten (testdaten/folien-struktur.json): Seiten als Zeilenlisten
  const { seiten: roh } = JSON.parse(readFileSync(resolve(pdfPfad), 'utf8'));
  roh.forEach((s, i) => seiten.push(Array.isArray(s) ? { seite: i + 1, zeilen: s } : { seite: i + 1, ...s }));
} else {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const daten = new Uint8Array(readFileSync(resolve(pdfPfad)));
  const dok = await pdfjs.getDocument({ data: daten, standardFontDataUrl: resolve(wurzel, 'node_modules/pdfjs-dist/standard_fonts') + '/', verbosity: 0 }).promise;
  for (let n = 1; n <= dok.numPages; n++) {
    const seite = await dok.getPage(n);
    const inhalt = await seite.getTextContent();
    const breite = seite.getViewport({ scale: 1 }).width;
    const vp = seite.getViewport({ scale: 1 });
    const s = regel.seiteAusTextinhalt(n, inhalt.items, breite);
    try {
      const ops = await seite.getOperatorList();
      const O = pdfjs.OPS;
      s.bild = Math.round(bild.groessterBildAnteil(ops.fnArray, ops.argsArray, { save: O.save, restore: O.restore, transform: O.transform,
        paintFormXObjectBegin: O.paintFormXObjectBegin, paintFormXObjectEnd: O.paintFormXObjectEnd,
        bilder: [O.paintImageXObject, O.paintInlineImageXObject, O.paintImageMaskXObject] }, vp.width * vp.height) * 100) / 100;
    } catch { /* ohne Bildangabe */ }
    seiten.push(s);
    seite.cleanup();
  }
  await dok.loadingTask.destroy();
}

const bericht = regel.regelcheckBericht(seiten, { seed, datei: pdfPfad.split('/').pop(), jetzt: new Date() });
mkdirSync(resolve(wurzel, 'lokal'), { recursive: true });
const datum = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const ziel = resolve(wurzel, `lokal/regelcheck-${datum}.md`);
writeFileSync(ziel, bericht.text);
console.log(bericht.zahlenText);
console.log(`\nBericht: ${ziel}`);
