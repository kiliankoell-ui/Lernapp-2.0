import type { Card } from 'ts-fsrs';
import type { Karte, Lernpfad, PruefungsArt, Station } from '../db/typen';
import { karteSicher } from './fortschritt';

// Kompetenzschwerpunkte (SP) der OTA-Ausbildung (Phase 3, M18) nach ATA-OTA-APrV, Anlage 3.
// Nur öffentliche Rechtsangaben (Nummer, Titel, Stunden, Prüfungsteil), keine Inhalte.
// Hinweis: Die Langtitel sind vorerst die Kurztitel aus dem Bauauftrag (gesetze-im-internet.de war beim Bauen nicht
// erreichbar). Den Wortlaut der Anlage 3 hier in `langtitel` eintragen.

export type Pruefungsteil = 'schriftlich' | 'muendlich' | 'praxis';

export interface Schwerpunkt {
  nr: number;
  kurztitel: string;
  langtitel: string;
  stunden: number;
  teil: Pruefungsteil;
  /** Klausur im schriftlichen Teil (1–3) */
  klausur?: 1 | 2 | 3;
  /** Anzeige des Prüfungsteils */
  pruefung: string;
}

export const SCHWERPUNKTE: readonly Schwerpunkt[] = [
  { nr: 1, kurztitel: 'Berufsaufgaben planen und ausführen', langtitel: 'Berufsaufgaben planen und ausführen', stunden: 880, teil: 'schriftlich', klausur: 1, pruefung: 'schriftlich (Klausur 1)' },
  { nr: 2, kurztitel: 'Diagnostik und Therapie', langtitel: 'Diagnostik und Therapie', stunden: 340, teil: 'schriftlich', klausur: 2, pruefung: 'schriftlich (Klausur 2)' },
  { nr: 3, kurztitel: 'Interdisziplinär handeln', langtitel: 'Interdisziplinär handeln', stunden: 120, teil: 'muendlich', pruefung: 'mündlich' },
  { nr: 4, kurztitel: 'Persönlichkeit und Berufsverständnis', langtitel: 'Persönlichkeit und Berufsverständnis', stunden: 120, teil: 'muendlich', pruefung: 'mündlich' },
  { nr: 5, kurztitel: 'Recht und Qualität', langtitel: 'Recht und Qualität', stunden: 140, teil: 'schriftlich', klausur: 3, pruefung: 'schriftlich (Klausur 3, mit SP 8)' },
  { nr: 6, kurztitel: 'Kommunikation mit Patienten und Angehörigen', langtitel: 'Kommunikation mit Patienten und Angehörigen', stunden: 120, teil: 'muendlich', pruefung: 'mündlich' },
  { nr: 7, kurztitel: 'Krisen und Notfälle', langtitel: 'Krisen und Notfälle', stunden: 40, teil: 'praxis', pruefung: '– (in Praxis/Unterricht)' },
  { nr: 8, kurztitel: 'Hygiene', langtitel: 'Hygiene', stunden: 140, teil: 'schriftlich', klausur: 3, pruefung: 'schriftlich (Klausur 3, mit SP 5)' },
];

/** Stunden zur freien Verteilung (nicht einem SP zugeordnet) */
export const FREIE_STUNDEN = 200;

export const PRUEFUNGSTEILE: { teil: Pruefungsteil; titel: string }[] = [
  { teil: 'schriftlich', titel: 'Schriftliche Prüfung' },
  { teil: 'muendlich', titel: 'Mündliche Prüfung' },
  { teil: 'praxis', titel: 'Praxis und Unterricht (ohne eigenen Prüfungsteil)' },
];

export const schwerpunkt = (nr: number) => SCHWERPUNKTE.find((s) => s.nr === nr);
export const istSpNummer = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 8;

