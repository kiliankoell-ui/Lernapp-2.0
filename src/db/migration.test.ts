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
    expect(neu.verno).toBe(2);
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
