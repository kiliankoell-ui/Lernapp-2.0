import type { LernDb } from '../db/db';
import type { Karte, Status } from '../db/typen';
import { lueckenNummern } from './cloze';
import { glossarAusKarten, glossarOhneKarten } from './glossar';
import { zaehleEntscheidungen } from './regelfeedback';

export const WARTESCHLANGE: Status[] = ['vorgeschlagen', 'gemeldet'];

async function setzeStatus(d: LernDb, ids: string[], status: Status, jetzt: Date): Promise<void> {
  const zeit = jetzt.toISOString();
  await d.transaction('rw', d.karten, d.regelfeedback, d.glossar, async () => {
    if (status === 'geprueft' || status === 'verworfen') {
      await zaehleEntscheidungen(d, await d.karten.bulkGet(ids), status === 'geprueft' ? 'angenommen' : 'verworfen');
    }
    for (const id of ids) await d.karten.update(id, { status, geaendertAm: zeit });
    // Glossar folgt den Begriffspaar-Karten: angenommen → Eintrag, verworfen → automatischer Eintrag fällt weg
    if (status === 'geprueft') await glossarAusKarten(d, (await d.karten.bulkGet(ids)).filter((k) => !!k), jetzt);
    if (status === 'verworfen') await glossarOhneKarten(d, ids, jetzt);
  });
}

export const annehmen = (d: LernDb, ids: string[], jetzt = new Date()) => setzeStatus(d, ids, 'geprueft', jetzt);
export const verwerfen = (d: LernDb, ids: string[], jetzt = new Date()) => setzeStatus(d, ids, 'verworfen', jetzt);
/** „Stimmt nicht“: nimmt die Karte sofort aus der Abfrage und legt sie in die Prüf-Warteschlange. */
export const melden = (d: LernDb, ids: string[], jetzt = new Date()) => setzeStatus(d, ids, 'gemeldet', jetzt);

export type KartenAenderung = Partial<Pick<Karte,
  'vorne' | 'hinten' | 'optionen' | 'richtig' | 'elemente' | 'paare' | 'hinweis' | 'quelle' | 'verdeckungen' | 'modus' | 'leitfragen' | 'erwartung' | 'schwerpunkte' | 'fallArt'>>;

/** Prüft einen bearbeiteten Karteninhalt; liefert deutsche Fehlermeldungen (leer = in Ordnung). */
export function pruefeKartenInhalt(k: Pick<Karte, 'typ' | 'vorne' | 'hinten' | 'optionen' | 'richtig' | 'elemente' | 'paare' | 'quelle'>
  & Partial<Pick<Karte, 'bildId' | 'verdeckungen' | 'leitfragen' | 'erwartung'>>): string[] {
  const f: string[] = [];
  if (k.typ === 'fall') {
    if (!k.vorne.trim()) f.push('Beschreibe die Situation des Falls.');
    const n = k.leitfragen?.length ?? 0;
    if (n < 2 || n > 6) f.push('Ein Fall braucht 2 bis 6 Leitfragen.');
    if (k.leitfragen?.some((l) => !l.trim())) f.push('Eine Leitfrage ist leer.');
    if ((k.erwartung?.length ?? 0) !== n || k.erwartung?.some((e) => !e.some((x) => x.trim()))) f.push('Jede Leitfrage braucht mindestens einen Erwartungspunkt.');
  } else if (!k.vorne.trim()) f.push('Die Vorderseite darf nicht leer sein.');
  if (k.typ === 'bildverdecken') {
    if (!k.bildId) f.push('Es fehlt ein Bild.');
    if (!k.verdeckungen?.length) f.push('Ziehe mindestens ein Rechteck über eine Beschriftung.');
    if (k.verdeckungen?.some((v) => v.x < 0 || v.y < 0 || v.b <= 0 || v.h <= 0 || v.x + v.b > 1.0001 || v.y + v.h > 1.0001)) f.push('Ein Rechteck liegt außerhalb des Bildes.');
    if (new Set(k.verdeckungen?.map((v) => v.id)).size !== (k.verdeckungen?.length ?? 0)) f.push('Rechteck-IDs sind doppelt.');
  }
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
