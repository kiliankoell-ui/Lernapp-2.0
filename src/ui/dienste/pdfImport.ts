import { db } from '../../db/db';
import { importierePdf, type PdfImportErgebnis } from '../../domain/dokumente';
import { hatSeitentexte, speichereSeitentexte } from '../../domain/seitentexte';
// pdf.js erst bei Bedarf laden (eigener Teil im Build)
const pdf = () => import('../../pdf/pdf');

/** PDF importieren und den Text der Seiten auslesen (für Regel-Import und Suche). */
export async function importierePdfMitText(datei: Blob, dateiname: string): Promise<PdfImportErgebnis> {
  const r = await importierePdf(db, datei, dateiname, async (d) => (await pdf()).zaehleSeiten(d));
  if (r.status !== 'vorhanden' || !(await hatSeitentexte(db, r.dokument.id))) {
    await liesTextAus(r.dokument.id);
  }
  return r;
}

export async function liesTextAus(dokumentId: string, fortschritt?: (seite: number, gesamt: number) => void): Promise<number> {
  const dok = await db.dokumente.get(dokumentId);
  if (!dok) return 0;
  try {
    const zeilen = await (await pdf()).leseSeitenZeilen(dok.daten, fortschritt);
    await speichereSeitentexte(db, dok.id, zeilen);
    return zeilen.length;
  } catch {
    return 0; // Text auslesen ist ein Zusatz; die Folie bleibt nutzbar.
  }
}
