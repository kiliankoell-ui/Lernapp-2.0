import type { LernDb } from '../db/db';
import { beispielPaketText, frischeDb } from '../test/hilfen';
import { importiereKartenpaket } from './kartenpaket';
import { annehmen, bearbeiten, melden, verwerfen } from './pruefen';

describe('Prüf-Warteschlange', () => {
  let d: LernDb;
  beforeEach(async () => { d = await frischeDb(); await importiereKartenpaket(beispielPaketText(), d, new Date('2026-12-01T10:00:00Z')); });
  afterEach(async () => { await d.delete(); });

  it('annehmen, verwerfen und melden setzen Status und Änderungszeit', async () => {
    const t = new Date('2026-12-02T10:00:00Z');
    await annehmen(d, ['beispiel-gi/k01', 'beispiel-gi/k02'], t);
    await verwerfen(d, ['beispiel-gi/k03'], t);
    await melden(d, ['beispiel-gi/k01'], new Date('2026-12-03T10:00:00Z'));
    expect((await d.karten.get('beispiel-gi/k01'))).toMatchObject({ status: 'gemeldet', geaendertAm: '2026-12-03T10:00:00.000Z' });
    expect((await d.karten.get('beispiel-gi/k02'))).toMatchObject({ status: 'geprueft', geaendertAm: t.toISOString() });
    expect((await d.karten.get('beispiel-gi/k03'))?.status).toBe('verworfen');
  });

  it('bearbeiten speichert, markiert als bearbeitet und prüft den Inhalt', async () => {
    const t = new Date('2026-12-02T10:00:00Z');
    expect(await bearbeiten(d, 'beispiel-gi/k01', { hinten: 'Ösophagus (Speiseröhre)' }, t)).toEqual([]);
    expect(await d.karten.get('beispiel-gi/k01')).toMatchObject({ hinten: 'Ösophagus (Speiseröhre)', bearbeitet: true, status: 'vorgeschlagen' });

    expect(await bearbeiten(d, 'beispiel-gi/k03', { vorne: 'keine Lücke mehr' }, t)).toEqual([expect.stringContaining('mindestens eine Lücke')]);
    expect(await bearbeiten(d, 'beispiel-gi/k06', { richtig: [] }, t)).toEqual([expect.stringContaining('als richtig markiert')]);
    expect((await d.karten.get('beispiel-gi/k03'))?.bearbeitet).toBeUndefined();
  });
});
