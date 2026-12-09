// Fügt die Textstücke einer PDF-Seite (pdf.js getTextContent) zu Zeilen zusammen.

export interface TextStueck {
  str: string;
  /** linke Kante (PDF-Koordinaten, y wächst nach oben) */
  x: number;
  y: number;
  hoehe: number;
  breite: number;
}

/** Phase 3: Zeile mit linker x-Position und Schrifthöhe (für Folgezeilen B8, Titelfolien B2). */
export interface TextZeile {
  text: string;
  x: number;
  y: number;
  hoehe: number;
}

interface Reihe {
  y: number;
  hoehe: number;
  stuecke: TextStueck[];
}

/** Stücke derselben Grundlinie (Abstand < halbe kleinere Schrifthöhe), von oben nach unten. */
function reihenBilden(stuecke: TextStueck[]): Reihe[] {
  const reihen: Reihe[] = [];
  for (const s of stuecke) {
    if (!s.str || !s.str.trim()) continue;
    const h = s.hoehe > 0 ? s.hoehe : 10;
    const ziel = reihen.find((z) => Math.abs(z.y - s.y) < 0.5 * Math.min(z.hoehe, h));
    if (ziel) { ziel.stuecke.push(s); ziel.hoehe = Math.max(ziel.hoehe, h); } else reihen.push({ y: s.y, hoehe: h, stuecke: [s] });
  }
  for (const r of reihen) r.stuecke.sort((a, b) => a.x - b.x);
  return reihen.sort((a, b) => b.y - a.y);
}

function zeileAus(stuecke: TextStueck[], y: number, hoehe: number): TextZeile | null {
  let text = '';
  let ende = -Infinity;
  for (const t of stuecke) {
    const luecke = t.x - ende;
    if (text && luecke > 0.15 * hoehe && !/\s$/.test(text) && !/^\s/.test(t.str)) text += ' ';
    text += t.str;
    ende = t.x + t.breite;
  }
  text = text.replace(/\s+/g, ' ').trim();
  const erstes = stuecke.find((s) => s.str.trim());
  return text && erstes ? { text, x: erstes.x, y, hoehe } : null;
}

/** Linke Kante der rechten Gruppe, wenn zwischen zwei Stücken einer Reihe eine Lücke > 25 % der Seitenbreite liegt. */
function spaltenLuecke(r: Reihe, seitenBreite: number): number | null {
  for (let i = 1; i < r.stuecke.length; i++) {
    const vorher = r.stuecke[i - 1]!;
    if (r.stuecke[i]!.x - (vorher.x + vorher.breite) > 0.25 * seitenBreite) return r.stuecke[i]!.x;
  }
  return null;
}

/**
 * Zwei Stücke liegen auf einer Zeile, wenn ihre Grundlinien weniger als die halbe (kleinere) Schrifthöhe trennt.
 * B10: Wiederholt sich über mindestens zwei Reihen eine Lücke > 25 % der Seitenbreite an derselben Stelle
 * (± 5 % der Breite), ist die Seite zweispaltig: Kopfzeilen davor, dann die linke Spalte, dann die rechte,
 * dann Zeilen danach.
 */
export function stueckeZuZeilen(stuecke: TextStueck[], seitenBreite?: number): TextZeile[] {
  const reihen = reihenBilden(stuecke);
  const breite = seitenBreite ?? Math.max(0, ...stuecke.map((s) => s.x + s.breite));
  const luecken = reihen.map((r) => (breite > 0 ? spaltenLuecke(r, breite) : null));
  const toleranz = 0.05 * breite;
  // häufigste Spaltengrenze (mindestens zwei Reihen)
  let grenze: number | null = null;
  let beste = 1;
  for (const l of luecken) {
    if (l === null) continue;
    const n = luecken.filter((m) => m !== null && Math.abs(m - l) <= toleranz).length;
    if (n > beste) { beste = n; grenze = l; }
  }
  const alsZeile = (r: Reihe, teil?: TextStueck[]) => zeileAus(teil ?? r.stuecke, r.y, r.hoehe);
  if (grenze === null) return reihen.map((r) => alsZeile(r)).filter((z): z is TextZeile => !!z);

  const g = grenze - toleranz;
  const mitLuecke = luecken.map((l) => l !== null && Math.abs(l - grenze!) <= toleranz);
  const erste = mitLuecke.indexOf(true);
  const letzte = mitLuecke.lastIndexOf(true);
  const kopf = reihen.slice(0, erste).map((r) => alsZeile(r));
  const fuss = reihen.slice(letzte + 1).map((r) => alsZeile(r));
  const mitte = reihen.slice(erste, letzte + 1);
  const links = mitte.map((r) => alsZeile(r, r.stuecke.filter((s) => s.x < g)));
  const rechts = mitte.map((r) => alsZeile(r, r.stuecke.filter((s) => s.x >= g)));
  return [...kopf, ...links, ...rechts, ...fuss].filter((z): z is TextZeile => !!z);
}

/** Zeilen und ihre Lage getrennt (so speichert die App Seitentexte; Höhe/x auf 0,1 gerundet). */
export function zeilenUndLayout(zeilen: TextZeile[]): { zeilen: string[]; layout: { x: number; h: number }[] } {
  return {
    zeilen: zeilen.map((z) => z.text),
    layout: zeilen.map((z) => ({ x: Math.round(z.x * 10) / 10, h: Math.round(z.hoehe * 10) / 10 })),
  };
}
