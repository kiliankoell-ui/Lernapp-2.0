// Zeiger-Filter für Zeichenflächen (Phase 3, M17): Finger, Stift und Maus zeichnen gleich. Solange ein Stift aktiv ist
// (aufgesetzt oder vor Kurzem benutzt/schwebend), werden Finger-Berührungen ignoriert – das ist der Handballen.
// Setzt der Stift auf, während schon ein Finger zeichnet (Handballen kam zuerst), übernimmt der Stift.

export interface ZeigerInfo {
  pointerId: number;
  pointerType: string;
  /** Zeitstempel in ms (PointerEvent.timeStamp) */
  timeStamp: number;
}

/** So lange nach dem letzten Stift-Ereignis gelten Berührungen noch als Handballen */
export const STIFT_NACHLAUF_MS = 1000;

export type Annahme = 'neu' | 'ersetzt' | 'ignoriert';

export class ZeigerFilter {
  private aktiv: { id: number; typ: string } | null = null;
  private stiftZuletzt = -Infinity;

  /** pointerdown: Darf dieser Zeiger zeichnen? 'ersetzt' = ein laufender Finger-Zug wurde verworfen. */
  unten(e: ZeigerInfo): Annahme {
    if (e.pointerType === 'pen') {
      this.stiftZuletzt = e.timeStamp;
      const ersetzt = this.aktiv !== null && this.aktiv.typ !== 'pen';
      if (this.aktiv && !ersetzt) return 'ignoriert';
      this.aktiv = { id: e.pointerId, typ: 'pen' };
      return ersetzt ? 'ersetzt' : 'neu';
    }
    if (e.pointerType === 'touch' && e.timeStamp - this.stiftZuletzt < STIFT_NACHLAUF_MS) return 'ignoriert';
    if (this.aktiv) return 'ignoriert'; // zweiter Finger zeichnet nicht dazwischen
    this.aktiv = { id: e.pointerId, typ: e.pointerType };
    return 'neu';
  }

  /** pointermove: gehört das Ereignis zum zeichnenden Zeiger? (Schwebender Stift zählt als „aktiv“.) */
  bewegt(e: ZeigerInfo): boolean {
    if (e.pointerType === 'pen') this.stiftZuletzt = e.timeStamp;
    return this.aktiv?.id === e.pointerId;
  }

  /** pointerup/-cancel: true, wenn damit der zeichnende Zug endet */
  oben(e: ZeigerInfo): boolean {
    if (e.pointerType === 'pen') this.stiftZuletzt = e.timeStamp;
    if (this.aktiv?.id !== e.pointerId) return false;
    this.aktiv = null;
    return true;
  }
}
