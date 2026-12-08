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
