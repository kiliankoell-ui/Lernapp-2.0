// Erzeugt testdaten/beispiel-unterlage.pdf aus testdaten/beispiel-folien.json – erfundene Folien,
// ohne Abhängigkeiten. Seiten 1–20: Phase 1; ab Seite 21 Muster für den Regel-Import (Phase 2).
import { readFile, writeFile } from 'node:fs/promises';

const { seiten } = JSON.parse(await readFile(new URL('../testdaten/beispiel-folien.json', import.meta.url), 'utf8'));

// WinAnsiEncoding: Latin-1 plus typografische Zeichen
const WIN_ANSI = { '–': 0x96, '—': 0x97, '•': 0x95, '„': 0x84, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '…': 0x85 };
function kodiere(text) {
  const bytes = [];
  for (const z of text) {
    const c = WIN_ANSI[z] ?? z.codePointAt(0);
    if (c > 255) throw new Error(`Zeichen nicht darstellbar: ${z}`);
    if (z === '(' || z === ')' || z === '\\') bytes.push(0x5c);
    bytes.push(c);
  }
  return Buffer.from(bytes).toString('latin1');
}

const objekte = [];
const neu = (inhalt) => { objekte.push(inhalt); return objekte.length; };
const katalog = neu(null);
const seitenBaum = neu(null);
const schrift = neu('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
const kinder = [];
seiten.forEach((zeilen, i) => {
  const n = i + 1;
  const [titel, ...rest] = zeilen;
  const fuss = rest.filter((z) => z.startsWith('Kurs '));
  const inhalt = rest.filter((z) => !z.startsWith('Kurs '));
  const text = [
    `BT /F1 28 Tf 60 500 Td (${kodiere(titel)}) Tj ET`,
    ...inhalt.map((z, j) => `BT /F1 16 Tf 60 ${440 - j * 28} Td (${kodiere(z)}) Tj ET`),
    ...fuss.map((z) => `BT /F1 10 Tf 60 30 Td (${kodiere(z)}) Tj ET`),
    `BT /F1 120 Tf 560 120 Td (${n}) Tj ET`,
  ].join('\n');
  const strom = neu(`<< /Length ${Buffer.byteLength(text, 'latin1')} >>\nstream\n${text}\nendstream`);
  kinder.push(neu(`<< /Type /Page /Parent ${seitenBaum} 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 ${schrift} 0 R >> >> /Contents ${strom} 0 R >>`));
});
objekte[katalog - 1] = `<< /Type /Catalog /Pages ${seitenBaum} 0 R >>`;
objekte[seitenBaum - 1] = `<< /Type /Pages /Kids [${kinder.map((k) => `${k} 0 R`).join(' ')}] /Count ${seiten.length} >>`;

let pdf = '%PDF-1.4\n';
const versatz = [];
objekte.forEach((o, i) => { versatz.push(Buffer.byteLength(pdf, 'latin1')); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const xref = Buffer.byteLength(pdf, 'latin1');
pdf += `xref\n0 ${objekte.length + 1}\n0000000000 65535 f \n`;
pdf += versatz.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('');
pdf += `trailer\n<< /Size ${objekte.length + 1} /Root ${katalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
await writeFile(new URL('../testdaten/beispiel-unterlage.pdf', import.meta.url), Buffer.from(pdf, 'latin1'));
console.log(`testdaten/beispiel-unterlage.pdf erzeugt (${seiten.length} Seiten)`);
