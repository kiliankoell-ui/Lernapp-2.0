import * as pdfjs from 'pdfjs-dist';
export { TextLayer } from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { stueckeZuZeilen, zeilenUndLayout, type TextStueck } from '../domain/textzeilen';
import type { ZeilenLayout } from '../domain/regelimport';
import { groessterBildAnteil, type BildOps } from '../domain/bildflaeche';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function lokaleUrl(pfad: string): string {
  return new URL(`pdfjs/${pfad}`, document.baseURI).href;
}

/** Öffnet ein PDF aus Bytes – ohne Netzwerkzugriffe (Schriften/WASM lokal). */
export async function oeffnePdf(daten: ArrayBuffer): Promise<PDFDocumentProxy> {
  return pdfjs.getDocument({
    data: new Uint8Array(daten.slice(0)), // Kopie: pdf.js überträgt den Puffer an den Worker
    standardFontDataUrl: lokaleUrl('standard_fonts/'),
    wasmUrl: lokaleUrl('wasm/'),
    enableXfa: false,
  }).promise;
}

const offen = new Map<string, Promise<PDFDocumentProxy>>();

/** Hält geöffnete Dokumente im Speicher, damit das Blättern zwischen Karten schnell bleibt. */
export function pdfAusDaten(schluessel: string, daten: ArrayBuffer): Promise<PDFDocumentProxy> {
  let p = offen.get(schluessel);
  if (!p) {
    p = oeffnePdf(daten);
    p.catch(() => offen.delete(schluessel));
    offen.set(schluessel, p);
  }
  return p;
}

export function vergissPdf(schluessel?: string): void {
  if (schluessel === undefined) {
    for (const p of offen.values()) p.then((d) => d.loadingTask.destroy()).catch(() => {});
    offen.clear();
    return;
  }
  offen.get(schluessel)?.then((d) => d.loadingTask.destroy()).catch(() => {});
  offen.delete(schluessel);
}

export async function zaehleSeiten(daten: ArrayBuffer): Promise<number> {
  const dok = await oeffnePdf(daten);
  try { return dok.numPages; } finally { await dok.loadingTask.destroy(); }
}

/** Liest den Text jeder Seite als Zeilen (für Regel-Import, Suche und KI). */
export interface SeitenZeilen { zeilen: string[]; layout: ZeilenLayout[]; bild?: number }

const BILD_OPS: BildOps = {
  save: pdfjs.OPS.save, restore: pdfjs.OPS.restore, transform: pdfjs.OPS.transform,
  paintFormXObjectBegin: pdfjs.OPS.paintFormXObjectBegin, paintFormXObjectEnd: pdfjs.OPS.paintFormXObjectEnd,
  bilder: [pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageMaskXObject],
};

export async function leseSeitenZeilen(daten: ArrayBuffer, fortschritt?: (seite: number, gesamt: number) => void): Promise<SeitenZeilen[]> {
  const dok = await oeffnePdf(daten);
  try {
    const ergebnis: SeitenZeilen[] = [];
    for (let n = 1; n <= dok.numPages; n++) {
      const seite = await dok.getPage(n);
      const inhalt = await seite.getTextContent();
      const stuecke: TextStueck[] = [];
      for (const item of inhalt.items) {
        if (!('str' in item)) continue;
        stuecke.push({ str: item.str, x: item.transform[4], y: item.transform[5], hoehe: item.height, breite: item.width });
      }
      const vp = seite.getViewport({ scale: 1 });
      const zeilen: SeitenZeilen = zeilenUndLayout(stueckeZuZeilen(stuecke, vp.width));
      try {
        // „Seite hat Bild“: Anteil des größten Bildes an der Seitenfläche (für Bild-Verdecken-Vorschläge)
        const ops = await seite.getOperatorList();
        zeilen.bild = Math.round(groessterBildAnteil(ops.fnArray, ops.argsArray, BILD_OPS, vp.width * vp.height) * 100) / 100;
      } catch { /* ohne Bildangabe weiter */ }
      ergebnis.push(zeilen);
      seite.cleanup();
      fortschritt?.(n, dok.numPages);
    }
    return ergebnis;
  } finally {
    await dok.loadingTask.destroy();
  }
}
