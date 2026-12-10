import { describe, expect, it } from 'vitest';
import { lernkalender, stufeFuer } from './lernkalender';

const ev = (zeit: Date, min: number, extra: { id?: string; storniert?: string } = {}) =>
  ({ id: extra.id ?? zeit.toISOString(), zeitpunkt: zeit.toISOString(), dauerMs: min * 60_000, ...extra });

describe('Lernkalender', () => {
  it('Stufen nach Tagesziel', () => {
    expect(stufeFuer(0, 0, 10)).toBe(0);
    expect(stufeFuer(0, 1, 10)).toBe(1);
    expect(stufeFuer(5, 3, 10)).toBe(2);
    expect(stufeFuer(10, 3, 10)).toBe(3);
    expect(stufeFuer(20, 3, 10)).toBe(4);
  });

  it('Raster aus Wochen Mo–So, endet in der laufenden Woche; Lerntag ab 4 Uhr', () => {
    const jetzt = new Date(2026, 11, 10, 12); // Do
    const k = lernkalender([
      ev(new Date(2026, 11, 8, 10), 12),
      ev(new Date(2026, 11, 9, 2), 3), // gehört zum 8.
      ev(new Date(2026, 11, 10, 9), 4, { id: 'x' }),
      ev(new Date(2026, 11, 10, 9, 1), 0, { storniert: 'x' }),
      ev(new Date(2025, 0, 1, 9), 30), // zu alt
    ], 10, jetzt, 4);
    expect(k.wochen).toHaveLength(4);
    expect(k.wochen[0]![0]!.tag).toBe('2026-11-16');
    const letzte = k.wochen[3]!;
    expect(letzte[0]!.tag).toBe('2026-12-07');
    expect(letzte[1]).toMatchObject({ tag: '2026-12-08', minuten: 15, bewertungen: 2, stufe: 3 });
    // Rückgängig: Zeit zählt, Bewertung nicht – aber gelernt wurde (Zeit > 0)
    expect(letzte[3]).toMatchObject({ tag: '2026-12-10', minuten: 4, bewertungen: 0, stufe: 1, zukunft: false });
    expect(letzte[4]!.zukunft).toBe(true);
    expect(k).toMatchObject({ lerntage: 2, zielTage: 1, minuten: 19 });
    expect(k.monate).toEqual([{ spalte: 0, name: 'Nov' }, { spalte: 3, name: 'Dez' }]);
  });
});
