// Fügt die Textstücke einer PDF-Seite (pdf.js getTextContent) zu Zeilen zusammen.

export interface TextStueck {
  str: string;
  /** linke Kante (PDF-Koordinaten, y wächst nach oben) */
  x: number;
  y: number;
  hoehe: number;
  breite: number;
}

interface Zeile {
  y: number;
  hoehe: number;
  stuecke: TextStueck[];
}

/** Zwei Stücke liegen auf einer Zeile, wenn ihre Grundlinien weniger als die halbe (kleinere) Schrifthöhe trennt. */
export function stueckeZuZeilen(stuecke: TextStueck[]): string[] {
  const zeilen: Zeile[] = [];
  for (const s of stuecke) {
    if (!s.str || !s.str.trim()) continue;
    const h = s.hoehe > 0 ? s.hoehe : 10;
    const ziel = zeilen.find((z) => Math.abs(z.y - s.y) < 0.5 * Math.min(z.hoehe, h));
    if (ziel) ziel.stuecke.push(s);
    else zeilen.push({ y: s.y, hoehe: h, stuecke: [s] });
  }
  zeilen.sort((a, b) => b.y - a.y);
  return zeilen
    .map((z) => {
      const teile = [...z.stuecke].sort((a, b) => a.x - b.x);
      let text = '';
      let ende = -Infinity;
      for (const t of teile) {
        const luecke = t.x - ende;
        if (text && luecke > 0.15 * z.hoehe && !/\s$/.test(text) && !/^\s/.test(t.str)) text += ' ';
        text += t.str;
        ende = t.x + t.breite;
      }
      return text.replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);
}
