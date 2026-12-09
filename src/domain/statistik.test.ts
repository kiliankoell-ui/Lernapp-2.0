import { describe, expect, it } from 'vitest';
import { createEmptyCard, State, type Card } from 'ts-fsrs';
import type { Karte, Lernereignis, Lernpfad, Probeklausur } from '../db/typen';
import { achse, bestand, klausurVerlauf, lernzeitProTag, prognose, trefferquoten } from './statistik';

const JETZT = new Date(2026, 11, 9, 10, 0); // Lerntag 2026-12-09
const t = (tag: number, std = 10) => new Date(2026, 11, tag, std, 0).toISOString();
const k = (id: string, teil: Partial<Karte> = {}): Karte => ({
  id, typ: 'basic', vorne: 'F', hinten: 'A', lernpfadId: 'lp', stationId: 's1', quelle: { dokumentDateiname: '', seiten: [] },
  herkunft: 'hand', status: 'geprueft', geaendertAm: '', ...teil,
});
const ev = (id: string, abfrageId: string, zeit: string, bewertung: 1 | 2 | 3 | 4, dauerMs = 30_000, storniert?: string): Lernereignis => ({
  id, karteId: abfrageId.split('#')[0]!, abfrageId, zeitpunkt: zeit, bewertung, dauerMs, geraet: 'A', ...(storniert ? { storniert } : {}),
});
const lp: Lernpfad[] = [{ id: 'lp', titel: 'Verdauung', schwerpunkte: [], stationen: [{ id: 's1', titel: 'Magen', reihenfolge: 1 }, { id: 's2', titel: 'Darm', reihenfolge: 2 }] }];

describe('Statistik (M13)', () => {
  it('Lernzeit je Lerntag, 30 Tage, 4-Uhr-Grenze', () => {
    const r = lernzeitProTag([
      { zeitpunkt: t(9), dauerMs: 60_000 }, { zeitpunkt: t(9), dauerMs: 30_000 },
      { zeitpunkt: t(9, 3), dauerMs: 120_000 }, // 3 Uhr nachts → Vortag
      { zeitpunkt: t(1), dauerMs: 60_000 }, { zeitpunkt: new Date(2026, 9, 1).toISOString(), dauerMs: 999_000 }, // zu alt
    ], JETZT);
    expect(r).toHaveLength(30);
    expect(r[29]).toEqual({ tag: '2026-12-09', wert: 1.5 });
    expect(r[28]).toEqual({ tag: '2026-12-08', wert: 2 });
    expect(r[0]!.tag).toBe('2026-11-10');
    expect(r.find((x) => x.tag === '2026-12-01')!.wert).toBe(1);
    expect(r.reduce((s, x) => s + x.wert, 0)).toBe(4.5);
  });

  it('Prognose: fällige Abfragen je Tag, Überfällige heute, nur angenommene Karten', () => {
    const faellig = (tage: number): Card => ({ ...createEmptyCard(JETZT), state: State.Review, due: new Date(JETZT.getTime() + tage * 86_400_000) });
    const z = new Map<string, Card>([
      ['a', faellig(-3)], ['b', faellig(0.1)], ['c', faellig(2)], ['d#c1', faellig(2)], ['d#c2', faellig(20)], ['e', faellig(1)],
    ]);
    const karten = [k('a'), k('b'), k('c'), k('d', { typ: 'cloze', vorne: '{{c1::x}} {{c2::y}}' }), k('e', { status: 'gemeldet' })];
    const r = prognose(karten, z, JETZT);
    expect(r).toHaveLength(14);
    expect(r.slice(0, 4).map((x) => x.wert)).toEqual([2, 0, 2, 0]);
    expect(r.reduce((s, x) => s + x.wert, 0)).toBe(4);
  });

  it('Trefferquote nur bei Wiederholungen, Storno zählt nicht', () => {
    const karten = [k('a'), k('b', { stationId: 's2' })];
    const e = [
      ev('1', 'a', t(1), 1), ev('2', 'a', t(2), 3), ev('3', 'a', t(3), 4), ev('4', 'a', t(4), 2),
      ev('5', 'b', t(1), 4), ev('6', 'b', t(2), 1), ev('7', 'b', t(2, 11), 1, 0, '6'), ev('8', 'b', t(3), 3),
    ];
    expect(trefferquoten(karten, lp, e)).toEqual([
      { stationKey: 'lp/s2', titel: 'Verdauung › Darm', wiederholungen: 1, treffer: 1, quote: 1 },
      { stationKey: 'lp/s1', titel: 'Verdauung › Magen', wiederholungen: 3, treffer: 2, quote: 2 / 3 },
    ]);
  });

  it('Bestand je Lernpfad in Abfragen', () => {
    const review = (stabil: number): Card => ({ ...createEmptyCard(JETZT), state: State.Review, stability: stabil, last_review: JETZT, due: new Date(JETZT.getTime() + 86_400_000 * 10) });
    const z = new Map<string, Card>([
      ['b', { ...createEmptyCard(JETZT), state: State.Learning }],
      ['c', review(100)],
      ['d', { ...review(1), last_review: new Date(JETZT.getTime() - 86_400_000 * 30) }],
    ]);
    const r = bestand([k('a'), k('b'), k('c'), k('d'), k('x', { status: 'verworfen' }), k('y', { lernpfadId: 'anders' })], lp, z, JETZT);
    expect(r).toEqual([{ lernpfadId: 'lp', titel: 'Verdauung', zahlen: { neu: 1, lernschritte: 1, wiederholung: 1, sicher: 1 }, gesamt: 4 }]);
  });

  it('Probeklausur-Verlauf zeitlich sortiert; Achse mit runden Teilstrichen', () => {
    const p = (id: string, am: string, prozent: number) => ({ id, abgegebenAm: am, titel: id, prozent, note: 3 }) as Probeklausur;
    expect(klausurVerlauf([p('b', t(5), 70), p('a', t(2), 50)]).map((x) => [x.id, x.prozent])).toEqual([['a', 50], ['b', 70]]);
    expect(achse(13)).toEqual({ max: 15, striche: [0, 5, 10, 15] });
    expect(achse(0.7)).toEqual({ max: 0.8, striche: [0, 0.2, 0.4, 0.6, 0.8] });
    expect(achse(0)).toEqual({ max: 1, striche: [0, 1] });
    expect(achse(100).max).toBe(100);
  });
});
