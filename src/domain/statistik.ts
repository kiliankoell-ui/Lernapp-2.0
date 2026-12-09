import { State, type Card } from 'ts-fsrs';
import type { Karte, Lernereignis, Lernpfad, Probeklausur } from '../db/typen';
import { abfragenFuerKarte } from './abfragen';
import { istSicher, wirksameEreignisse } from './fsrs';
import { lerntagBeginn, lerntagSchluessel } from './zeit';

// Statistik (Phase 2, M13): reine Auswertungen für die Diagramme.

export interface TagesWert { tag: string; wert: number }

/** Lerntage (JJJJ-MM-TT) von heute − (anzahl − 1) bis heute bzw. von heute bis heute + (anzahl − 1). */
function lerntage(jetzt: Date, anzahl: number, richtung: -1 | 1): string[] {
  const basis = lerntagBeginn(jetzt);
  const tage: string[] = [];
  for (let i = 0; i < anzahl; i++) {
    const d = new Date(basis);
    d.setDate(d.getDate() + (richtung === -1 ? i - (anzahl - 1) : i));
    d.setHours(12); // Mittag des Lerntags (Sommerzeit egal)
    tage.push(lerntagSchluessel(d));
  }
  return tage;
}

/** Lernzeit in Minuten je Lerntag (letzte 30 Tage, heute zuletzt). Zählt wie „Heute“ auch zurückgenommene Bewertungen. */
export function lernzeitProTag(ereignisse: Pick<Lernereignis, 'zeitpunkt' | 'dauerMs'>[], jetzt: Date, anzahl = 30): TagesWert[] {
  const tage = lerntage(jetzt, anzahl, -1);
  const ms = new Map(tage.map((t) => [t, 0]));
  for (const e of ereignisse) {
    const t = lerntagSchluessel(new Date(e.zeitpunkt));
    if (ms.has(t)) ms.set(t, ms.get(t)! + e.dauerMs);
  }
  return tage.map((tag) => ({ tag, wert: Math.round((ms.get(tag)! / 60000) * 10) / 10 }));
}

/** Fällige Abfragen angenommener Karten je Lerntag (heute + 13). Überfällige zählen zu heute. */
export function prognose(karten: Karte[], zustaende: Map<string, Card>, jetzt: Date, anzahl = 14): TagesWert[] {
  const tage = lerntage(jetzt, anzahl, 1);
  const n = new Map(tage.map((t) => [t, 0]));
  const heute = tage[0]!;
  for (const k of karten) {
    if (k.status !== 'geprueft') continue;
    for (const a of abfragenFuerKarte(k)) {
      const z = zustaende.get(a.abfrageId);
      if (!z) continue;
      const t = z.due <= jetzt ? heute : lerntagSchluessel(z.due);
      if (n.has(t)) n.set(t, n.get(t)! + 1);
    }
  }
  return tage.map((tag) => ({ tag, wert: n.get(tag)! }));
}

export interface Trefferquote { stationKey: string; titel: string; wiederholungen: number; treffer: number; quote: number }

/**
 * Trefferquote je Station: Anteil Gut/Leicht an den Wiederholungen. Wiederholung = jede wirksame Bewertung
 * einer Abfrage außer ihrer ersten. Stationen ohne Wiederholung fehlen.
 */
export function trefferquoten(karten: Karte[], lernpfade: Lernpfad[], ereignisse: Lernereignis[]): Trefferquote[] {
  const station = new Map(karten.map((k) => [k.id, `${k.lernpfadId}/${k.stationId}`]));
  const titel = new Map<string, string>();
  for (const lp of lernpfade) for (const s of lp.stationen) titel.set(`${lp.id}/${s.id}`, `${lp.titel} › ${s.titel}`);
  const gesehen = new Set<string>();
  const m = new Map<string, { w: number; t: number }>();
  for (const e of wirksameEreignisse(ereignisse).sort((a, b) => a.zeitpunkt.localeCompare(b.zeitpunkt))) {
    if (!gesehen.has(e.abfrageId)) { gesehen.add(e.abfrageId); continue; }
    const s = station.get(e.karteId);
    if (!s) continue;
    const x = m.get(s) ?? { w: 0, t: 0 };
    x.w++;
    if (e.bewertung >= 3) x.t++;
    m.set(s, x);
  }
  return [...m].map(([stationKey, x]) => ({ stationKey, titel: titel.get(stationKey) ?? stationKey, wiederholungen: x.w, treffer: x.t, quote: x.t / x.w }))
    .sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
}

export const BESTAND_STUFEN = ['neu', 'lernschritte', 'wiederholung', 'sicher'] as const;
export type BestandStufe = (typeof BESTAND_STUFEN)[number];
export const BESTAND_TITEL: Record<BestandStufe, string> = { neu: 'neu', lernschritte: 'in Lernschritten', wiederholung: 'Wiederholung', sicher: 'sicher' };

export interface Bestand { lernpfadId: string; titel: string; zahlen: Record<BestandStufe, number>; gesamt: number }

/** Bestand je Lernpfad, gezählt in Abfragen angenommener Karten (FSRS-Stand gilt je Abfrage). */
export function bestand(karten: Karte[], lernpfade: Lernpfad[], zustaende: Map<string, Card>, jetzt: Date): Bestand[] {
  return lernpfade.map((lp) => {
    const zahlen: Record<BestandStufe, number> = { neu: 0, lernschritte: 0, wiederholung: 0, sicher: 0 };
    for (const k of karten) {
      if (k.lernpfadId !== lp.id || k.status !== 'geprueft') continue;
      for (const a of abfragenFuerKarte(k)) {
        const z = zustaende.get(a.abfrageId);
        if (!z || z.state === State.New) zahlen.neu++;
        else if (z.state !== State.Review) zahlen.lernschritte++;
        else if (istSicher(z, jetzt)) zahlen.sicher++;
        else zahlen.wiederholung++;
      }
    }
    return { lernpfadId: lp.id, titel: lp.titel, zahlen, gesamt: BESTAND_STUFEN.reduce((s, x) => s + zahlen[x], 0) };
  }).filter((b) => b.gesamt > 0);
}

export interface KlausurPunkt { id: string; datum: string; titel: string; prozent: number; note: number }

/** Probeklausur-Verlauf in zeitlicher Reihenfolge. */
export function klausurVerlauf(pk: Probeklausur[]): KlausurPunkt[] {
  return [...pk].sort((a, b) => a.abgegebenAm.localeCompare(b.abgegebenAm))
    .map((p) => ({ id: p.id, datum: p.abgegebenAm, titel: p.titel, prozent: p.prozent, note: p.note }));
}

/** „Schöne“ Obergrenze für eine Achse (1, 2, 5 × 10ⁿ) und die Teilstriche. */
export function achse(max: number, ziele = 4): { max: number; striche: number[] } {
  if (max <= 0) return { max: 1, striche: [0, 1] };
  const roh = max / ziele;
  const p = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 5, 10].map((f) => f * p).find((s) => s >= roh)!;
  const oben = Math.ceil(max / schritt) * schritt;
  const striche: number[] = [];
  for (let v = 0; v <= oben + 1e-9; v += schritt) striche.push(Math.round(v * 1e6) / 1e6);
  return { max: oben, striche };
}
