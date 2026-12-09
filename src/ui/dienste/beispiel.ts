import { db } from '../../db/db';
import { importiereKartenpaket } from '../../domain/kartenpaket';
import { importierePdfMitText } from './pdfImport';
// Erfundene Beispieldaten (testdaten/) als gebündelte Dateien der App: liegen auf demselben Server und im Offline-Cache,
// es gibt also keinen fremden Netzaufruf. Zum Ausprobieren (z. B. mit der Lerngruppe), ohne eigene Unterlagen.
import paketUrl from '../../../testdaten/beispiel.kartenpaket.json?url';
import faelleUrl from '../../../testdaten/faelle.kartenpaket.json?url';
import reflexionUrl from '../../../testdaten/reflexion.kartenpaket.json?url';
import pdfUrl from '../../../testdaten/beispiel-unterlage.pdf?url';

export const BEISPIEL_PAKET_IDS = ['beispiel-gi', 'beispiel-faelle', 'beispiel-reflexion'];

export interface BeispielErgebnis { karten: number; pdf: boolean }

/** Lädt Beispielpaket, Übungsfälle, Reflexionsfragen und das Beispiel-PDF. Erneutes Laden legt nichts doppelt an. */
export async function ladeBeispiel(): Promise<BeispielErgebnis> {
  let karten = 0;
  for (const url of [paketUrl, faelleUrl, reflexionUrl]) {
    const antwort = await fetch(url);
    if (!antwort.ok) throw new Error('Beispieldaten nicht gefunden.');
    const r = await importiereKartenpaket(await antwort.text(), db);
    if (!r.ok) throw new Error(r.fehler.join(' '));
    karten += r.neu;
  }
  const pdf = await fetch(pdfUrl);
  if (!pdf.ok) return { karten, pdf: false };
  await importierePdfMitText(new Blob([await pdf.arrayBuffer()], { type: 'application/pdf' }), 'beispiel-unterlage.pdf');
  return { karten, pdf: true };
}
