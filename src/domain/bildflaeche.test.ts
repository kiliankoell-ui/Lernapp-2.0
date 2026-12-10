import { describe, expect, it } from 'vitest';
import { groessterBildAnteil, type BildOps } from './bildflaeche';

const OPS: BildOps = { save: 1, restore: 2, transform: 3, paintFormXObjectBegin: 4, paintFormXObjectEnd: 5, bilder: [9] };
const SEITE = 800 * 600;

describe('groessterBildAnteil', () => {
  it('misst ein großes Bild über die Transformationsmatrix', () => {
    const fn = [1, 3, 9, 2];
    const args = [null, [400, 0, 0, 300, 100, 100], null, null];
    expect(groessterBildAnteil(fn, args, OPS, SEITE)).toBeCloseTo(0.25);
  });

  it('kleines Logo zählt wenig, save/restore setzt die Matrix zurück', () => {
    const fn = [1, 3, 9, 2, 9];
    const args = [null, [40, 0, 0, 30, 0, 0], null, null, null];
    // zweites Bild ohne Transformation: Einheitsquadrat (1 pt²)
    expect(groessterBildAnteil(fn, args, OPS, SEITE)).toBeLessThan(0.01);
  });

  it('verschachtelte Transformationen und Form-XObjects multiplizieren sich', () => {
    const fn = [3, 4, 9, 5, 9];
    const args = [[2, 0, 0, 2, 0, 0], [[100, 0, 0, 100, 0, 0], null], null, null, null];
    // im Form: 2·100 × 2·100 = 40 000; danach zurück auf 2 × 2
    expect(groessterBildAnteil(fn, args, OPS, SEITE)).toBeCloseTo(40000 / SEITE);
  });

  it('ohne Bilder oder ohne Fläche: 0', () => {
    expect(groessterBildAnteil([1, 2], [null, null], OPS, SEITE)).toBe(0);
    expect(groessterBildAnteil([9], [null], OPS, 0)).toBe(0);
  });
});
