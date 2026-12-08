import { createEmptyCard, fsrs, generatorParameters, State, type Card, type Grade } from 'ts-fsrs';
import type { Bewertung, Lernereignis } from '../db/typen';

// Ziel-Behaltensquote 0,90. Fuzz aus: Abspielen der Ereignisse ist dann exakt reproduzierbar.
export const FSRS_PARAMETER = generatorParameters({ request_retention: 0.9, enable_fuzz: false });
export const planer = fsrs(FSRS_PARAMETER);

export function neueFsrsKarte(jetzt: Date): Card {
  return createEmptyCard(jetzt);
}

export function bewerte(card: Card | undefined, bewertung: Bewertung, jetzt: Date): Card {
  return planer.next(card ?? neueFsrsKarte(jetzt), jetzt, bewertung as Grade).card;
}

/** Nächste Fälligkeit für jede der vier Bewertungen (für die Anzeige unter den Knöpfen). */
export function vorschau(card: Card | undefined, jetzt: Date): Record<Bewertung, Date> {
  const basis = card ?? neueFsrsKarte(jetzt);
  const r = planer.repeat(basis, jetzt);
  return { 1: r[1].card.due, 2: r[2].card.due, 3: r[3].card.due, 4: r[4].card.due };
}

export function sortiereEreignisse<T extends Pick<Lernereignis, 'zeitpunkt' | 'id'>>(ereignisse: T[]): T[] {
  return [...ereignisse].sort((a, b) => (a.zeitpunkt < b.zeitpunkt ? -1 : a.zeitpunkt > b.zeitpunkt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Rekonstruiert den FSRS-Zustand einer Abfrage aus ihren Lernereignissen (Wahrheit = Ereignisse). */
export function spieleAb(ereignisse: Pick<Lernereignis, 'zeitpunkt' | 'id' | 'bewertung'>[]): Card | undefined {
  const sortiert = sortiereEreignisse(ereignisse);
  let card: Card | undefined;
  for (const e of sortiert) card = bewerte(card, e.bewertung, new Date(e.zeitpunkt));
  return card;
}

export function abrufwahrscheinlichkeit(card: Card, jetzt: Date): number {
  return planer.get_retrievability(card, jetzt, false);
}

/** „Sicher“: im Zustand Review und Abrufwahrscheinlichkeit ≥ 0,9 (Bauauftrag §6.5). */
export function istSicher(card: Card | undefined, jetzt: Date): boolean {
  return !!card && card.state === State.Review && abrufwahrscheinlichkeit(card, jetzt) >= 0.9;
}

/** Dexie/JSON können Datumswerte als Strings liefern – vor der Nutzung normalisieren. */
export function normalisiereCard(card: Card): Card {
  return {
    ...card,
    due: new Date(card.due),
    last_review: card.last_review ? new Date(card.last_review) : undefined,
  } as Card;
}

export { State };
export type { Card };
