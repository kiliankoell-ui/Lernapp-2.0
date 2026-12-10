import { describe, expect, it } from 'vitest';
import { createEmptyCard, State, type Card } from 'ts-fsrs';
import type { Bewertung, Karte, Lernpfad } from '../db/typen';
import { aufgabenFuer, berechneErfolge, levelAus, neuErreicht, xpAbLevel, XP, type ErfolgeEingabe } from './erfolge';

let n = 0;
function ev(zeit: string, bewertung: Bewertung, abfrageId = 'k1', dauerMs = 10_000, extra: { storniert?: string; id?: string } = {}) {
  return { id: extra.id ?? `e${n++}`, karteId: abfrageId.split('#')[0]!, abfrageId, zeitpunkt: new Date(zeit).toISOString(), bewertung, dauerMs, ...extra };
}
function eingabe(t: Partial<ErfolgeEingabe>): ErfolgeEingabe {
  return { ereignisse: [], karten: [], lernpfade: [], zustaende: new Map(), probeklausuren: [], simulationen: [], tageszielMin: 10, jetzt: new Date(2026, 11, 10, 12), ...t };
}

describe('Erfolge', () => {
  it('Level-Schwellen wachsen und Titel gibt es auch über die Liste hinaus', () => {
    expect([1, 2, 3, 4, 5].map(xpAbLevel)).toEqual([0, 250, 750, 1500, 2500]);
    expect(levelAus(0)).toMatchObject({ level: 1, titel: 'Neuling', imLevel: 0, bisNaechstes: 250 });
    expect(levelAus(260)).toMatchObject({ level: 2, imLevel: 10, bisNaechstes: 500 });
    expect(levelAus(xpAbLevel(25)).titel).toBe('Meister:in Stufe 5');
  });

  it('Tagesaufgaben: drei Stück, immer mit Tagesziel, fest je Tag, verschiedene Arten', () => {
    for (let t = 1; t <= 28; t++) {
      const tag = `2026-12-${String(t).padStart(2, '0')}`;
      const a = aufgabenFuer(tag);
      expect(a).toHaveLength(3);
      expect(a[0]!.art).toBe('ziel');
      expect(new Set(a.map((x) => x.art)).size).toBe(3);
      expect(aufgabenFuer(tag)).toEqual(a);
    }
    const arten = new Set(Array.from({ length: 60 }, (_, i) => aufgabenFuer(`2027-01-${i}`)[1]!.art));
    expect(arten.size).toBeGreaterThan(2);
  });

  it('XP: je Bewertung, Bonus für richtig und neu; zurückgenommene zählen nicht', () => {
    const e1 = ev('2026-12-10T09:00:00', 3, 'k1');
    const e2 = ev('2026-12-10T09:01:00', 1, 'k1');
    const e3 = ev('2026-12-10T09:02:00', 4, 'k2');
    const storno = ev('2026-12-10T09:03:00', 4, 'k2', 0, { storniert: e3.id });
    const r = berechneErfolge(eingabe({ ereignisse: [e1, e2, e3, storno], tageszielMin: 0 }));
    // e1: 10+5+5, e2: 10 → 30; Tagesziel 0 Minuten zählt nie als erreicht; Aufgaben je nach Tag
    const aufgabenXp = r.heute.aufgaben.filter((a) => a.erledigt).length * XP.aufgabe;
    expect(r.xp).toBe(30 + aufgabenXp);
    expect(r.heute.bewertungen).toBe(2);
    expect(r.heute.xp).toBe(r.xp);
  });

  it('Tagesziel bringt XP und Abzeichen; Aufgaben „Tagesziel“ erledigt', () => {
    const liste = Array.from({ length: 12 }, (_, i) => ev(`2026-12-10T09:${String(i).padStart(2, '0')}:00`, 3, `k${i}`, 60_000));
    const r = berechneErfolge(eingabe({ ereignisse: liste }));
    expect(r.heute.minuten).toBe(12);
    expect(r.heute.aufgaben[0]).toMatchObject({ art: 'ziel', erledigt: true });
    expect(r.abzeichen.find((a) => a.id === 'ziel1')!.erreicht).toBe(true);
    expect(r.abzeichen.find((a) => a.id === 'f10')!.erreicht).toBe(true);
    expect(r.xp).toBeGreaterThanOrEqual(12 * 20 + XP.tagesziel + XP.aufgabe);
  });

  it('Serie: beste Serie bleibt, auch wenn die aktuelle abbricht; Wochenende erkannt', () => {
    // 5.–7. Dezember 2026 (Sa–Mo), dann Pause bis zum 20.
    const liste = ['2026-12-05', '2026-12-06', '2026-12-07'].map((t) => ev(`${t}T10:00:00`, 3, 'k' + t));
    const r = berechneErfolge(eingabe({ ereignisse: liste, jetzt: new Date(2026, 11, 20, 12) }));
    expect(r.besteSerie).toBe(3);
    expect(r.abzeichen.find((a) => a.id === 's3')!.erreicht).toBe(true);
    expect(r.abzeichen.find((a) => a.id === 'wochenende')!.erreicht).toBe(true);
  });

  it('Probeklausur, Simulation und Vertiefungskarten; Neu erreicht für das Sitzungsende', () => {
    const vorher = berechneErfolge(eingabe({}));
    const karten = [{ id: 'v1', stufe: 'vertiefung', status: 'geprueft', herkunft: 'kartenpaket' } as unknown as Karte];
    const nachher = berechneErfolge(eingabe({
      karten,
      ereignisse: Array.from({ length: 20 }, (_, i) => ev(`2026-12-10T08:${String(i).padStart(2, '0')}:00`, 2, 'v1')),
      probeklausuren: [{ prozent: 85, note: 2, abgegebenAm: '2026-12-10T11:00:00.000Z' } as never],
      simulationen: [{ art: 'muendlich', beendetAm: '2026-12-10T11:30:00.000Z' } as never],
    }));
    const ids = (x: typeof nachher) => x.abzeichen.filter((a) => a.erreicht).map((a) => a.id);
    expect(ids(nachher)).toEqual(expect.arrayContaining(['start', 'klausur', 'note2', 'muendlich', 'vertiefung']));
    const neu = neuErreicht(vorher, nachher);
    expect(neu.abzeichen.map((a) => a.id)).toContain('vertiefung');
    expect(neu.levelAuf).toBe(true);
    expect(neu.xp).toBe(nachher.xp);
  });

  it('Meilensteine: 100 Lerntage, Schwerpunkt gemeistert, Rückblick-Zahlen', () => {
    // 100 Lerntage mit Lücken (jeder zweite Tag) – keine lange Serie, aber Meilenstein „Hundert Lerntage“
    const tage = Array.from({ length: 100 }, (_, i) => new Date(2026, 0, 1 + i * 2, 10));
    const liste = tage.map((d, i) => ev(d.toISOString(), 3, 'a' + i, 60_000));
    const lp = { id: 'lp', titel: 'SP 1', schwerpunkte: [1], stationen: [{ id: 's', titel: 'S' }] } as unknown as Lernpfad;
    const karten = Array.from({ length: 20 }, (_, i) => ({ id: 'k' + i, typ: 'basic', lernpfadId: 'lp', stationId: 's', status: 'geprueft', herkunft: 'kartenpaket' } as unknown as Karte));
    const jetzt = new Date(2026, 6, 1, 12);
    const sicher: Card = { ...createEmptyCard(jetzt), state: State.Review, stability: 400, last_review: jetzt, due: new Date(2027, 6, 1) };
    const r = berechneErfolge(eingabe({ ereignisse: liste, karten, lernpfade: [lp], zustaende: new Map(karten.map((k) => [k.id, sicher])), jetzt }));
    const a = (id: string) => r.abzeichen.find((x) => x.id === id)!;
    expect(a('tage100')).toMatchObject({ erreicht: true, meilenstein: true });
    expect(a('sp')).toMatchObject({ erreicht: true, meilenstein: true });
    expect(a('s3').meilenstein).toBeUndefined();
    expect(r.gesamt).toEqual({ ersterTag: '2026-01-01', lerntage: 100, bewertungen: 100, minuten: 100, sicher: 20 });
    // Eine Karte weniger sicher → Schwerpunkt nicht gemeistert; unter 20 Karten zählt nicht
    const fast = berechneErfolge(eingabe({ karten, lernpfade: [lp], zustaende: new Map(karten.slice(1).map((k) => [k.id, sicher])), jetzt }));
    expect(fast.abzeichen.find((x) => x.id === 'sp')!.erreicht).toBe(false);
    const wenig = berechneErfolge(eingabe({ karten: karten.slice(0, 19), lernpfade: [lp], zustaende: new Map(karten.map((k) => [k.id, sicher])), jetzt }));
    expect(wenig.abzeichen.find((x) => x.id === 'sp')!.erreicht).toBe(false);
  });
});
