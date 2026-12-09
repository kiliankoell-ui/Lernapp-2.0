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

// ---------- Lücke per Antippen (Phase 2, M8) ----------

export type ClozeToken =
  | { art: 'text'; text: string }
  | { art: 'wort'; text: string; start: number; ende: number }
  | { art: 'luecke'; text: string; nummer: number; start: number; ende: number };

const WORT = /[\p{L}\p{N}]+(?:[-–./,][\p{L}\p{N}]+)*/gu;

/** Zerlegt einen Lückentext in antippbare Wörter, vorhandene Lücken und Zwischentext. */
export function clozeTokens(text: string): ClozeToken[] {
  const tokens: ClozeToken[] = [];
  const textTeil = (von: number, bis: number) => {
    const stueck = text.slice(von, bis);
    let pos = 0;
    for (const m of stueck.matchAll(WORT)) {
      const s = m.index ?? 0;
      if (s > pos) tokens.push({ art: 'text', text: stueck.slice(pos, s) });
      tokens.push({ art: 'wort', text: m[0], start: von + s, ende: von + s + m[0].length });
      pos = s + m[0].length;
    }
    if (pos < stueck.length) tokens.push({ art: 'text', text: stueck.slice(pos) });
  };
  let pos = 0;
  for (const m of text.matchAll(MUSTER)) {
    const s = m.index ?? 0;
    if (s > pos) textTeil(pos, s);
    tokens.push({ art: 'luecke', text: m[2] ?? '', nummer: Number(m[1]), start: s, ende: s + m[0].length });
    pos = s + m[0].length;
  }
  if (pos < text.length) textTeil(pos, text.length);
  return tokens;
}

/** Macht aus dem Textbereich [start, ende) die nächste Lücke {{cN::…}} (N = höchste vorhandene + 1). */
export function setzeLuecke(text: string, start: number, ende: number): string {
  const n = Math.max(0, ...lueckenNummern(text)) + 1;
  return `${text.slice(0, start)}{{c${n}::${text.slice(start, ende)}}}${text.slice(ende)}`;
}

/** Löst die Lücke an [start, ende) wieder in normalen Text auf. */
export function entferneLuecke(text: string, start: number, ende: number): string {
  const markup = text.slice(start, ende);
  const m = /^\{\{c\d+::(.*?)(?:::(.*?))?\}\}$/.exec(markup);
  return m ? text.slice(0, start) + m[1] + text.slice(ende) : text;
}
