import { useLiveQuery } from 'dexie-react-hooks';
import type { Card } from 'ts-fsrs';
import { db } from '../db/db';
import { normalisiereCard } from '../domain/fsrs';

/** Alle FSRS-Zustände als Map abfrageId → Card (Datumswerte normalisiert). */
export function useFsrsZustaende(): Map<string, Card> | undefined {
  return useLiveQuery(async () => {
    const alle = await db.fsrs.toArray();
    return new Map(alle.map((z) => [z.abfrageId, normalisiereCard(z.card)]));
  }, []);
}
