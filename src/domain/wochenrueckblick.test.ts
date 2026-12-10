import { describe, expect, it } from 'vitest';
import type { Bewertung, Karte, Lernpfad } from '../db/typen';
import { wochenRueckblick } from './wochenrueckblick';

let n = 0;
const ev = (zeit: string, bewertung: Bewertung, abfrageId: string, dauerMs = 60_000) =>
  ({ id: `e${n++}`, karteId: abfrageId, abfrageId, zeitpunkt: new Date(zeit).toISOString(), bewertung, dauerMs });
const karte = (id: string, stationId: string) => ({ id, lernpfadId: 'lp', stationId } as Karte);
const lernpfade = [{ id: 'lp', titel: 'Pfad', stationen: [{ id: 'a', titel: 'Alpha' }, { id: 'b', titel: 'Beta' }] } as unknown as Lernpfad];
// Donnerstag, 10.12.2026 → Vorwoche = Mo 30.11. – So 6.12., Woche davor = 23.–29.11.
const jetzt = new Date(2026, 11, 10, 12);

describe('Wochenrückblick', () => {
  it('ohne Lernen in der Vorwoche: kein Rückblick', () => {
    expect(wochenRueckblick({ ereignisse: [ev('2026-12-08T10:00:00', 3, 'a1')], karten: [], lernpfade, xpTage: new Map(), jetzt })).toBeNull();
  });

  it('zählt Lernzeit, Tage, Neue, Trefferquote, XP und findet die schwächste Station', () => {
    const ereignisse = [
      ev('2026-11-25T10:00:00', 3, 'a1', 600_000), // Woche davor: 10 Min.
      // Vorwoche: a1 wiederholt (5×, 2 richtig), b1 neu + 5 Wiederholungen alle richtig
      ...[1, 3, 1, 3, 1].map((b, i) => ev(`2026-12-0${1 + (i % 3)}T10:0${i}:00`, b as Bewertung, 'a1')),
      ev('2026-11-30T09:00:00', 3, 'b1'),
      ...[3, 4, 3, 3, 4].map((b, i) => ev(`2026-12-05T11:0${i}:00`, b as Bewertung, 'b1')),
      ev('2026-12-07T03:30:00', 3, 'b1'), // vor 4 Uhr: zählt noch zum Sonntag der Vorwoche
      ev('2026-12-08T10:00:00', 3, 'b1'), // diese Woche
    ];
    const xpTage = new Map([['2026-12-01', 40], ['2026-12-06', 60], ['2026-12-08', 999]]);
    const r = wochenRueckblick({ ereignisse, karten: [karte('a1', 'a'), karte('b1', 'b')], lernpfade, xpTage, jetzt })!;
    expect(r.woche).toBe('2026-11-30');
    expect(r.bewertungen).toBe(12);
    expect(r.neu).toBe(1);
    expect(r.tage).toBe(6); // 30.11., 1., 2., 3., 5. und 6.12. (03:30 Uhr am 7. zählt zum Sonntag)
    expect(r.minuten).toBe(12);
    expect(r.vorwocheMinuten).toBe(10);
    expect(r.xp).toBe(100);
    expect(r.schwaechste).toMatchObject({ titel: 'Pfad › Alpha', wiederholungen: 5 });
    expect(r.schwaechste!.quote).toBeCloseTo(0.4);
    expect(r.staerkste).toMatchObject({ titel: 'Pfad › Beta', quote: 1 });
    expect(r.trefferquote).toBeCloseTo(8 / 11);
    expect(r.vorschlag).toContain('Pfad › Alpha');
  });

  it('wenige Lerntage → Vorschlag für mehr Regelmäßigkeit', () => {
    const r = wochenRueckblick({ ereignisse: [ev('2026-12-02T10:00:00', 3, 'a1')], karten: [karte('a1', 'a')], lernpfade, xpTage: new Map(), jetzt })!;
    expect(r.tage).toBe(1);
    expect(r.trefferquote).toBeNull();
    expect(r.vorschlag).toContain('4 Tagen');
  });
});
