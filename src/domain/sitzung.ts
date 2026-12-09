import type { Bewertung } from '../db/typen';

// Zusammenfassung einer Lernsitzung (M15): Anzahl, Lernzeit und Trefferquote.
// Treffer = Gut oder Leicht (wie in der Statistik).

export interface SitzungsBewertung { bewertung: Bewertung; dauerMs: number }

export interface SitzungsZusammenfassung {
  anzahl: number;
  zeitMs: number;
  zeitText: string;
  /** Anteil Gut/Leicht (0–1); null ohne Bewertung */
  quote: number | null;
  quoteText: string;
  /** Anzahl je Bewertung 1–4 */
  verteilung: [number, number, number, number];
  /** Längste Folge von Treffern (Gut/Leicht) in der Sitzung */
  besteFolge: number;
}

/** Treffer in Folge am Ende der Liste (für den „n in Folge“-Hinweis beim Lernen). */
export function trefferInFolge(liste: SitzungsBewertung[]): number {
  let n = 0;
  for (let i = liste.length - 1; i >= 0 && liste[i]!.bewertung >= 3; i--) n++;
  return n;
}

/** Ab so vielen Treffern in Folge zeigt das Lernen einen kleinen Hinweis. */
export const FOLGE_AB = 3;

export function zeitText(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
}

export function sitzungsZusammenfassung(liste: SitzungsBewertung[]): SitzungsZusammenfassung {
  const verteilung: [number, number, number, number] = [0, 0, 0, 0];
  for (const b of liste) verteilung[(b.bewertung - 1) as 0 | 1 | 2 | 3] += 1;
  const zeitMs = liste.reduce((s, b) => s + b.dauerMs, 0);
  const quote = liste.length ? (verteilung[2] + verteilung[3]) / liste.length : null;
  return {
    anzahl: liste.length, zeitMs, zeitText: zeitText(zeitMs), quote,
    quoteText: quote === null ? '–' : `${Math.round(quote * 100)} %`, verteilung,
    besteFolge: liste.reduce((a, b) => (b.bewertung >= 3 ? { lauf: a.lauf + 1, max: Math.max(a.max, a.lauf + 1) } : { lauf: 0, max: a.max }), { lauf: 0, max: 0 }).max,
  };
}
