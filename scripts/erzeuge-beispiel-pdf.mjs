// Erzeugt testdaten/beispiel-unterlage.pdf: 20 erfundene Folien, ohne Abhängigkeiten.
import { writeFile } from 'node:fs/promises';

const SEITEN = 20;
const titel = (n) => `Beispiel-Unterlage - Folie ${n}`;
const zeilen = (n) => [
  `Erfundener Testinhalt fuer die OTA-Lern-App.`,
  `Diese Seite hat die Nummer ${n}.`,
  n === 18 ? 'Hier steht der Inhalt von Folie 18 (Magen).' : 'Kein echtes Schulmaterial.',
];

const objekte = [];
const neu = (inhalt) => { objekte.push(inhalt); return objekte.length; };
const katalog = neu(null);
const seitenBaum = neu(null);
const schrift = neu('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
const kinder = [];
for (let n = 1; n <= SEITEN; n++) {
  const text = [
    'BT /F1 28 Tf 60 500 Td (' + titel(n) + ') Tj ET',
    ...zeilen(n).map((z, i) => `BT /F1 16 Tf 60 ${440 - i * 28} Td (${z}) Tj ET`),
    'BT /F1 120 Tf 560 120 Td (' + n + ') Tj ET',
  ].join('\n');
  const strom = neu(`<< /Length ${Buffer.byteLength(text, 'latin1')} >>\nstream\n${text}\nendstream`);
  kinder.push(neu(`<< /Type /Page /Parent ${seitenBaum} 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 ${schrift} 0 R >> >> /Contents ${strom} 0 R >>`));
}
objekte[katalog - 1] = `<< /Type /Catalog /Pages ${seitenBaum} 0 R >>`;
objekte[seitenBaum - 1] = `<< /Type /Pages /Kids [${kinder.map((k) => `${k} 0 R`).join(' ')}] /Count ${SEITEN} >>`;

let pdf = '%PDF-1.4\n';
const versatz = [];
objekte.forEach((o, i) => { versatz.push(Buffer.byteLength(pdf, 'latin1')); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const xref = Buffer.byteLength(pdf, 'latin1');
pdf += `xref\n0 ${objekte.length + 1}\n0000000000 65535 f \n`;
pdf += versatz.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('');
pdf += `trailer\n<< /Size ${objekte.length + 1} /Root ${katalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
await writeFile(new URL('../testdaten/beispiel-unterlage.pdf', import.meta.url), Buffer.from(pdf, 'latin1'));
console.log('testdaten/beispiel-unterlage.pdf erzeugt');