/** SP-Nummern aus `Lernpfad.schwerpunkte` (Zahlen; ältere freie Texte wie „3“ oder „SP 3“ werden mitgelesen) */
export function spNummern(liste: readonly (number | string)[] | undefined): number[] {
  const nr = new Set<number>();
  for (const x of liste ?? []) {
    if (istSpNummer(x)) nr.add(x);
    else if (typeof x === 'string') {
      const m = /^\s*(?:SP|Kompetenzschwerpunkt)?\s*([1-8])\s*$/i.exec(x);
      if (m) nr.add(Number(m[1]));
    }
  }
  return [...nr].sort((a, b) => a - b);
}

/** Freie Texte in `Lernpfad.schwerpunkte`, die keine SP-Nummer sind (aus Phase 1/2) */
export const spFreieTexte = (liste: readonly (number | string)[] | undefined) =>
  (liste ?? []).filter((x): x is string => typeof x === 'string' && spNummern([x]).length === 0);

/** Wirksame SP einer Station: eigene Angabe überschreibt den Lernpfad */
export function stationsSchwerpunkte(lp: Pick<Lernpfad, 'schwerpunkte'>, st: Pick<Station, 'schwerpunkte'>): number[] {
  return st.schwerpunkte ? spNummern(st.schwerpunkte) : spNummern(lp.schwerpunkte);
}

/** Schlüssel `lernpfadId/stationId` aller Stationen mit mindestens einem der SP */
export function stationenDerSchwerpunkte(lernpfade: Lernpfad[], sp: readonly number[]): string[] {
  if (!sp.length) return [];
  const ziel = new Set(sp);
  return lernpfade.flatMap((lp) => lp.stationen
    .filter((st) => stationsSchwerpunkte(lp, st).some((n) => ziel.has(n)))
    .map((st) => `${lp.id}/${st.id}`));
}

/** Vorschlag für den Stoff einer Prüfung nach Art (und Klausur 1–3 bei der schriftlichen) */
export function vorgeschlageneSchwerpunkte(art: PruefungsArt, klausur?: number): number[] {
  if (art === 'staatlich_schriftlich') {
    const teil = SCHWERPUNKTE.filter((s) => s.teil === 'schriftlich');
    return (klausur ? teil.filter((s) => s.klausur === klausur) : teil).map((s) => s.nr);
  }
  if (art === 'staatlich_muendlich') return SCHWERPUNKTE.filter((s) => s.teil === 'muendlich').map((s) => s.nr);
  return [];
}

export interface SpUebersicht {
  sp: Schwerpunkt;
  karten: number;
  sicher: number;
  /** Anteil sicher (0–1), null ohne Karten */
  anteil: number | null;
  lernpfade: { id: string; titel: string }[];
}

/** Kacheln für den Bildschirm „Ausbildung“: Karten (ohne verworfene), sichere Karten, zugeordnete Lernpfade je SP */
export function spUebersicht(lernpfade: Lernpfad[], karten: Karte[], zustaende: Map<string, Card>, jetzt: Date): SpUebersicht[] {
  const spJeStation = new Map<string, number[]>();
  for (const lp of lernpfade) for (const st of lp.stationen) spJeStation.set(`${lp.id}/${st.id}`, stationsSchwerpunkte(lp, st));
  return SCHWERPUNKTE.map((sp) => {
    const eigene = karten.filter((k) => k.status !== 'verworfen' && (spJeStation.get(`${k.lernpfadId}/${k.stationId}`) ?? []).includes(sp.nr));
    const sicher = eigene.filter((k) => karteSicher(k, zustaende, jetzt)).length;
    const lps = lernpfade.filter((lp) => spNummern(lp.schwerpunkte).includes(sp.nr) || lp.stationen.some((st) => stationsSchwerpunkte(lp, st).includes(sp.nr)));
    return { sp, karten: eigene.length, sicher, anteil: eigene.length ? sicher / eigene.length : null, lernpfade: lps.map((l) => ({ id: l.id, titel: l.titel })) };
  });
}

/** Ersetzt die SP-Nummern einer Lernpfad-Liste, freie Texte aus Phase 1/2 bleiben */
export function mitSchwerpunkten(liste: readonly (number | string)[], sp: readonly number[]): (number | string)[] {
  return [...[...new Set(sp)].filter(istSpNummer).sort((a, b) => a - b), ...spFreieTexte(liste)];
}
