import type { Card } from 'ts-fsrs';
import type { Karte, Lernpfad, Pruefung, Probeklausur } from '../db/typen';
import { abfragenFuerKarte, type Abfrage } from './abfragen';
import { abrufwahrscheinlichkeit } from './fsrs';
import { mitSpStoff, naechstePruefung, PUFFER_TAGE, stoffSchluessel, tageBis } from './pruefungen';
import { lerntagBeginn, lerntagSchluessel } from './zeit';

// Prüfungsmodus (2026-12-10, Kilian: Ideenliste Punkt 5). In den letzten 7 Tagen vor dem nächsten Termin:
// neue Karten nur noch aus dem Prüfungsstoff (ab Termin − 1 gar keine), fällige Wiederholungen des Stoffs zuerst,
// „Prüfungsstoff wiederholen“ (unsichere Abfragen des Stoffs zuerst) und täglich eine Mini-Probeklausur.

export const PRUEFUNGSMODUS_TAGE = 7;
/** Höchstens so viele Abfragen je „Prüfungsstoff wiederholen“-Sitzung. */
export const STOFF_SITZUNG_MAX = 30;
export const MINI_KLAUSUR = { anzahl: 10, minuten: 10 } as const;

export interface PruefungsModus {
  pruefung: Pruefung;
  tage: number;
  /** Stationen des Stoffs (`lernpfadId/stationId`), inkl. der Stationen der Schwerpunkte */
  stoff: Set<string>;
  /** Neue Karten noch erlaubt (bis Termin − PUFFER_TAGE, wie der Lernplan) */
  neueErlaubt: boolean;
}

/** Aktiv, wenn der nächste Termin in 0–7 Tagen ist, Stoff hat und der Modus dafür nicht ausgeschaltet wurde. */
export function pruefungsModus(pruefungen: Pruefung[], lernpfade: Lernpfad[], jetzt: Date, aus?: string): PruefungsModus | null {
  const p = naechstePruefung(pruefungen, jetzt);
  if (!p || p.id === aus) return null;
  const tage = tageBis(p.datum, jetzt);
  if (tage > PRUEFUNGSMODUS_TAGE) return null;
  const stoff = new Set(mitSpStoff(p, lernpfade).stationIds);
  if (!stoff.size) return null;
  return { pruefung: p, tage, stoff, neueErlaubt: tage >= PUFFER_TAGE };
}

/**
 * Abfragen für „Prüfungsstoff wiederholen“: schon gelernte Abfragen angenommener Stoff-Karten, die heute noch nicht
 * bewertet wurden, die unsichersten (niedrigste Abrufwahrscheinlichkeit) zuerst; höchstens STOFF_SITZUNG_MAX.
 */
export function stoffWiederholung(karten: Karte[], zustaende: Map<string, Card>, stoff: Set<string>, jetzt: Date): Abfrage[] {
  const heute = lerntagBeginn(jetzt).getTime();
  return karten
    .filter((k) => k.status === 'geprueft' && stoff.has(stoffSchluessel(k)))
    .flatMap((k) => abfragenFuerKarte(k))
    .flatMap((a) => {
      const z = zustaende.get(a.abfrageId);
      if (!z || (z.last_review && new Date(z.last_review).getTime() >= heute)) return [];
      return [{ a, r: abrufwahrscheinlichkeit(z, jetzt) }];
    })
    .sort((x, y) => x.r - y.r || x.a.abfrageId.localeCompare(y.a.abfrageId))
    .slice(0, STOFF_SITZUNG_MAX)
    .map((x) => x.a);
}

/** Wurde heute schon eine Probeklausur zu dieser Prüfung geschrieben? */
export function miniKlausurHeute(probeklausuren: Pick<Probeklausur, 'pruefungId' | 'abgegebenAm'>[], pruefungId: string, jetzt: Date): boolean {
  const tag = lerntagSchluessel(jetzt);
  return probeklausuren.some((p) => p.pruefungId === pruefungId && lerntagSchluessel(new Date(p.abgegebenAm)) === tag);
}

// ---------- Station gezielt lernen (2026-12-11, nachts) ----------
export const STATION_SITZUNG = { max: 30, neu: 10 } as const;

/**
 * Feste Liste für „Station lernen“ (`#/lernen?modus=station&station=lp/st`): zuerst fällige Abfragen (bis zum nächsten
 * Lerntag, früheste zuerst), dann bis zu 10 neue in Kartenreihenfolge, dann die übrigen gelernten, heute noch nicht bewerteten
 * – unsicherste zuerst. Höchstens 30. Neue Karten zählen normal (auch zum Tageskontingent „neue heute“).
 */
export function stationsSitzung(karten: Karte[], zustaende: Map<string, Card>, station: string | ((k: Karte) => boolean), jetzt: Date): Abfrage[] {
  const heute = lerntagBeginn(jetzt).getTime();
  const morgen = heute + 24 * 3600_000;
  // Station `lp/st` oder (Module und Themen) beliebige Auswahl, z. B. alle Stationen eines Themas
  const passt = typeof station === 'string' ? (k: Karte) => stoffSchluessel(k) === station : station;
  const abfragen = karten
    .filter((k) => k.status === 'geprueft' && passt(k))
    .flatMap((k) => abfragenFuerKarte(k));
  const faellig: { a: Abfrage; due: number }[] = [];
  const neu: Abfrage[] = [];
  const uebrig: { a: Abfrage; r: number }[] = [];
  for (const a of abfragen) {
    const z = zustaende.get(a.abfrageId);
    if (!z) { neu.push(a); continue; }
    const due = new Date(z.due).getTime();
    if (due < morgen) faellig.push({ a, due });
    else if (!z.last_review || new Date(z.last_review).getTime() < heute) uebrig.push({ a, r: abrufwahrscheinlichkeit(z, jetzt) });
  }
  return [
    ...faellig.sort((x, y) => x.due - y.due).map((x) => x.a),
    ...neu.slice(0, STATION_SITZUNG.neu),
    ...uebrig.sort((x, y) => x.r - y.r).map((x) => x.a),
  ].slice(0, STATION_SITZUNG.max);
}
