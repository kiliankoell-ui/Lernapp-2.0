import { useEffect, useRef, useState } from 'react';
import type { Dokument } from '../../db/typen';
import { pdfAusDaten } from '../../pdf/pdf';

interface Props {
  dokument: Dokument;
  seite: number;
}

// Rendert eine PDF-Seite passend zur Breite des Containers (scharf auf Retina-Bildschirmen).
export function PdfSeite({ dokument, seite }: Props) {
  const huelle = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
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
    setZustand('laedt');
    (async () => {
      try {
        const pdf = await pdfAusDaten(dokument.id + ':' + dokument.sha256, dokument.daten);
        const nr = Math.min(Math.max(1, seite), pdf.numPages);
        const p = await pdf.getPage(nr);
        if (abgebrochen || !canvas.current) return;
        const basis = p.getViewport({ scale: 1 });
        const dpr = window.devicePixelRatio || 1;
        const viewport = p.getViewport({ scale: (breite / basis.width) * dpr });
        const c = canvas.current;
        c.width = Math.floor(viewport.width);
        c.height = Math.floor(viewport.height);
        c.style.aspectRatio = `${viewport.width} / ${viewport.height}`;
        const task = p.render({ canvas: c, viewport });
        aufgabe = task;
        await task.promise;
        if (!abgebrochen) setZustand('fertig');
      } catch (e) {
        if (!abgebrochen && (e as Error)?.name !== 'RenderingCancelledException') setZustand('fehler');
      }
    })();
    return () => { abgebrochen = true; aufgabe?.cancel(); };
  }, [dokument, seite, breite]);

  return (
    <div ref={huelle} className="pdf-huelle">
      <canvas ref={canvas} className="pdf-seite" data-testid="pdf-seite" data-seite={seite} data-zustand={zustand}
              aria-label={`${dokument.titel}, Seite ${seite}`} role="img" />
      {zustand === 'laedt' && <p className="leise">Seite wird geladen …</p>}
      {zustand === 'fehler' && <p className="fehler">Die Seite konnte nicht angezeigt werden.</p>}
    </div>
  );
}
