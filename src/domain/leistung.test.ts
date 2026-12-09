import { describe, expect, it } from 'vitest';
import type { Karte } from '../db/typen';
import { frischeDb } from '../test/hilfen';
import { erzeugeAblaufplaene, erzeugeFaelle, erzeugeKarten, erzeugeSeitentexte } from '../test/leistungsdaten';
import { vergleicheMitMuster } from './ablaufplan';
import { waehleFaelle } from './fall';
import { exportiereLernstand, importiereLernstand } from './lernstand';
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

  it('Phase 3 (M22): 300 Fälle und 50 Ablaufpläne – Fallauswahl, Vergleich, Lernstand-Abgleich', async () => {
    const faelle = erzeugeFaelle(300);
    const plaene = erzeugeAblaufplaene(50);
    const lernpfad = { id: 'perf-faelle', titel: 'Fälle', schwerpunkte: [], stationen: Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, titel: `F${i}`, reihenfolge: i })) };
    let auswahl: Karte[] = [];
    const waehlen = ms(() => { for (let i = 0; i < 20; i++) auswahl = waehleFaelle([...karten, ...faelle], [lernpfad], [3, 4, 6], 3, Math.random); });
    expect(auswahl).toHaveLength(3);
    expect(waehlen / 20).toBeLessThan(50);

    const muster = plaene.find((p) => p.muster)!;
    const vergleich = ms(() => { for (const p of plaene) vergleicheMitMuster(muster, p.abschnitte); });
    expect(vergleich).toBeLessThan(500);

    const a = await frischeDb();
    const b = await frischeDb();
    await a.karten.bulkPut(faelle);
    await a.lernpfade.put(lernpfad);
    await a.ablaufplaene.bulkPut(plaene);
    const t = performance.now();
    const datei = await exportiereLernstand(a, { mitPdfs: false });
    const r = await importiereLernstand(b, datei.bytes);
    const abgleich = performance.now() - t;
    expect(r.ok).toBe(true);
    expect(await b.karten.count()).toBe(300);
    expect(await b.ablaufplaene.count()).toBe(50);
    expect(abgleich).toBeLessThan(5000);
    await a.delete(); await b.delete();
  });
});
