import { describe, expect, it } from 'vitest';
import { sitzungsZusammenfassung, trefferInFolge, zeitText } from './sitzung';

describe('Sitzungs-Zusammenfassung (M15)', () => {
  it('zählt Anzahl, Lernzeit und Trefferquote (Gut/Leicht)', () => {
    const z = sitzungsZusammenfassung([
      { bewertung: 1, dauerMs: 10_000 }, { bewertung: 3, dauerMs: 20_000 }, { bewertung: 4, dauerMs: 30_000 }, { bewertung: 2, dauerMs: 15_000 },
    ]);
    expect(z).toMatchObject({ anzahl: 4, zeitMs: 75_000, zeitText: '1 min 15 s', quote: 0.5, quoteText: '50 %', verteilung: [1, 1, 1, 1] });
    expect(sitzungsZusammenfassung([])).toMatchObject({ anzahl: 0, quote: null, quoteText: '–' });
    expect(zeitText(42_400)).toBe('42 s');
    expect(zeitText(120_000)).toBe('2 min');
  });
});

describe('Treffer in Folge', () => {
  const b = (...w: (1 | 2 | 3 | 4)[]) => w.map((bewertung) => ({ bewertung, dauerMs: 1000 }));
  it('zählt Gut/Leicht am Ende, Schwer/Nochmal unterbricht', () => {
    expect(trefferInFolge(b(3, 4, 1, 3, 3, 4))).toBe(3);
    expect(trefferInFolge(b(3, 2))).toBe(0);
    expect(trefferInFolge([])).toBe(0);
  });
  it('beste Folge der Sitzung', () => {
    expect(sitzungsZusammenfassung(b(3, 3, 3, 3, 1, 4, 4)).besteFolge).toBe(4);
    expect(sitzungsZusammenfassung(b(1, 2)).besteFolge).toBe(0);
  });
});
