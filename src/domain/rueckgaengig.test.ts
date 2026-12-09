import type { LernDb } from '../db/db';
import { beispielPaketText, frischeDb } from '../test/hilfen';
import { bewerte, normalisiereCard, spieleAb, wirksameEreignisse } from './fsrs';
import { berechneHeute } from './heute';
import { importiereKartenpaket } from './kartenpaket';
import { bewerteAbfrage, ladeWarteschlangenEingabe, naechsteAbfrage, storniereEreignis } from './lernen';
import { exportiereLernstand, importiereLernstand } from './lernstand';
import { annehmen } from './pruefen';

const T0 = new Date('2026-12-08T10:00:00Z');
const plus = (t: Date, s: number) => new Date(t.getTime() + s * 1000);

describe('Rückgängig per Storno-Ereignis', () => {
  let a: LernDb;
  let b: LernDb;
  beforeEach(async () => {
    a = await frischeDb(); b = await frischeDb();
    await importiereKartenpaket(beispielPaketText(), a, T0);
    await annehmen(a, (await a.karten.toArray()).map((k) => k.id), T0);
  });
  afterEach(async () => { await a.delete(); await b.delete(); });

  it('wirksameEreignisse ignoriert Storno und stornierte Ereignisse', () => {
    const e = [{ id: '1' }, { id: '2' }, { id: '3', storniert: '2' }];
    expect(wirksameEreignisse(e).map((x) => x.id)).toEqual(['1']);
  });

  it('nimmt die letzte Bewertung zurück: Ereignis bleibt, FSRS wie ohne die Bewertung, Karte wieder neu', async () => {
    const a1 = naechsteAbfrage(await ladeWarteschlangenEingabe(a, 15, T0))!;
    const r1 = await bewerteAbfrage(a, { abfrage: a1, bewertung: 3, dauerMs: 4000, geraet: 'A', jetzt: T0 });
    const r2 = await bewerteAbfrage(a, { abfrage: a1, bewertung: 1, dauerMs: 4000, geraet: 'A', jetzt: plus(T0, 700) });
    const storno = (await storniereEreignis(a, r2.ereignis.id, 'A', plus(T0, 710)))!;
    expect(storno).toMatchObject({ storniert: r2.ereignis.id, dauerMs: 0, abfrageId: a1.abfrageId });
    expect(await a.lernereignisse.count()).toBe(3);
    const cache = normalisiereCard((await a.fsrs.get(a1.abfrageId))!.card);
    expect(cache.due).toEqual(bewerte(undefined, 3, T0).due);
    expect(await storniereEreignis(a, r2.ereignis.id, 'A', plus(T0, 720))).toBeNull(); // nicht doppelt

    await storniereEreignis(a, r1.ereignis.id, 'A', plus(T0, 730));
    expect(await a.fsrs.get(a1.abfrageId)).toBeUndefined();
    const w = await ladeWarteschlangenEingabe(a, 15, plus(T0, 740));
    expect(w.neueHeute).toBe(0);
    expect(naechsteAbfrage(w)!.abfrageId).toBe(a1.abfrageId);
    const ereignisse = await a.lernereignisse.toArray();
    expect(spieleAb(ereignisse.filter((e) => e.abfrageId === a1.abfrageId))).toBeUndefined();
    const heute = berechneHeute({ karten: await a.karten.toArray(), lernpfade: await a.lernpfade.toArray(), zustaende: new Map(),
      ereignisse, einstellungen: { tageszielMin: 10, neueProTag: 15 }, jetzt: plus(T0, 740) });
    expect(heute.bewertungenHeute).toBe(0);
    expect(heute.gelerntMin).toBe(0); // 8 s gerundet
  });

  it('Abgleich bleibt korrekt: Storno auf A wird auf B übernommen, zweiter Import ändert nichts', async () => {
    const a1 = naechsteAbfrage(await ladeWarteschlangenEingabe(a, 15, T0))!;
    const r1 = await bewerteAbfrage(a, { abfrage: a1, bewertung: 4, dauerMs: 4000, geraet: 'A', jetzt: T0 });
    const exp1 = await exportiereLernstand(a, { mitPdfs: false, jetzt: plus(T0, 10) });
    await importiereLernstand(b, exp1.bytes);
    expect(await b.fsrs.get(a1.abfrageId)).toBeDefined();

    await storniereEreignis(a, r1.ereignis.id, 'A', plus(T0, 20));
    const exp2 = await exportiereLernstand(a, { mitPdfs: false, jetzt: plus(T0, 30) });
    const imp = await importiereLernstand(b, exp2.bytes);
    expect(imp).toMatchObject({ ok: true, ereignisseNeu: 1, ereignisseVorhanden: 1 });
    expect(await b.fsrs.get(a1.abfrageId)).toBeUndefined();
    const nochmal = await importiereLernstand(b, exp2.bytes);
    expect(nochmal).toMatchObject({ ok: true, ereignisseNeu: 0 });
    expect(await b.lernereignisse.count()).toBe(2);
  });
});
