import type { Card } from 'ts-fsrs';
import type { Karte, Lernpfad } from '../db/typen';
import { abfragenFuerKarte } from './abfragen';
import { istSicher } from './fsrs';

export const GESCHAFFT_AB = 0.8;

export interface StationFortschritt {
  stationId: string;
  titel: string;
  karten: number;
  sicher: number;
  anteil: number;
  geschafft: boolean;
}

/**
 * Eine Karte ist sicher, wenn alle ihre Abfragen (bei Lückentext: jede Lücke) sicher sind.
 * Gezählt werden alle Karten der Station außer verworfenen.
 */
export function karteSicher(karte: Karte, zustaende: Map<string, Card>, jetzt: Date): boolean {
  return abfragenFuerKarte(karte).every((a) => istSicher(zustaende.get(a.abfrageId), jetzt));
}

export function lernpfadFortschritt(
  lernpfad: Lernpfad, karten: Karte[], zustaende: Map<string, Card>, jetzt: Date,
): StationFortschritt[] {
  return lernpfad.stationen.map((s) => {
    const inStation = karten.filter((k) => k.lernpfadId === lernpfad.id && k.stationId === s.id && k.status !== 'verworfen');
    const sicher = inStation.filter((k) => karteSicher(k, zustaende, jetzt)).length;
    const anteil = inStation.length ? sicher / inStation.length : 0;
    return { stationId: s.id, titel: s.titel, karten: inStation.length, sicher, anteil, geschafft: inStation.length > 0 && anteil >= GESCHAFFT_AB };
  });
}
