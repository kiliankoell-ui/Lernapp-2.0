import { lazy, Suspense } from 'react';
import type { PdfSeiteProps } from './PdfSeiteInhalt';

// pdf.js ist groß (~400 kB) und wird erst geladen, wenn eine Folie gezeigt wird – der App-Start bleibt schlank.
// Offline geht das trotzdem: der Service Worker hält alle Teile im Precache.
const Inhalt = lazy(() => import('./PdfSeiteInhalt'));

export function PdfSeite(props: PdfSeiteProps) {
  return (
    <Suspense fallback={<div className="pdf-laedt leise" role="status">Folie wird geladen …</div>}>
      <Inhalt {...props} />
    </Suspense>
  );
}
