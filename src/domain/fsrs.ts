import { createEmptyCard, fsrs, generatorParameters, State, type Card, type Grade } from 'ts-fsrs';
import type { Bewertung, GespeicherteFsrsKarte, Lernereignis } from '../db/typen';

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

/**
 * Ohne Storno-Ereignisse und ohne die Ereignisse, die sie neutralisieren (Rückgängig, Phase 2).
 * Die Ereignisse selbst bleiben gespeichert, damit der Abgleich zwischen Geräten konfliktfrei bleibt.
 */
export function wirksameEreignisse<T extends Pick<Lernereignis, 'id'> & { storniert?: string }>(ereignisse: T[]): T[] {
  const neutralisiert = new Set<string>();
  for (const e of ereignisse) if (e.storniert) neutralisiert.add(e.storniert);
  return ereignisse.filter((e) => !e.storniert && !neutralisiert.has(e.id));
}

/** Rekonstruiert den FSRS-Zustand einer Abfrage aus ihren Lernereignissen (Wahrheit = Ereignisse). */
export function spieleAb(ereignisse: (Pick<Lernereignis, 'zeitpunkt' | 'id' | 'bewertung'> & { storniert?: string })[]): Card | undefined {
  const sortiert = sortiereEreignisse(wirksameEreignisse(ereignisse));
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

/** Gespeicherte Form (ISO-Text) → ts-fsrs-Karte mit Date-Werten. */
export function normalisiereCard(card: GespeicherteFsrsKarte | Card): Card {
  const c = { ...card, due: new Date(card.due) } as Card;
  if (card.last_review) c.last_review = new Date(card.last_review); else delete c.last_review;
  return c;
}

/** ts-fsrs-Karte → gespeicherte Form (ISO-Text). */
export function speicherbar(card: Card): GespeicherteFsrsKarte {
  const g = { ...card, due: new Date(card.due).toISOString() } as GespeicherteFsrsKarte;
  if (card.last_review) g.last_review = new Date(card.last_review).toISOString(); else delete g.last_review;
  return g;
}

export { State };
export type { Card };
