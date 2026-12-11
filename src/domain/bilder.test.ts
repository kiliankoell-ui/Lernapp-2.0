import { unzipSync } from 'fflate';
import type { LernDb } from '../db/db';
import { beispielPaket, frischeDb } from '../test/hilfen';
import { abfragenFuerKarte, karteIdAusAbfrage } from './abfragen';
import { ausDatenUrl, naechsteVerdeckungsId, rechteckAus, speichereBild, verschiebe, zielMasse, grossGenug } from './bilder';
import { erstelleKarte } from './karten';
import { importiereKartenpaket } from './kartenpaket';
import { bewerteAbfrage, ladeWarteschlangenEingabe, baueWarteschlange } from './lernen';
import { exportiereLernstand, importiereLernstand } from './lernstand';

const T = new Date('2026-12-09T10:00:00Z');
// 1×1-Pixel-PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const DREI = [
  { id: 'o1', x: 0.1, y: 0.1, b: 0.2, h: 0.1, text: 'Fundus' },
  { id: 'o2', x: 0.5, y: 0.3, b: 0.2, h: 0.1 },
  { id: 'o3', x: 0.3, y: 0.7, b: 0.2, h: 0.1, text: 'Pylorus' },
];

describe('Bild-Verdecken', () => {
  it('Bildgröße: lange Kante höchstens 1600 px, nie vergrößern', () => {
    expect(zielMasse(4000, 3000)).toEqual({ breite: 1600, hoehe: 1200 });
    expect(zielMasse(1000, 2400)).toEqual({ breite: 667, hoehe: 1600 });
    expect(zielMasse(800, 600)).toEqual({ breite: 800, hoehe: 600 });
  });

  it('Rechtecke: beliebige Ziehrichtung, begrenzt auf das Bild, verschiebbar, stabile IDs', () => {
    expect(rechteckAus(0.5, 0.6, 0.2, 1.3)).toEqual({ x: 0.2, y: 0.6, b: 0.3, h: expect.closeTo(0.4) });
    expect(grossGenug({ b: 0.005, h: 0.2 })).toBe(false);
    expect(verschiebe({ id: 'o1', x: 0.8, y: 0.1, b: 0.3, h: 0.1 }, 0.5, -1)).toMatchObject({ x: expect.closeTo(0.7), y: 0 });
    expect(naechsteVerdeckungsId([{ id: 'o1' }, { id: 'o3' }])).toBe('o4');
    expect(naechsteVerdeckungsId([])).toBe('o1');
  });

  it('Karte mit 3 Verdeckungen ergibt 3 Abfragen', async () => {
    const abfragen = abfragenFuerKarte({ id: 'k', typ: 'bildverdecken', vorne: 'Beschrifte', verdeckungen: DREI });
    expect(abfragen.map((a) => a.abfrageId)).toEqual(['k#o1', 'k#o2', 'k#o3']);
    expect(abfragen[2]!.verdeckung).toBe('o3');
    expect(karteIdAusAbfrage('k#o2')).toBe('k');
    expect(karteIdAusAbfrage('paket/k07#c2')).toBe('paket/k07');

    const d = await frischeDb();
    const bild = await speichereBild(d, { ...ausDatenUrl(PNG)!, breite: 1, hoehe: 1 }, T);
    const r = await erstelleKarte(d, { typ: 'bildverdecken', vorne: 'Beschrifte den Magen', bildId: bild.id, verdeckungen: DREI, modus: 'alle',
      lernpfadId: 'eigene', stationId: 'allgemein', quelle: { dokumentDateiname: '', seiten: [] } }, T);
    expect(r.ok).toBe(true);
    const w = baueWarteschlange({ ...(await ladeWarteschlangenEingabe(d, 15, T)) });
    expect(w.neu.map((a) => a.verdeckung)).toEqual(['o1', 'o2', 'o3']);
    const ohne = await erstelleKarte(d, { typ: 'bildverdecken', vorne: 'x', bildId: bild.id, verdeckungen: [],
      lernpfadId: 'eigene', stationId: 'allgemein', quelle: { dokumentDateiname: '', seiten: [] } }, T);
    expect(ohne).toMatchObject({ ok: false, fehler: [expect.stringContaining('Rechteck')] });
    await d.delete();
  });

  describe('Kartenpaket und Lernstand', () => {
    let a: LernDb;
    let b: LernDb;
    beforeEach(async () => { a = await frischeDb(); b = await frischeDb(); });
    afterEach(async () => { await a.delete(); await b.delete(); });

    it('Kartenpaket mit Bild-Verdecken-Karte (Bild als data:-URL)', async () => {
      const p = beispielPaket();
      p.karten.push({ id: 'b1', station: 'magen', typ: 'bildverdecken', vorne: 'Beschrifte den Magen', bild: PNG, verdeckungen: DREI, quelle: { seiten: [12] } });
      const r = await importiereKartenpaket(JSON.stringify(p), a, T);
      expect(r).toMatchObject({ ok: true, neu: 13 });
      const k = (await a.karten.get('beispiel-gi/b1'))!;
      expect(k).toMatchObject({ typ: 'bildverdecken', modus: 'eins', bildId: 'beispiel-gi/bild/b1' });
      expect((await a.bilder.get('beispiel-gi/bild/b1'))!.mime).toBe('image/png');
      // erneuter Import: unverändert
      expect(await importiereKartenpaket(JSON.stringify(p), a, T)).toMatchObject({ uebersprungen: 13 });
      p.karten[12].bild = 'data:text/plain;base64,AAAA';
      expect(await importiereKartenpaket(JSON.stringify(p), a, T)).toMatchObject({ ok: false });
    });

    it('Lernstand: Bilder im ZIP unter bilder/<id>.<endung>, Abgleich ohne Verlust', async () => {
      const bild = await speichereBild(a, { ...ausDatenUrl(PNG)!, breite: 1, hoehe: 1 }, T, 'bild-1');
      const r = await erstelleKarte(a, { typ: 'bildverdecken', vorne: 'Beschrifte', bildId: bild.id, verdeckungen: DREI, modus: 'eins',
        lernpfadId: 'eigene', stationId: 'allgemein', quelle: { dokumentDateiname: '', seiten: [] } }, T);
      if (!r.ok) throw new Error();
      await bewerteAbfrage(a, { abfrage: abfragenFuerKarte(r.karte)[1]!, bewertung: 3, dauerMs: 1000, geraet: 'A', jetzt: T });
      const exp = await exportiereLernstand(a, { mitPdfs: false, jetzt: T });
      expect(exp.dateiname).toMatch(/\.zip$/);
      const dateien = unzipSync(exp.bytes);
      expect(Object.keys(dateien).sort()).toEqual(['bilder/bild-1.png', 'lernstand.json']);
      const imp = await importiereLernstand(b, exp.bytes);
      expect(imp).toMatchObject({ ok: true, bilderNeu: 1, kartenNeu: 1, ereignisseNeu: 1 });
      expect(new Uint8Array((await b.bilder.get('bild-1'))!.daten)).toEqual(new Uint8Array(bild.daten));
      expect((await b.fsrs.get(`${r.karte.id}#o2`))).toBeDefined();
      expect(await importiereLernstand(b, exp.bytes)).toMatchObject({ ok: true, bilderNeu: 0, kartenNeu: 0, ereignisseNeu: 0 });
    });

    it('Bild auf einer normalen Lernkarte: Editor, Kartenpaket, Teilen, Lernstand (2026-12-11)', async () => {
      const bild = await speichereBild(a, { ...ausDatenUrl(PNG)!, breite: 1, hoehe: 1 }, T, 'bild-k');
      const basis = { lernpfadId: 'eigene', stationId: 'allgemein', quelle: { dokumentDateiname: '', seiten: [] } };
      // Bild bleibt bei basic erhalten; Rechtecke/Modus fallen weg; bildHinten nur mit Bild
      const r = await erstelleKarte(a, { ...basis, typ: 'basic', vorne: 'Was zeigt das Bild?', hinten: 'Eine Testdrüse', bildId: bild.id, bildHinten: true,
        verdeckungen: DREI, modus: 'alle' }, T);
      if (!r.ok) throw new Error(r.fehler.join());
      expect(r.karte).toMatchObject({ bildId: 'bild-k', bildHinten: true });
      expect(r.karte.verdeckungen).toBeUndefined();
      expect(r.karte.modus).toBeUndefined();
      const ohne = await erstelleKarte(a, { ...basis, typ: 'cloze', vorne: 'Die {{c1::Kapsel}}', bildHinten: true }, T);
      expect(ohne.ok && ohne.karte.bildHinten).toBe(undefined);

      // Kartenpaket: optionales Bild bei jedem Typ
      const p = beispielPaket();
      p.karten.push({ id: 'k-bild', station: 'magen', typ: 'basic', vorne: 'Was ist abgebildet?', hinten: 'Testdrüse', bild: PNG, bildHinten: true, quelle: { seiten: [12] } });
      const imp = await importiereKartenpaket(JSON.stringify(p), b, T);
      expect(imp).toMatchObject({ ok: true, neu: 13 });
      expect(await b.karten.get('beispiel-gi/k-bild')).toMatchObject({ bildId: 'beispiel-gi/bild/k-bild', bildHinten: true });
      expect(await b.bilder.get('beispiel-gi/bild/k-bild')).toBeTruthy();
      p.karten[12].bild = 'data:text/plain;base64,AAAA';
      expect(await importiereKartenpaket(JSON.stringify(p), b, T)).toMatchObject({ ok: false });

      // Lernstand trägt bildHinten und das Bild
      const exp = await exportiereLernstand(a, { mitPdfs: false, jetzt: T });
      expect(Object.keys(unzipSync(exp.bytes))).toContain('bilder/bild-k.png');
      const c = await frischeDb();
      expect(await importiereLernstand(c, exp.bytes)).toMatchObject({ ok: true, bilderNeu: 1 });
      expect(await c.karten.get(r.karte.id)).toMatchObject({ bildId: 'bild-k', bildHinten: true });
      await c.delete();
    });
  });
});
