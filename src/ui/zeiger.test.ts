import { describe, expect, it } from 'vitest';
import { STIFT_NACHLAUF_MS, ZeigerFilter } from './zeiger';

const z = (pointerId: number, pointerType: string, timeStamp: number) => ({ pointerId, pointerType, timeStamp });

describe('Zeiger-Filter (Stift und Handballen)', () => {
  it('Finger und Stift zeichnen gleich', () => {
    for (const typ of ['touch', 'pen', 'mouse']) {
      const f = new ZeigerFilter();
      expect(f.unten(z(1, typ, 0))).toBe('neu');
      expect(f.bewegt(z(1, typ, 10))).toBe(true);
      expect(f.oben(z(1, typ, 20))).toBe(true);
    }
  });

  it('Handballen während des Stiftzugs wird ignoriert', () => {
    const f = new ZeigerFilter();
    f.unten(z(1, 'pen', 0));
    expect(f.unten(z(2, 'touch', 50))).toBe('ignoriert');
    expect(f.bewegt(z(2, 'touch', 60))).toBe(false);
    expect(f.oben(z(2, 'touch', 70))).toBe(false);
    expect(f.oben(z(1, 'pen', 100))).toBe(true);
  });

  it('kurz nach dem Stift zählen Berührungen noch als Handballen, danach wieder als Finger', () => {
    const f = new ZeigerFilter();
    f.unten(z(1, 'pen', 0)); f.oben(z(1, 'pen', 100));
    expect(f.unten(z(2, 'touch', 100 + STIFT_NACHLAUF_MS - 1))).toBe('ignoriert');
    expect(f.unten(z(3, 'touch', 100 + STIFT_NACHLAUF_MS + 1))).toBe('neu');
  });

  it('schwebender Stift hält die Handballen-Sperre aufrecht', () => {
    const f = new ZeigerFilter();
    f.bewegt(z(1, 'pen', 5000));
    expect(f.unten(z(2, 'touch', 5200))).toBe('ignoriert');
  });

  it('Handballen zuerst, dann Stift: der Stift übernimmt', () => {
    const f = new ZeigerFilter();
    expect(f.unten(z(2, 'touch', 0))).toBe('neu');
    expect(f.unten(z(1, 'pen', 30))).toBe('ersetzt');
    expect(f.bewegt(z(2, 'touch', 40))).toBe(false);
    expect(f.oben(z(2, 'touch', 50))).toBe(false);
    expect(f.oben(z(1, 'pen', 90))).toBe(true);
  });

  it('zweiter Finger stört den ersten nicht', () => {
    const f = new ZeigerFilter();
    f.unten(z(1, 'touch', 0));
    expect(f.unten(z(2, 'touch', 10))).toBe('ignoriert');
    expect(f.bewegt(z(1, 'touch', 20))).toBe(true);
  });
});
