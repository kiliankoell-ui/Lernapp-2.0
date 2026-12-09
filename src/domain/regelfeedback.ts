// Regel-Feedback (Bauauftrag Phase 3 §3.1): Das Ergebnis der Prüf-Warteschlange fließt in den Regel-Import zurück.
// Rein lokal (Tabelle `regelfeedback`, nie exportiert), keine KI.
import type { LernDb } from '../db/db';
import type { Karte, RegelFeedback } from '../db/typen';

export const feedbackId = (regel: string, muster: string) => `${regel}|${muster}`;

/** Muster gilt als schlecht ab 5 Fällen und mindestens 80 % Verwerfungen. */
export const SCHLECHT_AB_FAELLEN = 5;
export const SCHLECHT_AB_QUOTE = 0.8;

export function istSchlecht(f: Pick<RegelFeedback, 'angenommen' | 'verworfen'>): boolean {
  const n = f.angenommen + f.verworfen;
  return n >= SCHLECHT_AB_FAELLEN && f.verworfen / n >= SCHLECHT_AB_QUOTE;
}

/** IDs aller schlechten Muster (für Sortierung und Vorab-Abwahl im Vorschlag-Bildschirm). */
export function schlechteMuster(liste: RegelFeedback[]): Set<string> {
  return new Set(liste.filter(istSchlecht).map((f) => f.id));
}

/**
 * Zählt Entscheidungen über Regel-Vorschläge: nur Karten aus dem Regel-Import, die noch „vorgeschlagen“ waren
 * (spätere Meinungsänderungen zählen nicht doppelt). Muss in einer Transaktion mit `regelfeedback` laufen.
 */
export async function zaehleEntscheidungen(d: LernDb, karten: (Karte | undefined)[], ergebnis: 'angenommen' | 'verworfen'): Promise<void> {
  for (const k of karten) {
    if (!k || k.herkunft !== 'regel' || !k.regel || k.status !== 'vorgeschlagen') continue;
    const id = feedbackId(k.regel.name, k.regel.muster);
    const alt = (await d.regelfeedback.get(id)) ?? { id, regel: k.regel.name, muster: k.regel.muster, angenommen: 0, verworfen: 0 };
    alt[ergebnis]++;
    await d.regelfeedback.put(alt);
  }
}
