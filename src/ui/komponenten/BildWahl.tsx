import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { db } from '../../db/db';
import type { Verdeckung } from '../../db/typen';
import { grossGenug, rechteckAus, zielMasse } from '../../domain/bilder';
import { ZeigerFilter } from '../zeiger';
import { PdfSeite } from './PdfSeite';

// Bild wählen (Foto/Datei vom Gerät oder Ausschnitt einer Folie) – für Bild-Verdecken und Bilder auf Lernkarten.

/** Neues, noch nicht gespeichertes Bild */
export interface NeuesBild { url: string; daten: ArrayBuffer; mime: string; breite: number; hoehe: number }
type Rechteck = Omit<Verdeckung, 'id'>;

export function leinwandZuBild(quelle: CanvasImageSource, sx: number, sy: number, sb: number, sh: number): Promise<NeuesBild> {
  const ziel = zielMasse(sb, sh);
  const c = document.createElement('canvas');
  c.width = ziel.breite;
  c.height = ziel.hoehe;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(quelle, sx, sy, sb, sh, 0, 0, c.width, c.height);
  const blobAls = (typ: string) => new Promise<Blob | null>((ok) => c.toBlob(ok, typ, 0.85));
  return (async () => {
    // WebP, wo verfügbar (Safari liefert stattdessen PNG → dann JPEG)
    let blob = await blobAls('image/webp');
    if (!blob || blob.type !== 'image/webp') blob = await blobAls('image/jpeg');
    if (!blob) throw new Error('Bild konnte nicht erzeugt werden.');
    return { url: URL.createObjectURL(blob), daten: await blob.arrayBuffer(), mime: blob.type, breite: c.width, hoehe: c.height };
  })();
}

export async function dateiZuBild(datei: File): Promise<NeuesBild> {
  const url = URL.createObjectURL(datei);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await leinwandZuBild(img, 0, 0, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Relative Koordinaten (0–1) eines Zeigers innerhalb eines Elements */
export function relativ(e: { clientX: number; clientY: number }, el: Element) {
  const r = el.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
}

export function fange(e: RPointerEvent) {
  try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* ältere Browser */ }
}

/** Rahmen auf der PDF-Seite aufziehen → Ausschnitt. */
export function AusschnittWahl({ dokumentId, seite, onBild }: { dokumentId: string; seite: number; onBild: (b: NeuesBild) => void }) {
  const dokument = useLiveQuery(() => db.dokumente.get(dokumentId), [dokumentId]);
  const leinwand = useRef<HTMLCanvasElement | null>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [rahmen, setRahmen] = useState<Rechteck | null>(null);
  const filter = useRef(new ZeigerFilter());
  if (!dokument) return null;

  const unten = (e: RPointerEvent<HTMLDivElement>) => {
    if (filter.current.unten(e) === 'ignoriert') return;
    fange(e); const p = relativ(e, e.currentTarget); setStart(p); setRahmen(rechteckAus(p.x, p.y, p.x, p.y));
  };
  const bewegt = (e: RPointerEvent<HTMLDivElement>) => {
    if (filter.current.bewegt(e) && start) { const p = relativ(e, e.currentTarget); setRahmen(rechteckAus(start.x, start.y, p.x, p.y)); }
  };
  const oben = (e: RPointerEvent<HTMLDivElement>) => {
    if (!filter.current.oben(e)) return;
    if (start && e.type === 'pointerup') { const p = relativ(e, e.currentTarget); setRahmen(rechteckAus(start.x, start.y, p.x, p.y)); }
    setStart(null);
  };

  async function uebernehmen() {
    const c = leinwand.current;
    const r = rahmen && grossGenug(rahmen) ? rahmen : { x: 0, y: 0, b: 1, h: 1 };
    if (!c) return;
    onBild(await leinwandZuBild(c, r.x * c.width, r.y * c.height, r.b * c.width, r.h * c.height));
  }

  return (
    <div className="stapel">
      <p className="leise" style={{ margin: 0 }}>Ziehe mit Finger, Stift oder Maus einen Rahmen um die Abbildung (Folie {seite}).</p>
      <PdfSeite dokument={dokument} seite={seite} onLeinwand={(c) => { leinwand.current = c; }}
        ueberlagerung={
          <div className="ausschnitt-ebene" data-testid="ausschnitt-ebene" onPointerDown={unten} onPointerMove={bewegt} onPointerUp={oben} onPointerCancel={oben}>
            {rahmen && <div className="ziehrahmen" style={{ left: `${rahmen.x * 100}%`, top: `${rahmen.y * 100}%`, width: `${rahmen.b * 100}%`, height: `${rahmen.h * 100}%` }} />}
          </div>
        } />
      <button type="button" className="knopf primaer" onClick={() => void uebernehmen()}>
        {rahmen && grossGenug(rahmen) ? 'Ausschnitt übernehmen' : 'Ganze Folie übernehmen'}
      </button>
    </div>
  );
}

