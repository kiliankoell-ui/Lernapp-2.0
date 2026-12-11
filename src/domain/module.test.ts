import { describe, expect, it } from 'vitest';
import { beispielPaket, frischeDb } from '../test/hilfen';
import { importiereKartenpaket } from './kartenpaket';
import { exportiereLernstand, importiereLernstand } from './lernstand';
import {
  aendereModul, benenneThemaUm, dokumentThemaId, gruppiereNachModul, legeModulAn, legeThemaAn, legeThemenZusammen, loescheModul, ordneThemaZu,
} from './module';
import { mitSpStoff } from './pruefungen';
import { stationsSitzung } from './pruefungsmodus';

const T0 = new Date('2026-12-11T09:00:00Z');
const T1 = new Date('2026-12-11T10:00:00Z');
const PFAD = 'beispiel-gi-pfad';

describe('Module und Themen', () => {
  it('gruppiert Themen nach Modulen, „Ohne Modul“ zuletzt, Module natürlich sortiert, zusammengelegte ausgeblendet', async () => {
    const d = await frischeDb();
    const m10 = await legeModulAn(d, 'Modul 10', T0);
    const m4 = await legeModulAn(d, 'Modul 4', T0);
    const a = await legeThemaAn(d, 'Magen', m4.id, T0);
    const b = await legeThemaAn(d, 'Darm', m4.id, T0);
    await legeThemaAn(d, 'Herz', m10.id, T0);
    const c = await legeThemaAn(d, 'Lose', undefined, T0);
    await legeThemenZusammen(d, b.id, a.id, T1);
    const g = gruppiereNachModul(await d.lernpfade.toArray(), await d.module.toArray(), (x, y) => x.titel.localeCompare(y.titel));
    expect(g.map((x) => x.modul?.titel ?? 'ohne')).toEqual(['Modul 4', 'Modul 10', 'ohne']);
    expect(g[0]!.themen.map((t) => t.titel)).toEqual(['Magen']);
    expect(g[2]!.themen.map((t) => t.id)).toEqual([c.id]);
  });

  it('Modul-SP gelten für seine Themen; Zuordnen übernimmt sie, Löschen lässt Themen ohne Modul zurück', async () => {
    const d = await frischeDb();
    expect((await importiereKartenpaket(JSON.stringify(beispielPaket()), d, T0)).ok).toBe(true);
    const m = await legeModulAn(d, 'Modul 4', T0, [2]);
    await ordneThemaZu(d, PFAD, m.id, T1);
    expect(await d.lernpfade.get(PFAD)).toMatchObject({ modulId: m.id, schwerpunkte: [2, 'Anatomie', 'Physiologie'] });
    await aendereModul(d, m.id, { schwerpunkte: [1, 5], titel: 'Modul 4 – Verdauung' }, T1);
    expect((await d.lernpfade.get(PFAD))!.schwerpunkte).toEqual([1, 5, 'Anatomie', 'Physiologie']);
    expect((await d.module.get(m.id))!.titel).toBe('Modul 4 – Verdauung');
    await loescheModul(d, m.id, T1);
    expect((await d.lernpfade.get(PFAD))!.modulId).toBeUndefined();
    expect((await d.module.get(m.id))!.geloescht).toBe(true);
    expect(await d.karten.where('lernpfadId').equals(PFAD).count()).toBe(12);
  });

  it('Paket-Re-Import behält Modul, eigenen Titel und hinzugekommene Stationen', async () => {
    const d = await frischeDb();
    await importiereKartenpaket(JSON.stringify(beispielPaket()), d, T0);
    const m = await legeModulAn(d, 'Modul 4', T0);
    await ordneThemaZu(d, PFAD, m.id, T0);
    await benenneThemaUm(d, PFAD, 'Verdauung', T0);
    const zweit = await legeThemaAn(d, 'Leber', undefined, T0);
    await d.lernpfade.update(zweit.id, { stationen: [{ id: 'leber', titel: 'Leber', reihenfolge: 1 }] });
    await d.karten.add({ id: 'h1', lernpfadId: zweit.id, stationId: 'leber', typ: 'basic', vorne: 'Größte Drüse?', hinten: 'Leber',
      quelle: { dokumentDateiname: '', seiten: [] }, herkunft: 'hand', status: 'geprueft', geaendertAm: T0.toISOString() });
    await legeThemenZusammen(d, zweit.id, PFAD, T1);
    await importiereKartenpaket(JSON.stringify(beispielPaket()), d, T1);
    const lp = (await d.lernpfade.get(PFAD))!;
    expect(lp).toMatchObject({ modulId: m.id, titel: 'Verdauung', eigenerTitel: true });
    expect(lp.stationen.map((s) => s.id)).toEqual(['mund', 'magen', 'darm', 'leber']);
  });

  it('Zusammenlegen verschiebt Karten und Stationen, behält Lernstand, passt Prüfungen und PDFs an', async () => {
    const d = await frischeDb();
    const ziel = await legeThemaAn(d, 'Magen-Darm', undefined, T0);
    await d.lernpfade.update(ziel.id, { stationen: [{ id: 'magen', titel: 'Magen', reihenfolge: 1 }] });
    await d.lernpfade.put({ id: 'regel/dok1', titel: 'Folien Magen', schwerpunkte: [], stationen: [
      { id: 'magen', titel: 'magen ', reihenfolge: 1 }, { id: 'pylorus', titel: 'Pylorus', reihenfolge: 2 }] });
    for (const [id, st] of [['k1', 'magen'], ['k2', 'pylorus']] as const) {
      await d.karten.add({ id, lernpfadId: 'regel/dok1', stationId: st, typ: 'basic', vorne: id, hinten: 'x',
        quelle: { dokumentDateiname: 'a.pdf', seiten: [1] }, herkunft: 'regel', status: 'geprueft', geaendertAm: T0.toISOString() });
    }
    await d.fsrs.put({ abfrageId: 'k1', karteId: 'k1', card: { due: T1.toISOString() } as never });
    await d.dokumente.add({ id: 'dok1', titel: 'A', dateiname: 'a.pdf', seiten: 1, sha256: 'x', daten: new ArrayBuffer(1), importiertAm: T0.toISOString(), herkunft: 'schule' });
    await d.pruefungen.put({ id: 'p', titel: 'K', art: 'schulklausur', datum: '2027-01-10', stationIds: ['regel/dok1/pylorus'], themen: ['regel/dok1'], geaendertAm: T0.toISOString() });

    const b = await legeThemenZusammen(d, 'regel/dok1', ziel.id, T1);
    expect(b).toEqual({ karten: 2, stationen: 1 });
    const lp = (await d.lernpfade.get(ziel.id))!;
    expect(lp.stationen.map((s) => s.titel)).toEqual(['Magen', 'Pylorus']);
    expect(await d.karten.get('k1')).toMatchObject({ lernpfadId: ziel.id, stationId: 'magen', bearbeitet: true, geaendertAm: T1.toISOString() });
    expect((await d.karten.get('k2'))!.stationId).toBe('pylorus');
    expect(await d.fsrs.get('k1')).toBeTruthy();
    expect(await d.lernpfade.get('regel/dok1')).toMatchObject({ stationen: [], zusammengelegtIn: ziel.id });
    expect(await d.pruefungen.get('p')).toMatchObject({ stationIds: [`${ziel.id}/pylorus`], themen: [ziel.id] });
    expect(dokumentThemaId((await d.dokumente.get('dok1'))!)).toBe(ziel.id);
  });

  it('Prüfung mit Thema: alle Stationen des Themas sind Stoff, auch später hinzugekommene', () => {
    const lernpfade = [
      { id: 'thema/a', titel: 'A', schwerpunkte: [], stationen: [{ id: 's1', titel: 'S1', reihenfolge: 1 }, { id: 's2', titel: 'S2', reihenfolge: 2 }] },
      { id: 'thema/b', titel: 'B', schwerpunkte: [], stationen: [{ id: 't', titel: 'T', reihenfolge: 1 }] },
    ];
    expect(mitSpStoff({ stationIds: ['thema/b/t'], themen: ['thema/a'] }, lernpfade).stationIds).toEqual(['thema/a/s1', 'thema/a/s2', 'thema/b/t']);
  });

  it('Thema lernen: Sitzung über alle Stationen eines Themas', () => {
    const karte = (id: string, lp: string, st: string) => ({ id, lernpfadId: lp, stationId: st, typ: 'basic' as const, vorne: id, hinten: 'x',
      quelle: { dokumentDateiname: '', seiten: [] }, herkunft: 'hand' as const, status: 'geprueft' as const, geaendertAm: T0.toISOString() });
    const karten = [karte('a', 'thema/x', 's1'), karte('b', 'thema/x', 's2'), karte('c', 'thema/y', 's1')];
    const ids = stationsSitzung(karten, new Map(), (k) => k.lernpfadId === 'thema/x', T0).map((a) => a.abfrageId);
    expect(ids).toEqual(['a', 'b']);
  });

  it('Abgleich: Module, Thema-Zuordnung und Prüfungsthemen reisen mit dem Lernstand', async () => {
    const a = await frischeDb();
    const b = await frischeDb();
    await importiereKartenpaket(JSON.stringify(beispielPaket()), a, T0);
    await importiereKartenpaket(JSON.stringify(beispielPaket()), b, T0);
    const m = await legeModulAn(a, 'Modul 4', T1, [2]);
    await ordneThemaZu(a, PFAD, m.id, T1);
    await a.pruefungen.put({ id: 'p', titel: 'K', art: 'schulklausur', datum: '2027-01-10', stationIds: [], themen: [PFAD], geaendertAm: T1.toISOString() });
    const r = await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false, jetzt: T1 })).bytes);
    expect(r.ok).toBe(true);
    expect(await b.module.get(m.id)).toMatchObject({ titel: 'Modul 4', schwerpunkte: [2] });
    expect((await b.lernpfade.get(PFAD))!.modulId).toBe(m.id);
    expect((await b.pruefungen.get('p'))!.themen).toEqual([PFAD]);
    // zweiter Import ändert nichts
    const vorher = await b.lernpfade.get(PFAD);
    await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false, jetzt: T1 })).bytes);
    expect(await b.lernpfade.get(PFAD)).toEqual(vorher);
  });
});
