import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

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
