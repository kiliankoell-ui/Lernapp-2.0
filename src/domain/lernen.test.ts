import { createEmptyCard, fsrs as tsFsrs, Rating } from 'ts-fsrs';
import type { LernDb } from '../db/db';
import type { Karte, Lernpfad } from '../db/typen';
import { beispielPaketText, frischeDb } from '../test/hilfen';
import { abfragenFuerKarte } from './abfragen';
import { bewerte, normalisiereCard, speicherbar, spieleAb, type Card } from './fsrs';
import { importiereKartenpaket } from './kartenpaket';
import {
  baueWarteschlange, bewerteAbfrage, intervallText, ladeWarteschlangenEingabe, mcRichtig, mische, naechsteAbfrage,
  neueAbfragenHeute, reihenfolgeRichtig, zuordnungRichtig,
} from './lernen';
import { annehmen, melden } from './pruefen';

const lp: Lernpfad = { id: 'lp', titel: 'LP', schwerpunkte: [], stationen: [
  { id: 's2', titel: 'Zwei', reihenfolge: 2 }, { id: 's1', titel: 'Eins', reihenfolge: 1 }] };
const karte = (id: string, extra: Partial<Karte> = {}): Karte => ({
  id, lernpfadId: 'lp', stationId: 's1', typ: 'basic', vorne: 'v', hinten: 'h', quelle: { dokumentDateiname: 'a.pdf', seiten: [1] },
  herkunft: 'kartenpaket', status: 'geprueft', geaendertAm: '', ...extra,
});
const JETZT = new Date('2026-12-08T10:00:00Z');

describe('Warteschlange', () => {
  it('nur angenommene Karten; vorgeschlagen, gemeldet, verworfen nie', () => {
    const w = baueWarteschlange({
      karten: [karte('a'), karte('b', { status: 'vorgeschlagen' }), karte('c', { status: 'gemeldet' }), karte('d', { status: 'verworfen' })],
      lernpfade: [lp], zustaende: new Map(), neueHeute: 0, neueProTag: 15, jetzt: JETZT,
    });
    expect(w.neu.map((a) => a.abfrageId)).toEqual(['a']);
  });

  it('fällige vor neuen, neue nach Station sortiert und begrenzt; Lückentext je Lücke', () => {
    const faelligeCard: Card = { ...bewerte(undefined, 3, new Date('2026-12-01T10:00:00Z')), due: new Date('2026-12-08T09:00:00Z') };
    const karten = [
      karte('z', { stationId: 's2' }), karte('y'), karte('c', { typ: 'cloze', vorne: '{{c1::a}} {{c2::b}}' }), karte('f'),
    ];
    const eingabe = { karten, lernpfade: [lp], zustaende: new Map([['f', faelligeCard]]), neueHeute: 12, neueProTag: 15, jetzt: JETZT };
    const w = baueWarteschlange(eingabe);
    expect(w.faellig.map((a) => a.abfrageId)).toEqual(['f']);
    expect(w.neu.map((a) => a.abfrageId)).toEqual(['c#c1', 'c#c2', 'y']); // 3 neue erlaubt, Station 1 zuerst
    expect(naechsteAbfrage(eingabe)?.abfrageId).toBe('f');
    expect(naechsteAbfrage({ ...eingabe, zuletzt: 'f' })?.abfrageId).toBe('c#c1');
  });

  it('neue Fall-Karten kommen nach den übrigen neuen Karten, auch aus früheren Stationen', () => {
    const fall = karte('a-fall', { typ: 'fall', leitfragen: ['F1?', 'F2?'], erwartung: [['x'], ['y']] });
    const w = baueWarteschlange({ karten: [fall, karte('z', { stationId: 's2' })], lernpfade: [lp], zustaende: new Map(),
      neueHeute: 0, neueProTag: 15, jetzt: JETZT });
    expect(w.neu.map((a) => a.abfrageId)).toEqual(['z', 'a-fall#f1', 'a-fall#f2']);
  });

  it('Lernschritte innerhalb von 20 Minuten werden vorgezogen, wenn sonst nichts da ist', () => {
    const lernend = bewerte(undefined, 1, new Date(JETZT.getTime() - 30_000)); // Nochmal → in ca. 1 Min. fällig
    const w = baueWarteschlange({ karten: [karte('a')], lernpfade: [lp], zustaende: new Map([['a', lernend]]),
      neueHeute: 0, neueProTag: 15, jetzt: JETZT });
    expect(w.faellig).toEqual([]);
    expect(w.baldFaellig.map((a) => a.abfrageId)).toEqual(['a']);
  });

  it('zählt neue Abfragen des heutigen Lerntags (ab 4 Uhr)', () => {
    const e = (abfrageId: string, zeitpunkt: string) => ({ abfrageId, zeitpunkt });
    const jetzt = new Date(2026, 11, 8, 12, 0);
    const n = neueAbfragenHeute([
      e('a', new Date(2026, 11, 8, 5, 0).toISOString()),
      e('b', new Date(2026, 11, 7, 20, 0).toISOString()), e('b', new Date(2026, 11, 8, 6, 0).toISOString()),
      e('c', new Date(2026, 11, 8, 3, 0).toISOString()),
    ], jetzt);
    expect([...n]).toEqual(['a']);
  });
});

