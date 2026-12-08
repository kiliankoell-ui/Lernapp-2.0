import type { Karte } from '../db/typen';
import { lueckenNummern } from './cloze';

// Abfrage-Einheit: Lückentext mit c1, c2 … → je Lücke eine Abfrage (eigener FSRS-Stand).
export interface Abfrage {
  abfrageId: string;
  karteId: string;
  luecke?: number;
  /** Bild-Verdecken: id des abgefragten Rechtecks (o1, o2 …) */
  verdeckung?: string;
}

export function abfragenFuerKarte(karte: Pick<Karte, 'id' | 'typ' | 'vorne'> & Partial<Pick<Karte, 'verdeckungen'>>): Abfrage[] {
  // Bild-Verdecken: jedes Rechteck ist eine eigene Abfrage (karteId#o1, #o2 … wie bei Lückentext).
  if (karte.typ === 'bildverdecken' && karte.verdeckungen?.length) {
    return karte.verdeckungen.map((v) => ({ abfrageId: `${karte.id}#${v.id}`, karteId: karte.id, verdeckung: v.id }));
  }
  if (karte.typ === 'cloze') {
    const nummern = lueckenNummern(karte.vorne);
    if (nummern.length > 0) {
      return nummern.map((n) => ({ abfrageId: `${karte.id}#c${n}`, karteId: karte.id, luecke: n }));
    }
  }
  return [{ abfrageId: karte.id, karteId: karte.id }];
}

export function karteIdAusAbfrage(abfrageId: string): string {
  const m = /#[co]\d+$/.exec(abfrageId);
  return m ? abfrageId.slice(0, m.index) : abfrageId;
}

export function lueckeAusAbfrage(abfrageId: string): number | undefined {
  const m = /#c(\d+)$/.exec(abfrageId);
  return m ? Number(m[1]) : undefined;
}
