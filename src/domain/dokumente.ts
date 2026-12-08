import type { LernDb } from '../db/db';
import type { Dokument } from '../db/typen';
import { sha256Hex } from './hash';

export interface PdfImportErgebnis {
  dokument: Dokument;
  status: 'neu' | 'ersetzt' | 'vorhanden';
}

/**
 * Speichert ein PDF als Blob. `dateiname` bestimmt die Verknüpfung mit Karten
 * (quelle.dokumentDateiname); bei „PDF zuordnen“ wird der erwartete Name übergeben.
 */
export async function importierePdf(
  d: LernDb,
  datei: Blob,
  dateiname: string,
  seitenZaehlen: (daten: ArrayBuffer) => Promise<number>,
  jetzt: Date = new Date(),
): Promise<PdfImportErgebnis> {
  const daten = await datei.arrayBuffer();
  if (!istPdf(daten)) throw new Error(`„${dateiname}“ ist keine PDF-Datei.`);
  const sha256 = await sha256Hex(daten);
  const alt = await d.dokumente.where('dateiname').equals(dateiname).first();
  if (alt && alt.sha256 === sha256) return { dokument: alt, status: 'vorhanden' };
  const seiten = await seitenZaehlen(daten);
  const dokument: Dokument = {
    id: alt?.id ?? crypto.randomUUID(),
    titel: dateiname.replace(/\.pdf$/i, ''),
    dateiname,
    seiten,
    sha256,
    daten,
    importiertAm: jetzt.toISOString(),
    herkunft: 'schule',
  };
  await d.dokumente.put(dokument);
  return { dokument, status: alt ? 'ersetzt' : 'neu' };
}

export function istPdf(daten: ArrayBuffer): boolean {
  const kopf = new Uint8Array(daten.slice(0, 5));
  return String.fromCharCode(...kopf) === '%PDF-';
}
