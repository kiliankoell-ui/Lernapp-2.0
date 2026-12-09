import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { Simulation } from '../db/typen';
import { frischeDb } from '../test/hilfen';
import { abfragenFuerKarte, karteIdAusAbfrage } from './abfragen';
import { fallBewertungsVorschlag, raeumeAufnahmenAuf, speichereSimulation, waehleFaelle, werteSimulationAus, zufall } from './fall';
import { importiereKartenpaket, pruefeKartenpaket } from './kartenpaket';
import { exportiereLernstand, importiereLernstand, pruefeLernstand } from './lernstand';
import { annehmen } from './pruefen';

const T0 = new Date('2026-12-09T09:00:00Z');
const FAELLE = readFileSync(resolve(__dirname, '../../testdaten/faelle.kartenpaket.json'), 'utf8');

describe('Fall-Karten (M19)', () => {
  it('Fall mit 3 Leitfragen = 3 Abfragen #f1–#f3', () => {
    const a = abfragenFuerKarte({ id: 'p/f02', typ: 'fall', vorne: 'S', leitfragen: ['a', 'b', 'c'] });
    expect(a.map((x) => x.abfrageId)).toEqual(['p/f02#f1', 'p/f02#f2', 'p/f02#f3']);
    expect(a.map((x) => x.leitfrage)).toEqual([1, 2, 3]);
    expect(karteIdAusAbfrage('p/f02#f3')).toBe('p/f02');
  });

  it('Bewertungsvorschlag: ≥ 80 % Gut, 50–79 % Schwer, < 50 % Nochmal', () => {
    expect(fallBewertungsVorschlag(4, 5)).toBe(3);
    expect(fallBewertungsVorschlag(1, 2)).toBe(2);
    expect(fallBewertungsVorschlag(3, 4)).toBe(2);
    expect(fallBewertungsVorschlag(2, 5)).toBe(1);
    expect(fallBewertungsVorschlag(0, 0)).toBe(1);
  });

  it('Testdaten: 3 erfundene Fälle, Schema prüft Leitfragen und Erwartungen', async () => {
    const r = pruefeKartenpaket(FAELLE);
    expect(r.ok).toBe(true);
    const d = await frischeDb();
    expect(await importiereKartenpaket(FAELLE, d, T0)).toMatchObject({ ok: true, neu: 3 });
    const f2 = (await d.karten.get('beispiel-faelle/f02'))!;
    expect(f2).toMatchObject({ typ: 'fall', status: 'vorgeschlagen' });
    expect(f2.leitfragen).toHaveLength(3);
    expect(f2.vorne).toContain('Erfundene Situation');
    expect(f2.erwartung).toHaveLength(3);

    const kaputt = JSON.parse(FAELLE);
    kaputt.karten[0].erwartung.pop();
    expect(pruefeKartenpaket(JSON.stringify(kaputt))).toMatchObject({ ok: false, fehler: [expect.stringContaining('Erwartungspunkten')] });
    kaputt.karten[0].leitfragen = ['nur eine'];
    expect(pruefeKartenpaket(JSON.stringify(kaputt)).ok).toBe(false);
    await d.delete();
  });

  it('Simulation: Fälle nach SP, Auswertung je Fall und SP, fehlende Punkte, Schwäche unter 50 %', async () => {
    const d = await frischeDb();
    await importiereKartenpaket(FAELLE, d, T0);
    await annehmen(d, (await d.karten.toArray()).map((k) => k.id), T0);
    const karten = await d.karten.toArray(), lernpfade = await d.lernpfade.toArray();
    expect(waehleFaelle(karten, lernpfade, [6], 3, zufall(1)).map((k) => k.id)).toEqual(['beispiel-faelle/f03']);
    const faelle = waehleFaelle(karten, lernpfade, [3, 4], 3, zufall(7));
    expect(faelle.map((k) => k.id).sort()).toEqual(['beispiel-faelle/f01', 'beispiel-faelle/f02']);
    expect(waehleFaelle(karten, lernpfade, [3, 4], 3, zufall(7)).map((k) => k.id)).toEqual(faelle.map((k) => k.id)); // fester Seed

    const f1 = karten.find((k) => k.id === 'beispiel-faelle/f01')!, f2 = karten.find((k) => k.id === 'beispiel-faelle/f02')!;
    const fragen = [
      { karteId: f1.id, leitfrage: 1, genannt: [0, 1, 2, 3], erwartungen: 4, zeitMs: 60_000 },
      { karteId: f1.id, leitfrage: 2, genannt: [0, 1], erwartungen: 3, zeitMs: 45_000 },
      { karteId: f2.id, leitfrage: 1, genannt: [0], erwartungen: 3, zeitMs: 30_000 },
      { karteId: f2.id, leitfrage: 2, genannt: [], erwartungen: 3, zeitMs: 20_000 },
      { karteId: f2.id, leitfrage: 3, genannt: [1], erwartungen: 2, zeitMs: 10_000 },
    ];
    const a = werteSimulationAus([f1, f2], fragen, lernpfade);
    expect(a.faelle[0]).toMatchObject({ genannt: 6, erwartungen: 7, schwerpunkte: [3], zeitMs: 105_000 });
    expect(a.faelle[0]!.fehlend).toEqual([{ leitfrage: f1.leitfragen![1], punkte: ['Vorfall nach Hausstandard dokumentieren'] }]);
    expect(a.faelle[1]).toMatchObject({ genannt: 2, erwartungen: 8, anteil: 0.25 });
    expect(a.jeSp).toEqual([{ sp: 3, genannt: 6, erwartungen: 7, anteil: 6 / 7 }, { sp: 4, genannt: 2, erwartungen: 8, anteil: 0.25 }]);
    expect(a.anteil).toBeCloseTo(8 / 15);

    const sim: Simulation = { id: 's1', art: 'muendlich', titel: 'Mündlich', begonnenAm: T0.toISOString(), beendetAm: new Date(T0.getTime() + 30 * 60_000).toISOString(),
      dauerMin: 30, schwerpunkte: [3, 4], fragen, anteil: a.anteil, geaendertAm: T0.toISOString() };
    expect(await speichereSimulation(d, sim, a)).toBe(1);
    expect((await d.karten.get(f2.id))!.schwaeche).toBe(true);
    expect((await d.karten.get(f1.id))!.schwaeche).toBeUndefined();
    expect(await d.lernereignisse.count()).toBe(0); // keine FSRS-Bewertung
    await d.delete();
  });

  it('Aufnahmen: nie im Export, nach 30 Tagen gelöscht; Simulation reist mit', async () => {
    const d = await frischeDb();
    await importiereKartenpaket(FAELLE, d, T0);
    await d.simulationen.put({ id: 's1', art: 'muendlich', titel: 'M', begonnenAm: T0.toISOString(), beendetAm: T0.toISOString(), dauerMin: 30,
      schwerpunkte: [3], fragen: [], anteil: 0, geaendertAm: T0.toISOString() });
    const ton = new TextEncoder().encode('GEHEIME-AUFNAHME-1234').buffer as ArrayBuffer;
    await d.aufnahmen.put({ id: 'a1', simulationId: 's1', bezug: 'beispiel-faelle/f01#f1', daten: ton, mime: 'audio/webm', dauerMs: 1000, erstelltAm: T0.toISOString() });
    await d.aufnahmen.put({ id: 'a2', simulationId: 's1', bezug: 'x', daten: ton, mime: 'audio/webm', dauerMs: 1000, erstelltAm: new Date(T0.getTime() - 31 * 86_400_000).toISOString() });

    for (const mitPdfs of [false, true]) {
      const exp = await exportiereLernstand(d, { mitPdfs, jetzt: T0 });
      const inhalt = exp.mime === 'application/zip'
        ? Object.values(unzipSync(exp.bytes)).map((b) => strFromU8(b)).join('\n') : strFromU8(exp.bytes);
      expect(inhalt).not.toContain('GEHEIME-AUFNAHME');
      expect(inhalt).not.toContain('aufnahmen');
      expect(inhalt).toContain('"simulationen"');
    }
    const b = await frischeDb();
    await importiereLernstand(b, (await exportiereLernstand(d, { mitPdfs: false, jetzt: T0 })).bytes);
    expect(await b.simulationen.count()).toBe(1);
    expect(await b.aufnahmen.count()).toBe(0);

    expect(await raeumeAufnahmenAuf(d, T0)).toBe(1);
    expect((await d.aufnahmen.toArray()).map((a) => a.id)).toEqual(['a1']);
    await d.delete(); await b.delete();
  });

  it('Lernstand einer neueren App mit unbekanntem Kartentyp: Karte übersprungen, Rest importiert', async () => {
    const d = await frischeDb();
    await importiereKartenpaket(FAELLE, d, T0);
    const json = JSON.parse(strFromU8((await exportiereLernstand(d, { mitPdfs: false, jetzt: T0 })).bytes));
    json.karten[0].typ = 'zukunftstyp';
    expect(pruefeLernstand(json)).toMatchObject({ ok: true, uebersprungen: 1 });
    const b = await frischeDb();
    const r = await importiereLernstand(b, new TextEncoder().encode(JSON.stringify(json)));
    expect(r).toMatchObject({ ok: true, kartenNeu: 2, warnung: expect.stringContaining('noch nicht kennt') });
    await d.delete(); await b.delete();
  });
});
