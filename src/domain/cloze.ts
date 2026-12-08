// Lückentext: {{c1::Antwort}} oder {{c1::Antwort::Tipp}}. Jede Nummer ergibt eine eigene Abfrage.
const MUSTER = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/g;

export function lueckenNummern(text: string): number[] {
  const nummern = new Set<number>();
  for (const m of text.matchAll(MUSTER)) nummern.add(Number(m[1]));
  return [...nummern].sort((a, b) => a - b);
}

export type ClozeTeil =
  | { art: 'text'; text: string }
  | { art: 'luecke'; antwort: string; tipp?: string; aktiv: boolean };

/** Zerlegt den Text für die Abfrage der Lücke `aktiv`; andere Lücken werden als Text gezeigt. */
export function zerlegeCloze(text: string, aktiv: number): ClozeTeil[] {
  const teile: ClozeTeil[] = [];
  let pos = 0;
  for (const m of text.matchAll(MUSTER)) {
    const start = m.index ?? 0;
    if (start > pos) teile.push({ art: 'text', text: text.slice(pos, start) });
    const nummer = Number(m[1]);
    if (nummer === aktiv) teile.push({ art: 'luecke', antwort: m[2] ?? '', tipp: m[3], aktiv: true });
    else teile.push({ art: 'text', text: m[2] ?? '' });
    pos = start + m[0].length;
  }
  if (pos < text.length) teile.push({ art: 'text', text: text.slice(pos) });
  return teile;
}

/** Klartext ohne Lückenmarkierung (für Listen und Vorschau). */
export function clozeKlartext(text: string): string {
  return text.replace(MUSTER, (_, __, antwort: string) => antwort);
}
