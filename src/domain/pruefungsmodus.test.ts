import { describe, expect, it } from 'vitest';
import type { Card } from 'ts-fsrs';
import type { Karte, Lernpfad, Pruefung } from '../db/typen';
import { bewerte } from './fsrs';
import { baueWarteschlange } from './lernen';
import { miniKlausurHeute, pruefungsModus, stoffWiederholung } from './pruefungsmodus';

const jetzt = new Date(2026, 11, 10, 12); // Do 10.12.2026
const pruefung = (datum: string, extra: Partial<Pruefung> = {}): Pruefung =>
  ({ id: 'p1', titel: 'Klausur', art: 'sonstige', datum, stationIds: ['lp/a'], geaendertAm: '', ...extra } as Pruefung);
const lernpfade = [{ id: 'lp', titel: 'Pfad', schwerpunkte: [], stationen: [{ id: 'a', titel: 'A', reihenfolge: 1 }, { id: 'b', titel: 'B', reihenfolge: 2 }] } as unknown as Lernpfad];
const karte = (id: string, stationId: string): Karte => ({ id, lernpfadId: 'lp', stationId, typ: 'basic', vorne: id, status: 'geprueft' } as Karte);

describe('Prüfungsmodus', () => {
  it('aktiv ab 7 Tagen vor dem Termin, neue Karten bis Termin − 2, abschaltbar je Prüfung', () => {
    expect(pruefungsModus([pruefung('2026-12-18')], lernpfade, jetzt)).toBeNull(); // 8 Tage
    const pm = pruefungsModus([pruefung('2026-12-17')], lernpfade, jetzt)!;
    expect(pm).toMatchObject({ tage: 7, neueErlaubt: true });
    expect([...pm.stoff]).toEqual(['lp/a']);
    expect(pruefungsModus([pruefung('2026-12-11')], lernpfade, jetzt)!.neueErlaubt).toBe(false); // morgen
    expect(pruefungsModus([pruefung('2026-12-12')], lernpfade, jetzt)!.neueErlaubt).toBe(true);
    expect(pruefungsModus([pruefung('2026-12-12')], lernpfade, jetzt, 'p1')).toBeNull();
    expect(pruefungsModus([pruefung('2026-12-12', { stationIds: [] })], lernpfade, jetzt)).toBeNull(); // ohne Stoff
  });

  it('Warteschlange: neue nur aus dem Stoff, fällige Stoff-Wiederholungen zuerst', () => {
    const karten = [karte('a1', 'a'), karte('b1', 'b'), karte('a2', 'a'), karte('b2', 'b')];
    const alt = (tage: number): Card => bewerte(undefined, 3, new Date(2026, 10, 30 - tage));
    // a2 und b2 schon gelernt und fällig; b2 ist länger überfällig
    const zustaende = new Map<string, Card>([['a2', alt(0)], ['b2', alt(5)]]);
    const ohne = baueWarteschlange({ karten, lernpfade, zustaende, neueHeute: 0, neueProTag: 10, jetzt });
    expect(ohne.faellig.map((a) => a.karteId)).toEqual(['b2', 'a2']);
    expect(ohne.neu.map((a) => a.karteId)).toEqual(['a1', 'b1']);
    const mit = baueWarteschlange({ karten, lernpfade, zustaende, neueHeute: 0, neueProTag: 10, jetzt, pruefungsModus: { stoff: new Set(['lp/a']), neueErlaubt: true } });
    expect(mit.faellig.map((a) => a.karteId)).toEqual(['a2', 'b2']);
    expect(mit.neu.map((a) => a.karteId)).toEqual(['a1']);
    const kurz = baueWarteschlange({ karten, lernpfade, zustaende, neueHeute: 0, neueProTag: 10, jetzt, pruefungsModus: { stoff: new Set(['lp/a']), neueErlaubt: false } });
    expect(kurz.neu).toEqual([]);
  });

  it('Stoff wiederholen: gelernte Stoff-Abfragen, unsicherste zuerst, heute bewertete nicht', () => {
    const karten = [karte('a1', 'a'), karte('a2', 'a'), karte('a3', 'a'), karte('b1', 'b'), karte('a4', 'a')];
    const zustaende = new Map<string, Card>([
      ['a1', bewerte(undefined, 4, new Date(2026, 11, 1))], // leicht → sicherer
      ['a2', bewerte(undefined, 1, new Date(2026, 11, 1))], // nochmal → unsicher
      ['a3', bewerte(undefined, 3, new Date(2026, 11, 10, 9))], // heute schon bewertet
      ['b1', bewerte(undefined, 1, new Date(2026, 11, 1))], // nicht im Stoff
    ]);
    expect(stoffWiederholung(karten, zustaende, new Set(['lp/a']), jetzt).map((a) => a.karteId)).toEqual(['a2', 'a1']);
  });

  it('Mini-Probeklausur heute schon geschrieben?', () => {
    const pk = [{ pruefungId: 'p1', abgegebenAm: new Date(2026, 11, 10, 8).toISOString() }];
    expect(miniKlausurHeute(pk, 'p1', jetzt)).toBe(true);
    expect(miniKlausurHeute(pk, 'p2', jetzt)).toBe(false);
    expect(miniKlausurHeute(pk, 'p1', new Date(2026, 11, 11, 12))).toBe(false);
  });
});
