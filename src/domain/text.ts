// Textfaltung für Suche und Vergleich: Kleinschreibung, Umlaute gleichsetzen (ä=ae, ß=ss), Akzente weg.
export function falte(text: string): string {
  return text.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Wörter eines Textes in gefalteter Form (für einfache Suche „alle Wörter kommen vor“). */
export function suchWoerter(text: string): string[] {
  return falte(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// ---------- Eigene Antwort vergleichen (2026-12-11, nachts) ----------
export type AntwortVergleich = { art: 'gleich' } | { art: 'teilweise' | 'anders'; treffer: number; von: number };

const ohneZeichen = (t: string) => suchWoerter(t).join(' ');
/** Kernbegriffe: Wörter ab 4 Buchstaben ohne häufige Füllwörter (Groß/Klein, Umlaut-Schreibweise egal). */
const FUELL = new Set(['eine', 'einer', 'eines', 'einem', 'einen', 'oder', 'und', 'auch', 'nicht', 'wird', 'werden', 'sind', 'dass', 'durch', 'beim', 'nach', 'sowie', 'damit', 'wenn', 'dann', 'noch', 'mehr', 'sehr', 'zwei', 'drei']);
const kern = (t: string) => [...new Set(suchWoerter(t).filter((w) => w.length >= 4 && !FUELL.has(w)))];

/**
 * Vergleicht eine eingetippte Antwort mit der Rückseite – nur als Hilfe, die Bewertung trifft der Mensch.
 * „gleich“: gleicher Text (ohne Satzzeichen) oder die kurze Musterantwort (≤ 5 Wörter) steckt ganz darin.
 * Sonst Anteil der Kernbegriffe der Musterantwort, die vorkommen (Wortanfänge zählen: „Magens“ trifft „Magen“).
 */
export function vergleicheAntwort(eigene: string, muster: string): AntwortVergleich {
  const e = ohneZeichen(eigene), m = ohneZeichen(muster);
  if (!e) return { art: 'anders', treffer: 0, von: kern(muster).length };
  if (e === m || (m.split(' ').length <= 5 && ` ${e} `.includes(` ${m} `))) return { art: 'gleich' };
  const begriffe = kern(muster);
  if (!begriffe.length) return { art: 'anders', treffer: 0, von: 0 };
  const woerter = suchWoerter(eigene);
  const treffer = begriffe.filter((b) => woerter.some((w) => w.startsWith(b.slice(0, Math.max(4, b.length - 2))) || b.startsWith(w) && w.length >= 4)).length;
  return { art: treffer / begriffe.length >= 0.5 ? 'teilweise' : 'anders', treffer, von: begriffe.length };
}
