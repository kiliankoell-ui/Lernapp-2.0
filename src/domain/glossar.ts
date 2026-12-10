import type { LernDb } from '../db/db';
import type { GlossarEintrag, Karte } from '../db/typen';
import { glossarSchluessel } from './regelimport';

export interface Begriffspaar { deutsch: string; fachbegriff: string }

const FACHBEGRIFF_FUER = /^(?:wie\s+(?:heißt|lautet)\s+(?:der|das)\s+)?fachbegriff\s+(?:für|von)\s+(?:die|den|das|der)?\s*(.+?)\s*\??$/i;
const WAS_BEDEUTET = /^(?:was\s+bedeutet|was\s+heißt|deutsch\s+für|deutscher\s+begriff\s+für)\s+(.+?)\s*\??$/i;

/** Kurzer Begriff (≤ 5 Wörter, kein Satz) – sonst ist es keine Begriffspaar-Karte. */
function istBegriff(t: string): boolean {
  const s = t.trim();
  return !!s && s.split(/\s+/).length <= 5 && !/[.!?;:]$/.test(s) && !/\n/.test(s);
}

/** Begriffspaar aus einer Karte „Fachbegriff für X?“ → Y bzw. „Was bedeutet Y?“ → X (Regel-Import und Kartenpakete). */
export function begriffAusKarte(k: Pick<Karte, 'typ' | 'vorne' | 'hinten'>): Begriffspaar | null {
  if (k.typ !== 'basic' || !k.hinten) return null;
  const hinten = k.hinten.trim();
  if (!istBegriff(hinten)) return null;
  const f = FACHBEGRIFF_FUER.exec(k.vorne.trim());
  if (f && istBegriff(f[1]!)) return { deutsch: f[1]!.trim(), fachbegriff: hinten };
  const w = WAS_BEDEUTET.exec(k.vorne.trim());
  if (w && istBegriff(w[1]!)) return { deutsch: hinten, fachbegriff: w[1]!.trim() };
  return null;
}

/** Sichtbare Einträge (von Hand gelöschte bleiben als Markierung gespeichert). */
export const sichtbar = (g: GlossarEintrag) => !g.geloescht;

/**
 * Begriffspaar-Karten (angenommen) ins Glossar: neuer Eintrag oder Karte/Seiten ergänzen. Von Hand gelöschte Einträge
 * kommen nicht zurück, von Hand bearbeitete behalten ihren Text.
 */
export async function glossarAusKarten(d: LernDb, karten: Karte[], jetzt = new Date()): Promise<number> {
  let n = 0;
  for (const k of karten) {
    const b = begriffAusKarte(k);
    if (!b) continue;
    const id = glossarSchluessel(b.deutsch, b.fachbegriff);
    const alt = await d.glossar.get(id);
    if (alt?.geloescht) continue;
    const karteIds = [...new Set([...(alt?.karteIds ?? []), k.id])];
    const seiten = [...new Set([...(alt?.seiten ?? []), ...k.quelle.seiten])].sort((x, y) => x - y);
    if (alt && karteIds.length === (alt.karteIds?.length ?? 0) && seiten.length === alt.seiten.length) continue;
    const eintrag: GlossarEintrag = alt
      ? { ...alt, karteIds, seiten, geaendertAm: jetzt.toISOString() }
      : { id, deutsch: b.deutsch, fachbegriff: b.fachbegriff, seiten, geaendertAm: jetzt.toISOString(), karteIds,
          ...(k.quelle.dokumentDateiname ? { dokumentDateiname: k.quelle.dokumentDateiname } : {}) };
    await d.glossar.put(eintrag);
    if (!alt) n++;
  }
  return n;
}

/**
 * Karten wurden verworfen oder entfernt: Einträge, die nur noch an solchen Karten hingen, verschwinden – außer sie
 * wurden von Hand bearbeitet. Einträge ohne bekannte Karten (ältere Stände) bleiben unangetastet.
 */
export async function glossarOhneKarten(d: LernDb, karteIds: string[], jetzt = new Date()): Promise<number> {
  if (!karteIds.length) return 0;
  const weg = new Set(karteIds);
  let n = 0;
  const betroffen = (await d.glossar.toArray()).filter((g) => g.karteIds?.some((id) => weg.has(id)));
  for (const g of betroffen) {
    const rest = g.karteIds!.filter((id) => !weg.has(id));
    const lebend = (await d.karten.bulkGet(rest)).filter((k) => k && k.status !== 'verworfen').map((k) => k!.id);
    if (!lebend.length && !g.bearbeitet) { await d.glossar.delete(g.id); n++; }
    else await d.glossar.put({ ...g, karteIds: lebend, geaendertAm: jetzt.toISOString() });
  }
  return n;
}

/** Eintrag von Hand anlegen oder ändern. Liefert Fehlermeldungen (leer = gespeichert). */
export async function speichereGlossarEintrag(d: LernDb, e: { id?: string; deutsch: string; fachbegriff: string }, jetzt = new Date()): Promise<string[]> {
  const deutsch = e.deutsch.trim(), fachbegriff = e.fachbegriff.trim();
  const fehler: string[] = [];
  if (!deutsch) fehler.push('Bitte den deutschen Begriff eintragen.');
  if (!fachbegriff) fehler.push('Bitte den Fachbegriff eintragen.');
  if (fehler.length) return fehler;
  const zeit = jetzt.toISOString();
  if (e.id) {
    const alt = await d.glossar.get(e.id);
    if (!alt) return ['Eintrag nicht gefunden.'];
    await d.glossar.put({ ...alt, deutsch, fachbegriff, bearbeitet: true, geaendertAm: zeit });
    return [];
  }
  const id = glossarSchluessel(deutsch, fachbegriff);
  const alt = await d.glossar.get(id);
  if (alt && !alt.geloescht) return ['Dieses Begriffspaar steht schon im Glossar.'];
  await d.glossar.put({ id, deutsch, fachbegriff, seiten: [], geaendertAm: zeit, bearbeitet: true, ...(alt?.karteIds ? { karteIds: alt.karteIds } : {}) });
  return [];
}

/** Von Hand löschen: Markierung, damit Abgleich und erneutes Vorschlagen den Eintrag nicht zurückholen. */
export async function loescheGlossarEintrag(d: LernDb, id: string, jetzt = new Date()): Promise<void> {
  const alt = await d.glossar.get(id);
  if (alt) await d.glossar.put({ ...alt, geloescht: true, bearbeitet: true, geaendertAm: jetzt.toISOString() });
}
