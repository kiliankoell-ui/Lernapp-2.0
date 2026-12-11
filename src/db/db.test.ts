import { LernDb, ladeEinstellungen, speichereEinstellungen } from './db';

describe('Dexie-Schema', () => {
  let d: LernDb;
  beforeEach(async () => { d = new LernDb('test-' + crypto.randomUUID()); await d.open(); });
  afterEach(async () => { await d.delete(); });

  it('legt alle Tabellen an', () => {
    expect(d.tables.map((t) => t.name).sort()).toEqual(
      ['ablaufplaene', 'aufnahmen', 'bilder', 'dokumente', 'fsrs', 'glossar', 'karten', 'kieinstellungen', 'kiverbrauch', 'konflikte',
        'lernereignisse', 'lernpfade', 'meta', 'module', 'pakete', 'probeklausuren', 'pruefungen', 'regelfeedback', 'seitentexte', 'simulationen'],
    );
  });

  it('liefert Standard-Einstellungen und speichert Änderungen', async () => {
    expect((await ladeEinstellungen(d)).neueProTag).toBe(15);
    await speichereEinstellungen({ dunkel: 'an', geraeteName: 'iPad' }, d);
    const e = await ladeEinstellungen(d);
    expect(e).toMatchObject({ dunkel: 'an', geraeteName: 'iPad', neueProTag: 15 });
  });

  it('findet Karten über den zusammengesetzten Index Lernpfad+Station', async () => {
    await d.karten.add({
      id: 'k1', lernpfadId: 'lp', stationId: 's1', typ: 'basic', vorne: 'v', hinten: 'h',
      quelle: { dokumentDateiname: 'x.pdf', seiten: [1] }, herkunft: 'hand', status: 'vorgeschlagen',
      geaendertAm: '2026-12-01T10:00:00.000Z',
    });
    expect(await d.karten.where({ lernpfadId: 'lp', stationId: 's1' }).count()).toBe(1);
  });
});
