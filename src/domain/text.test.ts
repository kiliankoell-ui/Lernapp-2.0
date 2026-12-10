import { describe, expect, it } from 'vitest';
import { vergleicheAntwort } from './text';

describe('Eigene Antwort vergleichen', () => {
  it('gleich trotz Groß-/Kleinschreibung, Umlauten und Satzzeichen; kurze Musterantwort darf eingebettet sein', () => {
    expect(vergleicheAntwort('oesophagus.', 'Ösophagus')).toEqual({ art: 'gleich' });
    expect(vergleicheAntwort('Das ist die Milz', 'Milz')).toEqual({ art: 'gleich' });
    expect(vergleicheAntwort('Milzbrand', 'Milz')).not.toEqual({ art: 'gleich' });
  });

  it('teilweise ab der Hälfte der Kernbegriffe, sonst anders', () => {
    const muster = 'Brennstoff, Sauerstoff und eine Zündquelle';
    expect(vergleicheAntwort('Sauerstoff und Zündquelle', muster)).toEqual({ art: 'teilweise', treffer: 2, von: 3 });
    expect(vergleicheAntwort('Hitze', muster)).toEqual({ art: 'anders', treffer: 0, von: 3 });
    expect(vergleicheAntwort('', muster)).toEqual({ art: 'anders', treffer: 0, von: 3 });
    // Beugung: „Magens“ trifft „Magen“
    expect(vergleicheAntwort('Schleimhaut des Magens', 'Magen und Schleimhaut').art).toBe('teilweise');
  });
});
