import type { LernDb } from '../db/db';
import type { Karte, Status } from '../db/typen';
import { lueckenNummern } from './cloze';

export const WARTESCHLANGE: Status[] = ['vorgeschlagen', 'gemeldet'];

async function setzeStatus(d: LernDb, ids: string[], status: Status, jetzt: Date): Promise<void> {
  const zeit = jetzt.toISOString();
  await d.transaction('rw', d.karten, async () => {
    for (const id of ids) await d.karten.update(id, { status, geaendertAm: zeit });
  });
}

export const annehmen = (d: LernDb, ids: string[], jetzt = new Date()) => setzeStatus(d, ids, 'geprueft', jetzt);
export const verwerfen = (d: LernDb, ids: string[], jetzt = new Date()) => setzeStatus(d, ids, 'verworfen', jetzt);
/** „Stimmt nicht“: nimmt die Karte sofort aus der Abfrage und legt sie in die Prüf-Warteschlange. */
export const melden = (d: LernDb, ids: string[], jetzt = new Date()) => setzeStatus(d, ids, 'gemeldet', jetzt);

export type KartenAenderung = Partial<Pick<Karte,
  'vorne' | 'hinten' | 'optionen' | 'richtig' | 'elemente' | 'paare' | 'hinweis' | 'quelle'>>;

/** Prüft einen bearbeiteten Karteninhalt; liefert deutsche Fehlermeldungen (leer = in Ordnung). */
export function pruefeKartenInhalt(k: Pick<Karte, 'typ' | 'vorne' | 'hinten' | 'optionen' | 'richtig' | 'elemente' | 'paare' | 'quelle'>): string[] {
  const f: string[] = [];
  if (!k.vorne.trim()) f.push('Die Vorderseite darf nicht leer sein.');
  if (k.typ === 'basic' && !k.hinten?.trim()) f.push('Die Rückseite darf nicht leer sein.');
  if (k.typ === 'cloze' && lueckenNummern(k.vorne).length === 0) f.push('Der Lückentext braucht mindestens eine Lücke, z. B. {{c1::Antwort}}.');
  if (k.typ === 'mc') {
    const n = k.optionen?.filter((o) => o.trim()).length ?? 0;
    if (n < 2) f.push('Es braucht mindestens zwei Antwortmöglichkeiten.');
    if (!k.richtig?.length) f.push('Mindestens eine Antwort muss als richtig markiert sein.');
    if (k.richtig?.some((r) => r >= n)) f.push('Eine richtige Antwort verweist auf eine leere Option.');
  }
  if (k.typ === 'reihenfolge' && (k.elemente?.filter((e) => e.trim()).length ?? 0) < 2) f.push('Es braucht mindestens zwei Elemente.');
  if (k.typ === 'zuordnung') {
    const paare = k.paare?.filter((p) => p.element.trim() && p.gruppe.trim()) ?? [];
    if (paare.length < 2) f.push('Es braucht mindestens zwei Paare „Element = Gruppe“.');
    if (new Set(paare.map((p) => p.gruppe)).size < 2) f.push('Es braucht mindestens zwei verschiedene Gruppen.');
  }
  // Ohne Unterlage (eigene Karte) darf die Folienangabe fehlen.
  if ((k.quelle.dokumentDateiname && !k.quelle.seiten.length) || k.quelle.seiten.some((s) => !Number.isInteger(s) || s < 1)) f.push('Bitte gültige Seitenzahlen angeben.');
  return f;
}

/** Speichert eine Bearbeitung. Danach überschreibt ein Paket-Re-Import diese Karte nicht mehr. */
export async function bearbeiten(d: LernDb, id: string, aenderung: KartenAenderung, jetzt = new Date()): Promise<string[]> {
  const alt = await d.karten.get(id);
  if (!alt) return ['Karte nicht gefunden.'];
  const neu: Karte = { ...alt, ...aenderung };
  for (const feld of ['hinten', 'hinweis'] as const) if (neu[feld] !== undefined && !neu[feld]!.trim()) delete neu[feld];
  const fehler = pruefeKartenInhalt(neu);
  if (fehler.length) return fehler;
  await d.karten.put({ ...neu, bearbeitet: true, geaendertAm: jetzt.toISOString() });
  return [];
}
