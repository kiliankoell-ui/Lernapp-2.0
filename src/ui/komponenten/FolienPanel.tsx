import { useEffect, useRef, useState } from 'react';
import type { Dokument } from '../../db/typen';
import { PdfSeite } from './PdfSeite';

interface Props {
  dokument: Dokument;
  seite: number;
  onSeite: (n: number) => void;
  /** Markierten Text übernehmen; ohne Angabe keine Übernahme-Knöpfe. */
  onText?: (ziel: 'vorne' | 'hinten', text: string) => void;
}

// Folie mit markierbarer Textebene. Die letzte Markierung wird gemerkt, weil Tippen auf einen Knopf
// (iPad/iPhone) die Auswahl aufheben kann, bevor der Klick ankommt.
export function FolienPanel({ dokument, seite, onSeite, onText }: Props) {
  const bereich = useRef<HTMLDivElement>(null);
  const [markiert, setMarkiert] = useState('');

  useEffect(() => {
    function auswahl() {
      const sel = document.getSelection();
      const text = sel?.toString().replace(/\s+/g, ' ').trim() ?? '';
      if (text && sel?.anchorNode && bereich.current?.contains(sel.anchorNode)) setMarkiert(text);
    }
    document.addEventListener('selectionchange', auswahl);
    return () => document.removeEventListener('selectionchange', auswahl);
  }, []);
  useEffect(() => setMarkiert(''), [seite, dokument.id]);

  function uebernimm(ziel: 'vorne' | 'hinten') {
    if (!markiert || !onText) return;
    onText(ziel, markiert);
    document.getSelection()?.removeAllRanges();
    setMarkiert('');
  }

  return (
    <div className="stapel" data-testid="folien-panel">
      <div className="pdf-leiste">
        <button type="button" className="knopf" onClick={() => onSeite(seite - 1)} disabled={seite <= 1} aria-label="Vorherige Folie">‹</button>
        <strong>Folie {seite}</strong> <span className="leise">von {dokument.seiten}</span>
        <button type="button" className="knopf" onClick={() => onSeite(seite + 1)} disabled={seite >= dokument.seiten} aria-label="Nächste Folie">›</button>
      </div>
      {onText && (
        <div className="stapel">
          <p className="leise" style={{ margin: 0 }}>Text auf der Folie markieren, dann übernehmen:</p>
          <div className="knopf-reihe">
            <button type="button" className="knopf" disabled={!markiert} onClick={() => uebernimm('vorne')}>→ Vorderseite</button>
            <button type="button" className="knopf" disabled={!markiert} onClick={() => uebernimm('hinten')}>→ Rückseite</button>
          </div>
          {markiert && <p className="leise" data-testid="markiert" style={{ margin: 0 }}>Markiert: „{markiert}“</p>}
        </div>
      )}
      <div ref={bereich}>
        <PdfSeite dokument={dokument} seite={seite} textebene />
      </div>
    </div>
  );
}
