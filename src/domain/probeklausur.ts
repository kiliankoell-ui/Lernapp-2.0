import type { Card } from 'ts-fsrs';
import type { LernDb } from '../db/db';
import type { Karte, Kartentyp, Lernereignis, Probeklausur, ProbeklausurFrage, PruefungsArt } from '../db/typen';
import { abfragenFuerKarte, type Abfrage } from './abfragen';
import { karteSicher } from './fortschritt';
import { wirksameEreignisse } from './fsrs';
import { mcRichtig, mische } from './lernen';
import { falte } from './text';

// Probeklausur (Phase 2, M12): Auswahl, Bewertung, Note, Schwächen – reine Logik.

export const STANDARD_ANZAHL = 30;
/** Bild-Verdecken ist ausgeschlossen (Entscheidung, siehe CLAUDE.md). */
export const KLAUSUR_TYPEN: Kartentyp[] = ['basic', 'cloze', 'mc', 'reihenfolge', 'zuordnung'];
export const GEWICHTUNG = { unsicher: 0.5, neu: 0.3, sicher: 0.2 } as const;
export type Kategorie = keyof typeof GEWICHTUNG;

export const standardZeitlimit = (art?: PruefungsArt) => (art === 'staatlich_schriftlich' ? 120 : 45);

export const stationKey = (k: Pick<Karte, 'lernpfadId' | 'stationId'>) => `${k.lernpfadId}/${k.stationId}`;

/** neu = noch keine Abfrage gelernt; sicher = alle Abfragen sicher; sonst unsicher. */
export function kategorie(k: Karte, zustaende: Map<string, Card>, jetzt: Date): Kategorie {
  const abfragen = abfragenFuerKarte(k);
  if (abfragen.every((a) => !zustaende.has(a.abfrageId))) return 'neu';
  return karteSicher(k, zustaende, jetzt) ? 'sicher' : 'unsicher';
}

export interface AuswahlOptionen {
  stationKeys: string[];
  anzahl: number;
  typen: Kartentyp[];
}

/**
 * Fragen aus angenommenen Karten: 50 % unsichere, 30 % neue, 20 % sichere. Reicht eine Gruppe nicht,
 * füllen die anderen auf (in der Reihenfolge unsicher → neu → sicher). Ergebnis zufällig gemischt.
 */
export function waehleFragen(karten: Karte[], zustaende: Map<string, Card>, o: AuswahlOptionen, jetzt: Date, zufall: () => number = Math.random): Karte[] {
  const stationen = new Set(o.stationKeys);
  const typen = new Set(o.typen.filter((t) => KLAUSUR_TYPEN.includes(t)));
  const pool = karten.filter((k) => k.status === 'geprueft' && typen.has(k.typ) && stationen.has(stationKey(k)));
  const gruppen: Record<Kategorie, Karte[]> = { unsicher: [], neu: [], sicher: [] };
  for (const k of pool) gruppen[kategorie(k, zustaende, jetzt)].push(k);
  for (const g of Object.keys(gruppen) as Kategorie[]) gruppen[g] = mische(gruppen[g], zufall);
  const anzahl = Math.min(o.anzahl, pool.length);
  const soll: Record<Kategorie, number> = {
    unsicher: Math.round(anzahl * GEWICHTUNG.unsicher), neu: Math.round(anzahl * GEWICHTUNG.neu), sicher: 0,
  };
  soll.sicher = anzahl - soll.unsicher - soll.neu;
  const gewaehlt: Karte[] = [];
  const reihenfolge: Kategorie[] = ['unsicher', 'neu', 'sicher'];
  for (const g of reihenfolge) gewaehlt.push(...gruppen[g].splice(0, soll[g]));
  for (const g of reihenfolge) gewaehlt.push(...gruppen[g].splice(0, anzahl - gewaehlt.length));
  return mische(gewaehlt, zufall);
}

// ---------- Antworten und Bewertung ----------

export type Antwort =
  | { typ: 'basic'; text: string }
  | { typ: 'cloze'; luecken: Record<number, string> }
  | { typ: 'mc'; gewaehlt: number[] }
  | { typ: 'reihenfolge'; folge: number[] }
  | { typ: 'zuordnung'; gruppen: Record<number, string> };

export type Ergebnis = ProbeklausurFrage['ergebnis'];

export const PUNKTE: Record<Ergebnis, number> = { richtig: 1, teilweise: 0.5, falsch: 0 };

