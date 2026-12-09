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
}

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
  };
}
