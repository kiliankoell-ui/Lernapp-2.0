import { describe, expect, it } from 'vitest';
import type { Lernereignis } from '../db/typen';
import { beispielPaket, frischeDb } from '../test/hilfen';
import { importiereKartenpaket } from './kartenpaket';
import { entfernePaket, paketUmfang } from './paketentfernen';

const JETZT = new Date('2026-12-09T10:00:00Z');

function zweitesPaket() {
  const p = beispielPaket();
  p.paket.id = 'anderes';
  p.lernpfad.id = 'anderer-pfad';
  p.konflikte = [];
  p.karten = p.karten.filter((k: { typ: string; konflikte?: unknown }) => k.typ === 'basic').slice(0, 2)
    .map((k: Record<string, unknown>) => ({ ...k, konflikte: undefined }));
  return JSON.stringify(p);
}

describe('Kartenpaket entfernen', () => {
  it('löscht Karten, Lernverlauf, Widersprüche und Lernpfad – andere Pakete bleiben', async () => {
    const d = await frischeDb();
    const p = beispielPaket();
    expect((await importiereKartenpaket(JSON.stringify(p), d, JETZT)).ok).toBe(true);
    expect((await importiereKartenpaket(zweitesPaket(), d, JETZT)).ok).toBe(true);
    const karte = (await d.karten.where('paketId').equals(p.paket.id).first())!;
    const ereignis: Lernereignis = { id: 'e1', karteId: karte.id, abfrageId: karte.id, zeitpunkt: JETZT.toISOString(), bewertung: 3, dauerMs: 1000, geraet: 'x' };
    await d.lernereignisse.put(ereignis);
    const fremd = (await d.karten.where('paketId').equals('anderes').first())!;
    await d.lernereignisse.put({ ...ereignis, id: 'e2', karteId: fremd.id, abfrageId: fremd.id });

    expect(await d.konflikte.count()).toBeGreaterThan(0);
    const vorher = await paketUmfang(d, p.paket.id);
    expect(vorher.karten).toBe(p.karten.length);
    expect(vorher.ereignisse).toBe(1);

    const r = await entfernePaket(d, p.paket.id);
    expect(r).toEqual(vorher);
    expect(await d.karten.where('paketId').equals(p.paket.id).count()).toBe(0);
    expect(await d.lernereignisse.get('e1')).toBeUndefined();
    expect(await d.lernereignisse.get('e2')).toBeDefined();
    expect(await d.konflikte.count()).toBe(0);
    expect(await d.lernpfade.get(p.lernpfad.id)).toBeUndefined();
    expect(await d.pakete.get(p.paket.id)).toBeUndefined();
    expect(await d.pakete.get('anderes')).toBeDefined();
    expect(await d.karten.where('paketId').equals('anderes').count()).toBe(2);
  });

  it('behält den Lernpfad, wenn eigene Karten darin liegen', async () => {
    const d = await frischeDb();
    const p = beispielPaket();
    await importiereKartenpaket(JSON.stringify(p), d, JETZT);
    const k = (await d.karten.where('paketId').equals(p.paket.id).first())!;
    await d.karten.put({ ...k, id: 'eigene-1', paketId: undefined, herkunft: 'hand' });
    await entfernePaket(d, p.paket.id);
    expect(await d.lernpfade.get(p.lernpfad.id)).toBeDefined();
    expect(await d.karten.get('eigene-1')).toBeDefined();
  });
});