/** Antwort beim Lückentext: Groß-/Kleinschreibung, Umlaut-Schreibweise und Satzzeichen egal. */
export const gleicheAntwort = (a: string, b: string) => {
  const n = (t: string) => falte(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return n(a) !== '' && n(a) === n(b);
};

const MUSTER = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/g;

export type KlausurClozeTeil = { art: 'text'; text: string } | { art: 'luecke'; nummer: number; antwort: string; tipp?: string };

/** Lückentext mit allen Lücken gleichzeitig (in der Klausur eine Frage je Karte). */
export function klausurCloze(text: string): KlausurClozeTeil[] {
  const teile: KlausurClozeTeil[] = [];
  let pos = 0;
  for (const m of text.matchAll(MUSTER)) {
    const start = m.index ?? 0;
    if (start > pos) teile.push({ art: 'text', text: text.slice(pos, start) });
    teile.push({ art: 'luecke', nummer: Number(m[1]), antwort: m[2] ?? '', tipp: m[3] });
    pos = start + m[0].length;
  }
  if (pos < text.length) teile.push({ art: 'text', text: text.slice(pos) });
  return teile;
}

/** Anteil → Ergebnis: alles richtig = richtig, mindestens die Hälfte = teilweise, sonst falsch. */
const ausAnteil = (anteil: number): Ergebnis => (anteil >= 1 ? 'richtig' : anteil >= 0.5 ? 'teilweise' : 'falsch');

/** Automatische Bewertung. `null` bei basic (Selbstbewertung nach der Abgabe). Keine Antwort = falsch. */
export function bewerteAntwort(k: Karte, a: Antwort | undefined): Ergebnis | null {
  if (k.typ === 'basic') return null;
  if (!a) return 'falsch';
  if (k.typ === 'mc' && a.typ === 'mc') return mcRichtig(k.richtig, a.gewaehlt) ? 'richtig' : 'falsch';
  if (k.typ === 'cloze' && a.typ === 'cloze') {
    const luecken = klausurCloze(k.vorne).filter((t) => t.art === 'luecke') as Extract<KlausurClozeTeil, { art: 'luecke' }>[];
    if (!luecken.length) return 'falsch';
    // Jede Lücke einzeln (gleiche Nummer mehrfach = mehrere Felder)
    const ok = luecken.filter((l, i) => gleicheAntwort(a.luecken[i] ?? '', l.antwort)).length;
    return ausAnteil(ok / luecken.length);
  }
  if (k.typ === 'reihenfolge' && a.typ === 'reihenfolge') {
    const el = k.elemente ?? [];
    if (!el.length) return 'falsch';
    const ok = el.filter((e, pos) => a.folge[pos] !== undefined && el[a.folge[pos]!] === e).length;
    return ausAnteil(ok / el.length);
  }
  if (k.typ === 'zuordnung' && a.typ === 'zuordnung') {
    const paare = k.paare ?? [];
    if (!paare.length) return 'falsch';
    return ausAnteil(paare.filter((p, i) => a.gruppen[i] === p.gruppe).length / paare.length);
  }
  return 'falsch';
}

/** IHK-Schlüssel (änderbar): Schwellen in Prozent für die Noten 1–5, darunter 6. */
export function note(prozent: number, schluessel: number[]): number {
  const i = schluessel.findIndex((s) => prozent >= s);
  return i < 0 ? schluessel.length + 1 : i + 1;
}

export interface StationsErgebnis { stationKey: string; punkte: number; max: number; anteil: number }

export function stationsErgebnisse(fragen: ProbeklausurFrage[]): StationsErgebnis[] {
  const m = new Map<string, StationsErgebnis>();
  for (const f of fragen) {
    const e = m.get(f.stationKey) ?? { stationKey: f.stationKey, punkte: 0, max: 0, anteil: 0 };
    e.punkte += f.punkte; e.max += 1; e.anteil = e.punkte / e.max;
    m.set(f.stationKey, e);
  }
  return [...m.values()].sort((a, b) => a.anteil - b.anteil || a.stationKey.localeCompare(b.stationKey));
}

export interface AuswertungsEingabe {
  id?: string;
  titel: string;
  pruefungId?: string;
  begonnenAm: Date;
  zeitlimitMin: number;
  karten: Karte[];
  ergebnisse: Ergebnis[];
  markiert?: boolean[];
  schluessel: number[];
}

export function werteAus(e: AuswertungsEingabe, jetzt: Date): Probeklausur {
  const fragen: ProbeklausurFrage[] = e.karten.map((k, i) => {
    const ergebnis = e.ergebnisse[i] ?? 'falsch';
    const f: ProbeklausurFrage = { karteId: k.id, stationKey: stationKey(k), typ: k.typ, punkte: PUNKTE[ergebnis], ergebnis };
    if (e.markiert?.[i]) f.markiert = true;
    return f;
  });
  const punkte = fragen.reduce((s, f) => s + f.punkte, 0);
  const maxPunkte = fragen.length;
  const prozent = maxPunkte ? Math.round((punkte / maxPunkte) * 1000) / 10 : 0;
  const pk: Probeklausur = {
    id: e.id ?? crypto.randomUUID(), titel: e.titel, begonnenAm: e.begonnenAm.toISOString(), abgegebenAm: jetzt.toISOString(),
    zeitlimitMin: e.zeitlimitMin, fragen, punkte, maxPunkte, prozent, note: note(prozent, e.schluessel), geaendertAm: jetzt.toISOString(),
  };
  if (e.pruefungId) pk.pruefungId = e.pruefungId;
  return pk;
}

/**
 * Speichert die Probeklausur. Nicht richtig beantwortete Karten zählen nicht als FSRS-Bewertung,
 * sondern bekommen das Flag `schwaeche` (Pfad „Meine Schwächen“).
 */
export async function speichereProbeklausur(d: LernDb, pk: Probeklausur): Promise<number> {
  const schwach = [...new Set(pk.fragen.filter((f) => f.ergebnis !== 'richtig').map((f) => f.karteId))];
  await d.transaction('rw', d.probeklausuren, d.karten, async () => {
    await d.probeklausuren.put(pk);
    for (const id of schwach) await d.karten.update(id, { schwaeche: true, schwaecheSeit: pk.abgegebenAm, geaendertAm: pk.abgegebenAm });
  });
  return schwach.length;
}

// ---------- Meine Schwächen ----------

/** Wie oft in Folge Gut/Leicht nötig sind, damit eine Karte den Schwächen-Pfad verlässt. */
export const SCHWAECHE_RAUS_NACH = 2;

/** true, wenn die letzten zwei wirksamen Bewertungen seit der Markierung Gut oder Leicht waren. */
export function schwaecheUeberwunden(k: Pick<Karte, 'schwaeche' | 'schwaecheSeit'>, ereignisse: Lernereignis[]): boolean {
  if (!k.schwaeche) return false;
  const seit = k.schwaecheSeit ?? '';
  const folge = wirksameEreignisse(ereignisse).filter((e) => e.zeitpunkt >= seit).sort((a, b) => a.zeitpunkt.localeCompare(b.zeitpunkt));
  const letzte = folge.slice(-SCHWAECHE_RAUS_NACH);
  return letzte.length === SCHWAECHE_RAUS_NACH && letzte.every((e) => e.bewertung >= 3);
}

/** Nach jeder Bewertung (und Rücknahme) aufrufen: hebt das Flag auf, wenn die Schwäche überwunden ist. */
export async function aktualisiereSchwaeche(d: LernDb, karteId: string, jetzt: Date): Promise<void> {
  const k = await d.karten.get(karteId);
  if (!k?.schwaeche) return;
  const ereignisse = await d.lernereignisse.where('karteId').equals(karteId).toArray();
  if (schwaecheUeberwunden(k, ereignisse)) {
    const { schwaeche: _s, schwaecheSeit: _z, ...rest } = k;
    await d.karten.put({ ...rest, geaendertAm: jetzt.toISOString() });
  }
}

/** Nächste Abfrage im Pfad „Meine Schwächen“: früheste Fälligkeit zuerst, nie zweimal direkt hintereinander. */
export function naechsteSchwaeche(karten: Karte[], zustaende: Map<string, Card>, zuletzt?: string): Abfrage | null {
  const liste = karten.filter((k) => k.schwaeche && k.status === 'geprueft').flatMap((k) => abfragenFuerKarte(k))
    .map((a) => ({ a, due: zustaende.get(a.abfrageId)?.due.getTime() ?? 0 }))
    .sort((x, y) => x.due - y.due || x.a.abfrageId.localeCompare(y.a.abfrageId))
    .map((x) => x.a);
  return liste.find((a) => a.abfrageId !== zuletzt) ?? liste[0] ?? null;
}
