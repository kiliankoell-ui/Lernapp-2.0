import type { Karte } from '../db/typen';
import { lueckenNummern } from './cloze';

// Abfrage-Einheit: Lückentext mit c1, c2 … → je Lücke eine Abfrage (eigener FSRS-Stand).
export interface Abfrage {
  abfrageId: string;
  karteId: string;
  luecke?: number;
}

export function abfragenFuerKarte(karte: Pick<Karte, 'id' | 'typ' | 'vorne'>): Abfrage[] {
  if (karte.typ === 'cloze') {
    const nummern = lueckenNummern(karte.vorne);
    if (nummern.length > 0) {
      return nummern.map((n) => ({ abfrageId: `${karte.id}#c${n}`, karteId: karte.id, luecke: n }));
    }
  }
  return [{ abfrageId: karte.id, karteId: karte.id }];
}

export function karteIdAusAbfrage(abfrageId: string): string {
  const i = abfrageId.lastIndexOf('#c');
  return i >= 0 && /^\d+$/.test(abfrageId.slice(i + 2)) ? abfrageId.slice(0, i) : abfrageId;
}

export function lueckeAusAbfrage(abfrageId: string): number | undefined {
  const m = /#c(\d+)$/.exec(abfrageId);
  return m ? Number(m[1]) : undefined;
}
