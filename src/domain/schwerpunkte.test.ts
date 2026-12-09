import { describe, expect, it } from 'vitest';
import type { Lernpfad } from '../db/typen';
import { beispielPaket, frischeDb } from '../test/hilfen';
import { importiereKartenpaket } from './kartenpaket';
import { exportiereLernstand, importiereLernstand } from './lernstand';
import { annehmen } from './pruefen';
import { mitSpStoff, vorrangStationen } from './pruefungen';
import {
  mitSchwerpunkten, SCHWERPUNKTE, spFreieTexte, spNummern, spUebersicht, stationenDerSchwerpunkte, stationsSchwerpunkte, vorgeschlageneSchwerpunkte,
} from './schwerpunkte';
import { setzeDokumentSchwerpunkte, setzeLernpfadSchwerpunkte, setzeStationsSchwerpunkte } from './schwerpunktzuordnung';

const T0 = new Date('2026-12-09T09:00:00Z');

const lp = (id: string, sp: (number | string)[], stationen: { id: string; sp?: number[] }[]): Lernpfad => ({
  id, titel: id, schwerpunkte: sp, stationen: stationen.map((s, i) => ({ id: s.id, titel: s.id, reihenfolge: i + 1, ...(s.sp ? { schwerpunkte: s.sp } : {}) })),
});

