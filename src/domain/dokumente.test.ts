import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { LernDb } from '../db/db';
import { frischeDb } from '../test/hilfen';
import { importierePdf } from './dokumente';

const pdf = readFileSync(resolve(__dirname, '../../testdaten/beispiel-unterlage.pdf'));
const zaehle = async () => 20;

describe('PDF-Import', () => {
  let d: LernDb;
  beforeEach(async () => { d = await frischeDb(); });
  afterEach(async () => { await d.delete(); });

  it('speichert PDF mit Hash und Seitenzahl, zweiter Import ist idempotent', async () => {
    const r1 = await importierePdf(d, new Blob([pdf]), 'beispiel-unterlage.pdf', zaehle);
    expect(r1.status).toBe('neu');
    expect(r1.dokument).toMatchObject({ dateiname: 'beispiel-unterlage.pdf', seiten: 20, titel: 'beispiel-unterlage' });
    expect(r1.dokument.sha256).toMatch(/^[0-9a-f]{64}$/);
    const r2 = await importierePdf(d, new Blob([pdf]), 'beispiel-unterlage.pdf', zaehle);
    expect(r2.status).toBe('vorhanden');
    expect(await d.dokumente.count()).toBe(1);
  });

  it('weist Nicht-PDFs ab', async () => {
    await expect(importierePdf(d, new Blob(['hallo']), 'x.pdf', zaehle)).rejects.toThrow('keine PDF-Datei');
  });
});
