import Dexie from 'dexie';
import { LernDb, ladeEinstellungen } from './db';

// Abnahmekriterium Phase 2 Nr. 2: Ein Lernstand aus Phase 1 bleibt nach dem Update erhalten.
describe('Migration Phase 1 → Phase 2', () => {
  it('behält alle Daten der Version 1 und ergänzt die neuen Tabellen', async () => {
    const name = 'migration-' + crypto.randomUUID();
    const alt = new Dexie(name);
    alt.version(1).stores({
      dokumente: 'id, &dateiname, sha256', lernpfade: 'id',
      karten: 'id, paketId, lernpfadId, stationId, status, [lernpfadId+stationId]',
      lernereignisse: 'id, karteId, abfrageId, zeitpunkt', fsrs: 'abfrageId, karteId', konflikte: 'id', pakete: 'id', meta: 'schluessel',
    });
    await alt.open();
    await alt.table('karten').add({ id: 'p/k1', lernpfadId: 'lp', stationId: 's', typ: 'basic', vorne: 'v', hinten: 'h',
      quelle: { dokumentDateiname: 'a.pdf', seiten: [1] }, herkunft: 'kartenpaket', status: 'geprueft', geaendertAm: '2026-12-01T10:00:00.000Z' });
    await alt.table('lernereignisse').add({ id: 'e1', karteId: 'p/k1', abfrageId: 'p/k1', zeitpunkt: '2026-12-01T10:00:00.000Z', bewertung: 3, dauerMs: 5000, geraet: 'iPad' });
    await alt.table('meta').add({ schluessel: 'einstellungen', wert: { tageszielMin: 20, neueProTag: 7, dunkel: 'an', geraeteName: 'iPad' } });
    alt.close();

    const neu = new LernDb(name);
    await neu.open();
    expect(neu.verno).toBe(4);
    expect(await neu.module.count()).toBe(0);
    expect(await neu.karten.get('p/k1')).toMatchObject({ vorne: 'v', status: 'geprueft' });
    expect(await neu.lernereignisse.count()).toBe(1);
    expect(await neu.karten.where({ lernpfadId: 'lp', stationId: 's' }).count()).toBe(1);
    expect(await ladeEinstellungen(neu)).toMatchObject({ tageszielMin: 20, neueProTag: 7, geraeteName: 'iPad', schrift: 'normal' });
    for (const t of ['seitentexte', 'glossar', 'bilder', 'pruefungen', 'probeklausuren', 'kiverbrauch', 'kieinstellungen']) {
      expect(await neu.table(t).count()).toBe(0);
    }
    await neu.delete();
  });
});

// Abnahmekriterium Phase 3 Nr. 4: Ein Lernstand aus Phase 2 bleibt nach dem Update erhalten.
describe('Migration Phase 2 → Phase 3', () => {
  it('behält alle Daten der Version 2 und ergänzt die neuen Tabellen', async () => {
    const name = 'migration3-' + crypto.randomUUID();
    const alt = new Dexie(name);
    alt.version(1).stores({
      dokumente: 'id, &dateiname, sha256', lernpfade: 'id',
      karten: 'id, paketId, lernpfadId, stationId, status, [lernpfadId+stationId]',
      lernereignisse: 'id, karteId, abfrageId, zeitpunkt', fsrs: 'abfrageId, karteId', konflikte: 'id', pakete: 'id', meta: 'schluessel',
    });
    alt.version(2).stores({
      seitentexte: 'id, dokumentId', glossar: 'id, deutsch, fachbegriff', bilder: 'id', pruefungen: 'id, datum',
      probeklausuren: 'id, pruefungId, abgegebenAm', kiverbrauch: 'id, zeitpunkt', kieinstellungen: 'schluessel',
    });
    await alt.open();
    await alt.table('lernpfade').add({ id: 'lp', titel: 'GI', schwerpunkte: ['Verdauung'], stationen: [{ id: 's', titel: 'Magen', reihenfolge: 1 }] });
    await alt.table('karten').add({ id: 'k1', lernpfadId: 'lp', stationId: 's', typ: 'bildverdecken', vorne: 'Was?', bildId: 'b1',
      verdeckungen: [{ id: 'o1', x: 0.1, y: 0.1, b: 0.2, h: 0.1 }], quelle: { dokumentDateiname: '', seiten: [] }, herkunft: 'hand', status: 'geprueft',
      geaendertAm: '2026-12-01T10:00:00.000Z', schwaeche: true });
    await alt.table('seitentexte').add({ id: 'd#1', dokumentId: 'd', seite: 1, zeilen: ['Magen'], text: 'Magen', kiAusgewertet: true });
    await alt.table('pruefungen').add({ id: 'p1', titel: 'Klausur', art: 'schulklausur', datum: '2027-01-10', stationIds: ['lp/s'], geaendertAm: '2026-12-01T10:00:00.000Z' });
    await alt.table('probeklausuren').add({ id: 'pk1', titel: 'Probe', begonnenAm: '2026-12-01T10:00:00.000Z', abgegebenAm: '2026-12-01T10:20:00.000Z',
      zeitlimitMin: 20, fragen: [], punkte: 0, maxPunkte: 0, prozent: 0, note: 6, geaendertAm: '2026-12-01T10:20:00.000Z' });
    await alt.table('kieinstellungen').add({ schluessel: 'ki', wert: { an: true } });
    alt.close();

    const neu = new LernDb(name);
    await neu.open();
    expect(neu.verno).toBe(4);
    expect(await neu.module.count()).toBe(0);
    expect(await neu.lernpfade.get('lp')).toMatchObject({ schwerpunkte: ['Verdauung'] });
    expect(await neu.karten.get('k1')).toMatchObject({ typ: 'bildverdecken', schwaeche: true });
    expect(await neu.seitentexte.get('d#1')).toMatchObject({ kiAusgewertet: true });
    expect(await neu.pruefungen.count()).toBe(1);
    expect(await neu.probeklausuren.count()).toBe(1);
    expect(await neu.kieinstellungen.get('ki')).toBeTruthy();
    for (const t of ['regelfeedback', 'simulationen', 'ablaufplaene', 'aufnahmen']) expect(await neu.table(t).count()).toBe(0);
    await neu.delete();
  });
});