describe('Kompetenzschwerpunkte (M18)', () => {
  it('8 SP mit Stunden und Prüfungsteil laut Bauauftrag', () => {
    expect(SCHWERPUNKTE.map((s) => s.nr)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(SCHWERPUNKTE.reduce((s, x) => s + x.stunden, 0)).toBe(1900);
    expect(SCHWERPUNKTE.filter((s) => s.teil === 'muendlich').map((s) => s.nr)).toEqual([3, 4, 6]);
    expect(vorgeschlageneSchwerpunkte('staatlich_schriftlich')).toEqual([1, 2, 5, 8]);
    expect(vorgeschlageneSchwerpunkte('staatlich_schriftlich', 1)).toEqual([1]);
    expect(vorgeschlageneSchwerpunkte('staatlich_schriftlich', 3)).toEqual([5, 8]);
    expect(vorgeschlageneSchwerpunkte('staatlich_muendlich')).toEqual([3, 4, 6]);
    expect(vorgeschlageneSchwerpunkte('staatlich_praktisch')).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(vorgeschlageneSchwerpunkte('schulklausur')).toEqual([]);
  });

  it('liest Zahlen und alte freie Angaben; freie Texte bleiben beim Setzen erhalten', () => {
    expect(spNummern([3, 'SP 5', '8', 'Anatomie', 9, 3])).toEqual([3, 5, 8]);
    expect(spFreieTexte([3, 'SP 5', 'Anatomie'])).toEqual(['Anatomie']);
    expect(mitSchwerpunkten(['Anatomie', 2], [8, 1, 8])).toEqual([1, 8, 'Anatomie']);
  });

  it('Station überschreibt den Lernpfad', () => {
    const a = lp('a', [1], [{ id: 'x' }, { id: 'y', sp: [2] }, { id: 'z', sp: [] }]);
    expect(stationsSchwerpunkte(a, a.stationen[0]!)).toEqual([1]);
    expect(stationsSchwerpunkte(a, a.stationen[1]!)).toEqual([2]);
    expect(stationsSchwerpunkte(a, a.stationen[2]!)).toEqual([]);
    expect(stationenDerSchwerpunkte([a, lp('b', [], [{ id: 'q', sp: [1] }])], [1])).toEqual(['a/x', 'b/q']);
  });

  it('Prüfungstermin übernimmt den SP-Stoff, auch später hinzukommende Stationen', () => {
    const pfade = [lp('a', [1], [{ id: 'x' }]), lp('b', [5], [{ id: 'y' }])];
    const p = { stationIds: ['c/eigen'], schwerpunkte: [1], art: 'staatlich_schriftlich' as const };
    expect(mitSpStoff(p, pfade).stationIds).toEqual(['a/x', 'c/eigen']);
    pfade[0]!.stationen.push({ id: 'neu', titel: 'neu', reihenfolge: 2 });
    expect(mitSpStoff(p, pfade).stationIds).toEqual(['a/neu', 'a/x', 'c/eigen']);
    expect(mitSpStoff({ stationIds: ['c/eigen'] }, pfade).stationIds).toEqual(['c/eigen']);
    const termin = { id: 't', titel: 'K1', art: 'staatlich_schriftlich' as const, datum: '2027-03-01', stationIds: [], schwerpunkte: [5], geaendertAm: T0.toISOString() };
    expect([...vorrangStationen([termin], T0, pfade)]).toEqual(['b/y']);
  });

  it('Kartenpaket mit Schwerpunkten; alte Pakete bleiben gültig; Re-Import ohne SP behält die Zuordnung', async () => {
    const d = await frischeDb();
    const paket = beispielPaket();
    paket.lernpfad.schwerpunkte = [1, 'Anatomie'];
    paket.lernpfad.stationen[1].schwerpunkte = [2];
    expect(await importiereKartenpaket(JSON.stringify(paket), d, T0)).toMatchObject({ ok: true });
    let pfad = (await d.lernpfade.get('beispiel-gi-pfad'))!;
    expect(pfad.schwerpunkte).toEqual([1, 'Anatomie']);
    expect(pfad.stationen.map((s) => s.schwerpunkte)).toEqual([undefined, [2], undefined]);

    paket.lernpfad.schwerpunkte = ['Anatomie'];
    delete paket.lernpfad.stationen[1].schwerpunkte;
    paket.karten[0].vorne += ' (neu)';
    expect(await importiereKartenpaket(JSON.stringify(paket), d, T0)).toMatchObject({ ok: true });
    pfad = (await d.lernpfade.get('beispiel-gi-pfad'))!;
    expect(spNummern(pfad.schwerpunkte)).toEqual([]); // Paket nennt Texte → Paket gilt
    expect(pfad.stationen[1]!.schwerpunkte).toEqual([2]); // Station ohne Angabe behält die App-Zuordnung

    const falsch = beispielPaket();
    falsch.lernpfad.schwerpunkte = [9];
    expect(await importiereKartenpaket(JSON.stringify(falsch), d, T0)).toMatchObject({ ok: false });
    await d.delete();
  });

  it('Ausbildung: Karten, sicher, Lernpfade je SP; leere SP sichtbar', async () => {
    const d = await frischeDb();
    await importiereKartenpaket(JSON.stringify(beispielPaket()), d, T0);
    await setzeLernpfadSchwerpunkte(d, 'beispiel-gi-pfad', [2], T0);
    await setzeStationsSchwerpunkte(d, 'beispiel-gi-pfad', 'magen', [2, 8], T0);
    await annehmen(d, (await d.karten.toArray()).map((k) => k.id), T0);
    const u = spUebersicht(await d.lernpfade.toArray(), await d.karten.toArray(), new Map(), T0);
    expect(u).toHaveLength(8);
    const sp2 = u.find((x) => x.sp.nr === 2)!, sp8 = u.find((x) => x.sp.nr === 8)!, sp1 = u.find((x) => x.sp.nr === 1)!;
    expect(sp2.karten).toBe(12);
    expect(sp2.anteil).toBe(0);
    expect(sp8.karten).toBe((await d.karten.where('stationId').equals('magen').count()));
    expect(sp8.lernpfade.map((l) => l.id)).toEqual(['beispiel-gi-pfad']);
    expect(sp1).toMatchObject({ karten: 0, anteil: null, lernpfade: [] });
    // Station wieder dem Lernpfad folgen lassen
    await setzeStationsSchwerpunkte(d, 'beispiel-gi-pfad', 'magen', undefined, T0);
    expect((await d.lernpfade.get('beispiel-gi-pfad'))!.stationen.find((s) => s.id === 'magen')!.schwerpunkte).toBeUndefined();
    await d.delete();
  });

  it('PDF-SP gehen auf den Lernpfad des Dokuments über', async () => {
    const d = await frischeDb();
    await d.dokumente.add({ id: 'dok1', titel: 'Hygiene', dateiname: 'h.pdf', seiten: 1, sha256: 'a'.repeat(64), daten: new ArrayBuffer(1), importiertAm: T0.toISOString(), herkunft: 'schule' });
    await d.lernpfade.add({ id: 'regel/dok1', titel: 'Hygiene', schwerpunkte: ['frei'], stationen: [] });
    await setzeDokumentSchwerpunkte(d, 'dok1', [8, 5], T0);
    expect((await d.dokumente.get('dok1'))!.schwerpunkte).toEqual([5, 8]);
    expect((await d.lernpfade.get('regel/dok1'))).toMatchObject({ schwerpunkte: [5, 8, 'frei'], geaendertAm: T0.toISOString() });
    await d.delete();
  });

  it('Lernstand: SP-Felder reisen mit, jüngeres geaendertAm gewinnt', async () => {
    const a = await frischeDb(), b = await frischeDb();
    await importiereKartenpaket(JSON.stringify(beispielPaket()), a, T0);
    await setzeLernpfadSchwerpunkte(a, 'beispiel-gi-pfad', [1], new Date('2026-12-09T10:00:00Z'));
    await setzeStationsSchwerpunkte(a, 'beispiel-gi-pfad', 'darm', [2], new Date('2026-12-09T10:00:00Z'));
    await a.pruefungen.add({ id: 'p', titel: 'K1', art: 'staatlich_schriftlich', datum: '2027-03-01', stationIds: [], schwerpunkte: [1], klausur: 1, geaendertAm: T0.toISOString() });
    const exportA = await exportiereLernstand(a, { mitPdfs: false, jetzt: T0 });
    await importiereLernstand(b, exportA.bytes);
    expect((await b.lernpfade.get('beispiel-gi-pfad'))!.schwerpunkte).toEqual([1, 'Anatomie', 'Physiologie']);
    expect((await b.lernpfade.get('beispiel-gi-pfad'))!.stationen.find((s) => s.id === 'darm')!.schwerpunkte).toEqual([2]);
    expect(await b.pruefungen.get('p')).toMatchObject({ schwerpunkte: [1], klausur: 1 });

    // B ändert später → zurück auf A gewinnt B
    await setzeLernpfadSchwerpunkte(b, 'beispiel-gi-pfad', [1, 2], new Date('2026-12-09T11:00:00Z'));
    await setzeStationsSchwerpunkte(b, 'beispiel-gi-pfad', 'darm', undefined, new Date('2026-12-09T11:00:00Z'));
    await importiereLernstand(a, (await exportiereLernstand(b, { mitPdfs: false, jetzt: T0 })).bytes);
    const pfadA = (await a.lernpfade.get('beispiel-gi-pfad'))!;
    expect(spNummern(pfadA.schwerpunkte)).toEqual([1, 2]);
    expect(pfadA.stationen.find((s) => s.id === 'darm')!.schwerpunkte).toBeUndefined();
    // Älterer Stand von A ändert B nicht
    await importiereLernstand(b, exportA.bytes);
    expect(spNummern((await b.lernpfade.get('beispiel-gi-pfad'))!.schwerpunkte)).toEqual([1, 2]);
    await a.delete(); await b.delete();
  });
});
