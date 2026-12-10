/**
 * Wie viel einer PDF-Seite bedeckt das größte Bild? (Phase 3, „Seite hat Bild“ für Bild-Verdecken-Vorschläge)
 *
 * Rein und ohne pdf.js-Abhängigkeit: bekommt die Operatorliste einer Seite (Codes + Argumente) und die Codes der
 * wenigen Operatoren, die zählen. Ein Bild wird in pdf.js ins Einheitsquadrat gemalt und mit der aktuellen
 * Transformationsmatrix (CTM) auf die Seite gebracht – die Fläche ist also |a·d − b·c| der CTM.
 */
export interface BildOps {
  save: number;
  restore: number;
  transform: number;
  paintFormXObjectBegin: number;
  paintFormXObjectEnd: number;
  bilder: number[];
}

type Matrix = [number, number, number, number, number, number];
const EINHEIT: Matrix = [1, 0, 0, 1, 0, 0];

function mal(m: Matrix, n: Matrix): Matrix {
  // n zuerst, dann m (PDF: neue CTM = n × alte CTM)
  return [
    n[0] * m[0] + n[1] * m[2], n[0] * m[1] + n[1] * m[3],
    n[2] * m[0] + n[3] * m[2], n[2] * m[1] + n[3] * m[3],
    n[4] * m[0] + n[5] * m[2] + m[4], n[4] * m[1] + n[5] * m[3] + m[5],
  ];
}

const istMatrix = (x: unknown): x is Matrix => Array.isArray(x) && x.length === 6 && x.every((v) => typeof v === 'number');

/** Anteil (0–1) der Seitenfläche, den das größte einzelne Bild bedeckt. */
export function groessterBildAnteil(fnArray: ArrayLike<number>, argsArray: ArrayLike<unknown>, ops: BildOps, seitenFlaeche: number): number {
  if (!(seitenFlaeche > 0)) return 0;
  const bildOps = new Set(ops.bilder);
  const stapel: Matrix[] = [];
  let ctm: Matrix = EINHEIT;
  let groesste = 0;
  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i] as number;
    const args = argsArray[i] as unknown[] | null | undefined;
    if (fn === ops.save) stapel.push(ctm);
    else if (fn === ops.restore) ctm = stapel.pop() ?? EINHEIT;
    else if (fn === ops.transform && Array.isArray(args) && args.length >= 6) ctm = mal(ctm, args.slice(0, 6) as Matrix);
    else if (fn === ops.paintFormXObjectBegin) {
      stapel.push(ctm);
      if (Array.isArray(args) && istMatrix(args[0])) ctm = mal(ctm, args[0]);
    } else if (fn === ops.paintFormXObjectEnd) ctm = stapel.pop() ?? EINHEIT;
    else if (bildOps.has(fn)) groesste = Math.max(groesste, Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]));
  }
  return Math.min(1, groesste / seitenFlaeche);
}