describe('Bewerten (Abnahmekriterium 5)', () => {
  let d: LernDb;
  beforeEach(async () => { d = await frischeDb(); });
  afterEach(async () => { await d.delete(); });

  it('nächste Fälligkeit entspricht ts-fsrs für dieselbe Eingabe', async () => {
    const referenz = tsFsrs({ request_retention: 0.9, enable_fuzz: false });
    const abfrage = { abfrageId: 'k', karteId: 'k' };
    const t1 = new Date('2026-12-08T10:00:00Z');
    const r1 = await bewerteAbfrage(d, { abfrage, bewertung: 3, dauerMs: 4000, geraet: 'Test', jetzt: t1 });
    const erwartet1 = referenz.next(createEmptyCard(t1), t1, Rating.Good).card;
    expect(r1.card.due).toEqual(erwartet1.due);

    const t2 = new Date(erwartet1.due.getTime() + 5 * 60_000);
    for (const [bewertung, rating] of [[4, Rating.Easy], [2, Rating.Hard], [1, Rating.Again]] as const) {
      const vorher = normalisiereCard((await d.fsrs.get('k'))!.card);
      const r = await bewerteAbfrage(d, { abfrage, bewertung, dauerMs: 1000, geraet: 'Test', jetzt: t2 });
      expect(r.card.due).toEqual(referenz.next(vorher, t2, rating).card.due);
      await d.fsrs.put({ abfrageId: 'k', karteId: 'k', card: speicherbar(vorher) }); // jede Bewertung von gleichem Stand aus
    }
  });

  it('Cache entspricht dem Abspielen der Ereignisse; Dauer wird gekappt', async () => {
    const abfrage = { abfrageId: 'k#c1', karteId: 'k' };
    let t = new Date('2026-12-01T10:00:00Z');
    for (const b of [3, 3, 1, 3, 4] as const) {
      const r = await bewerteAbfrage(d, { abfrage, bewertung: b, dauerMs: 120_000, geraet: 'iPad', jetzt: t });
      t = new Date(r.card.due.getTime() + 60_000);
    }
    const ereignisse = await d.lernereignisse.toArray();
    expect(ereignisse).toHaveLength(5);
    expect(ereignisse.every((e) => e.dauerMs === 60_000 && e.geraet === 'iPad' && e.karteId === 'k')).toBe(true);
    const cache = normalisiereCard((await d.fsrs.get('k#c1'))!.card);
    expect(spieleAb(ereignisse)).toEqual(cache);
  });

  it('gemeldete Karten verschwinden sofort aus der Abfrage (Abnahmekriterium 3)', async () => {
    await importiereKartenpaket(beispielPaketText(), d, JETZT);
    expect(naechsteAbfrage(await ladeWarteschlangenEingabe(d, 15, JETZT))).toBeNull(); // nichts angenommen
    await annehmen(d, ['beispiel-gi/k01', 'beispiel-gi/k05'], JETZT);
    expect(naechsteAbfrage(await ladeWarteschlangenEingabe(d, 15, JETZT))?.karteId).toBe('beispiel-gi/k01');
    await melden(d, ['beispiel-gi/k01'], JETZT);
    const e = await ladeWarteschlangenEingabe(d, 15, JETZT);
    expect(baueWarteschlange(e).neu.map((a) => a.karteId)).toEqual(['beispiel-gi/k05']);
  });

  it('neue pro Tag zählt Abfragen, die heute erstmals gelernt wurden', async () => {
    await importiereKartenpaket(beispielPaketText(), d, JETZT);
    await annehmen(d, (await d.karten.toArray()).map((k) => k.id), JETZT);
    const jetzt = new Date(2026, 11, 8, 12, 0);
    const e0 = await ladeWarteschlangenEingabe(d, 3, jetzt);
    const erste = naechsteAbfrage(e0)!;
    await bewerteAbfrage(d, { abfrage: erste, bewertung: 3, dauerMs: 1, geraet: 'x', jetzt });
    const e1 = await ladeWarteschlangenEingabe(d, 3, jetzt);
    expect(e1.neueHeute).toBe(1);
    expect(baueWarteschlange(e1).neu).toHaveLength(2);
  });
});

describe('Auswertung interaktiver Typen', () => {
  it('Auswahl: genau die richtigen Optionen', () => {
    expect(mcRichtig([0, 1], [1, 0])).toBe(true);
    expect(mcRichtig([0, 1], [0])).toBe(false);
    expect(mcRichtig([2], [2, 3])).toBe(false);
  });
  it('Reihenfolge und Zuordnung', () => {
    expect(reihenfolgeRichtig(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(true);
    expect(reihenfolgeRichtig(['a', 'b', 'c'], ['a', 'c', 'b'])).toBe(false);
    expect(reihenfolgeRichtig(['a', 'b'], ['a'])).toBe(false);
    const paare = [{ element: 'x', gruppe: 'G1' }, { element: 'y', gruppe: 'G2' }];
    expect(zuordnungRichtig(paare, { 0: 'G1', 1: 'G2' })).toBe(true);
    expect(zuordnungRichtig(paare, { 0: 'G1' })).toBe(false);
  });
  it('mischen behält alle Elemente', () => {
    expect(mische([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
  it('Intervalltext', () => {
    const t = new Date('2026-12-08T10:00:00Z');
    expect(intervallText(t, new Date(t.getTime() + 60_000))).toBe('1 Min.');
    expect(intervallText(t, new Date(t.getTime() + 10 * 60_000))).toBe('10 Min.');
    expect(intervallText(t, new Date(t.getTime() + 86_400_000))).toBe('1 Tag');
    expect(intervallText(t, new Date(t.getTime() + 4 * 86_400_000))).toBe('4 Tage');
  });
  it('Abfragen je Karte', () => {
    expect(abfragenFuerKarte(karte('m', { typ: 'mc' }))).toHaveLength(1);
  });
});
