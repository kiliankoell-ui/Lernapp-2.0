import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Dokument } from '../../db/typen';
import { falte } from '../../domain/text';
import { pdfAusDaten, TextLayer } from '../../pdf/pdf';

export interface PdfSeiteProps {
  dokument: Dokument;
  seite: number;
  /** Markierbare Textebene über der Folie (Text übernehmen, Treffer zeigen). */
  textebene?: boolean;
  /** Suchbegriff: passende Textstellen werden hervorgehoben (Volltextsuche). */
  markiere?: string;
  /** Zusätzliche Ebene über der Folie (z. B. Rahmen für Bildausschnitt). */
  ueberlagerung?: ReactNode;
  /** Meldet die gerenderte Leinwand (z. B. zum Ausschneiden eines Bildes). */
  onLeinwand?: (c: HTMLCanvasElement | null) => void;
}

// Rendert eine PDF-Seite passend zur Breite des Containers (scharf auf Retina-Bildschirmen).
export default function PdfSeite({ dokument, seite, textebene = false, markiere, ueberlagerung, onLeinwand }: PdfSeiteProps) {
  const huelle = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ebene = useRef<HTMLDivElement>(null);
  const [breite, setBreite] = useState(0);
  const [zustand, setZustand] = useState<'laedt' | 'fertig' | 'fehler'>('laedt');

  useEffect(() => {
    const el = huelle.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBreite(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!breite || !canvas.current) return;
    let abgebrochen = false;
    let aufgabe: { cancel: () => void } | undefined;
    let textAufgabe: { cancel: () => void } | undefined;
    setZustand('laedt');
    (async () => {
      try {
        const pdf = await pdfAusDaten(dokument.id + ':' + dokument.sha256, dokument.daten);
        const nr = Math.min(Math.max(1, seite), pdf.numPages);
        const p = await pdf.getPage(nr);
        if (abgebrochen || !canvas.current) return;
        const basis = p.getViewport({ scale: 1 });
        const dpr = window.devicePixelRatio || 1;
        const massstab = breite / basis.width;
        const viewport = p.getViewport({ scale: massstab * dpr });
        const c = canvas.current;
        c.width = Math.floor(viewport.width);
        c.height = Math.floor(viewport.height);
        c.style.aspectRatio = `${viewport.width} / ${viewport.height}`;
        const task = p.render({ canvas: c, viewport });
        aufgabe = task;
        await task.promise;
        if (textebene && ebene.current && !abgebrochen) {
          const div = ebene.current;
          div.replaceChildren();
          div.style.setProperty('--total-scale-factor', String(massstab));
          div.style.setProperty('--scale-round-x', '1px');
          div.style.setProperty('--scale-round-y', '1px');
          const tl = new TextLayer({ textContentSource: await p.getTextContent(), container: div, viewport: p.getViewport({ scale: massstab }) });
          textAufgabe = tl;
          await tl.render();
          if (markiere) {
            const woerter = falte(markiere).split(/\s+/).filter((w) => w.length > 1);
            for (const span of div.querySelectorAll('span')) {
              const t = falte(span.textContent ?? '');
              if (woerter.some((w) => t.includes(w))) span.classList.add('treffer');
            }
          }
        }
        if (!abgebrochen) { setZustand('fertig'); onLeinwand?.(c); }
      } catch (e) {
        if (!abgebrochen && (e as Error)?.name !== 'RenderingCancelledException' && (e as Error)?.name !== 'AbortException') setZustand('fehler');
      }
    })();
    return () => { abgebrochen = true; aufgabe?.cancel(); textAufgabe?.cancel(); };
  }, [dokument, seite, breite, textebene, markiere]);

  return (
    <div ref={huelle} className="pdf-huelle">
      <div className="pdf-rahmen">
        <canvas ref={canvas} className="pdf-seite" data-testid="pdf-seite" data-seite={seite} data-zustand={zustand}
                aria-label={`${dokument.titel}, Seite ${seite}`} role="img" />
        {textebene && <div ref={ebene} className="textLayer" data-testid="textebene" />}
        {ueberlagerung}
      </div>
      {zustand === 'laedt' && <p className="leise">Seite wird geladen …</p>}
      {zustand === 'fehler' && <p className="fehler">Die Seite konnte nicht angezeigt werden.</p>}
    </div>
  );
}
