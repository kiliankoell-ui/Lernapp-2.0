import { useState } from 'react';
import type { Karte } from '../../db/typen';
import { useBildUrl } from '../daten';

/** Zeigt das Bild einer Lernkarte vorne (Standard) bzw. erst nach dem Aufdecken (`bildHinten`). Bild-Verdecken zeichnet selbst. */
export function zeigtBild(karte: Pick<Karte, 'typ' | 'bildId' | 'bildHinten'>, aufgedeckt: boolean): boolean {
  return karte.typ !== 'bildverdecken' && !!karte.bildId && (!karte.bildHinten || aufgedeckt);
}

// Bild auf einer Lernkarte (2026-12-11). Antippen vergrößert/verkleinert (Details auf dem iPhone).
export function KartenBild({ bildId, url }: { bildId?: string; url?: string }) {
  const gespeichert = useBildUrl(url ? undefined : bildId);
  const src = url ?? gespeichert;
  const [gross, setGross] = useState(false);
  if (!src) return null;
  return (
    <button type="button" className={'karten-bild' + (gross ? ' gross' : '')} data-testid="karten-bild"
            aria-label={gross ? 'Bild verkleinern' : 'Bild vergrößern'} aria-pressed={gross}
            onClick={() => setGross(!gross)}>
      <img src={src} alt="" draggable={false} />
    </button>
  );
}
