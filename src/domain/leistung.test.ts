import { describe, expect, it } from 'vitest';
import type { Karte } from '../db/typen';
import { erzeugeKarten, erzeugeSeitentexte } from '../test/leistungsdaten';
import { filtereKarten, karteSuchtext } from './karten';
import { baueIndex, suche } from './suche';

const ms = (f: () => void) => { const t = performance.now(); f(); return performance.now() - t; };

// M15: Kartenbrowser und Suche bleiben bei 5.000 Karten und 2.000 Folien flüssig (erzeugte Daten).
describe('Leistung (M15)', () => {
  const karten = erzeugeKarten(5000);
  const seiten = erzeugeSeitentexte(2000);

  it('Kartenbrowser: Filtern und Suchen in 5.000 Karten', () => {
    const texte = new Map(karten.map((k) => [k.id, karteSuchtext(k)]));
    let treffer: Karte[] = [];
    const dauer = ms(() => { for (const q of ['magen', 'arterie vene', 'nr. 4999', 'xyz']) treffer = filtereKarten(karten, { suche: q }, (k) => texte.get(k.id) ?? ''); });
    expect(treffer).toHaveLength(0);
    expect(filtereKarten(karten, { suche: 'Nr. 4999' }, (k) => texte.get(k.id) ?? '').map((k) => k.id)).toContain('perf/4999');
    expect(dauer / 4).toBeLessThan(100); // je Tastendruck
  });

  it('Volltextsuche: Index über 5.000 Karten + 2.000 Folien, Abfragen schnell', () => {
    let index!: ReturnType<typeof baueIndex>;
    const aufbau = ms(() => { index = baueIndex({ karten, seitentexte: seiten, glossar: [], dokumentTitel: new Map([['perfdok', 'Perf']]) }); });
    expect(aufbau).toBeLessThan(4000);
    let erg!: ReturnType<typeof suche>;
    const abfrage = ms(() => { for (const q of ['oesophagus', 'peristaltik sphinkter', 'Folie 1999', 'lymphknotn']) erg = suche(index, q); });
    expect(erg.karte.length + erg.folie.length).toBeGreaterThan(0);
    expect(suche(index, 'Folie 1999').folie.some((t) => t.id === 'perfdok#1999')).toBe(true);
    expect(abfrage / 4).toBeLessThan(300);
  });
});
