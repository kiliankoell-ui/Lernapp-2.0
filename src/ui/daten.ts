import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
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

/** Objekt-URL eines gespeicherten Bildes (wird beim Wechsel wieder freigegeben). */
export function useBildUrl(bildId: string | undefined): string | undefined {
  const bild = useLiveQuery(() => (bildId ? db.bilder.get(bildId) : undefined), [bildId]);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!bild) { setUrl(undefined); return; }
    const u = URL.createObjectURL(new Blob([bild.daten], { type: bild.mime }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bild]);
  return url;
}
