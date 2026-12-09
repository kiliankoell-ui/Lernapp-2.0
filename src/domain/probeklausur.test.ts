import { describe, expect, it } from 'vitest';
import type { Card } from 'ts-fsrs';
import type { Karte } from '../db/typen';
import { beispielPaketText, frischeDb } from '../test/hilfen';
import { abfragenFuerKarte } from './abfragen';
import { importiereKartenpaket } from './kartenpaket';
import { bewerteAbfrage, ladeWarteschlangenEingabe } from './lernen';
import { exportiereLernstand, importiereLernstand } from './lernstand';
import {
  bewerteAntwort, gleicheAntwort, kategorie, KLAUSUR_TYPEN, note, schwaecheUeberwunden, speichereProbeklausur, standardZeitlimit,
  stationsErgebnisse, waehleFragen, werteAus,
} from './probeklausur';
import { annehmen } from './pruefen';

const T = new Date('2026-12-09T10:00:00Z');
const IHK = [92, 81, 67, 50, 30];

const k = (id: string, teil: Partial<Karte> = {}): Karte => ({
  id, typ: 'basic', vorne: 'F', hinten: 'A', lernpfadId: 'lp', stationId: 's1', quelle: { dokumentDateiname: '', seiten: [] },
  herkunft: 'hand', status: 'geprueft', geaendertAm: '', ...teil,
});

/** Zufall mit festem Startwert (reproduzierbar) */
function zufall(start = 1) { let x = start; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }

function card(stabil: boolean): Card {
  return { due: new Date(T.getTime() + 86_400_000 * 30), stability: stabil ? 100 : 1, difficulty: 5, elapsed_days: 0, scheduled_days: 30,
    learning_steps: 0, reps: 3, lapses: 0, state: stabil ? 2 : 1, last_review: T } as Card;
}

describe('Probeklausur (M12)', () => {
  it('Note nach IHK-Schlüssel', () => {
    expect([100, 92, 91.9, 81, 80.9, 67, 66.9, 50, 49.9, 30, 29.9, 0].map((p) => note(p, IHK))).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    expect(note(85, [90, 80, 70, 60, 50])).toBe(2); // abweichender Schulschlüssel
  });

  it('Zeitlimit-Standard: 120 Min. bei staatlich schriftlich, sonst 45', () => {
    expect(standardZeitlimit('staatlich_schriftlich')).toBe(120);
    expect(standardZeitlimit('schulklausur')).toBe(45);
    expect(standardZeitlimit()).toBe(45);
  });

  it('Auswahl gewichtet 50 % unsicher, 30 % neu, 20 % sicher; füllt auf; nur angenommene, gewählte Stationen und Typen', () => {
    const karten: Karte[] = [];
    const z = new Map<string, Card>();
    for (let i = 0; i < 20; i++) { karten.push(k(`u${i}`)); z.set(`u${i}`, card(false)); }
    for (let i = 0; i < 20; i++) karten.push(k(`n${i}`));
    for (let i = 0; i < 20; i++) { karten.push(k(`s${i}`)); z.set(`s${i}`, card(true)); }
    karten.push(k('x1', { status: 'vorgeschlagen' }), k('x2', { stationId: 's2' }), k('x3', { typ: 'bildverdecken' }));
    expect(kategorie(karten[0]!, z, T)).toBe('unsicher');
    expect(kategorie(karten[20]!, z, T)).toBe('neu');
    expect(kategorie(karten[40]!, z, T)).toBe('sicher');
    const o = { stationKeys: ['lp/s1'], anzahl: 30, typen: [...KLAUSUR_TYPEN, 'bildverdecken' as const] };
    const f = waehleFragen(karten, z, o, T, zufall());
    const zaehle = (p: string) => f.filter((x) => x.id.startsWith(p)).length;
    expect([f.length, zaehle('u'), zaehle('n'), zaehle('s'), zaehle('x')]).toEqual([30, 15, 9, 6, 0]);
    expect(new Set(f.map((x) => x.id)).size).toBe(30);
    // zu wenig unsichere → andere füllen auf
    const wenig = karten.filter((x) => !x.id.startsWith('u') || x.id === 'u0');
    const f2 = waehleFragen(wenig, z, o, T, zufall(7));
    expect(f2).toHaveLength(30);
    expect(f2.filter((x) => x.id.startsWith('u'))).toHaveLength(1);
    // weniger Karten als gewünscht
    expect(waehleFragen(karten.slice(0, 5), z, o, T, zufall())).toHaveLength(5);
  });

  it('automatische Bewertung je Typ, basic = Selbstbewertung', () => {
    expect(bewerteAntwort(k('b'), { typ: 'basic', text: 'x' })).toBeNull();
    const mc = k('m', { typ: 'mc', optionen: ['a', 'b', 'c'], richtig: [0, 2] });
    expect(bewerteAntwort(mc, { typ: 'mc', gewaehlt: [2, 0] })).toBe('richtig');
    expect(bewerteAntwort(mc, { typ: 'mc', gewaehlt: [0] })).toBe('falsch');
    expect(bewerteAntwort(mc, undefined)).toBe('falsch');
    const cl = k('c', { typ: 'cloze', vorne: 'Der {{c1::Magen}} bildet {{c2::Salzsäure::Säure}} und {{c3::Pepsinogen}}.' });
    expect(bewerteAntwort(cl, { typ: 'cloze', luecken: { 0: ' magen', 1: 'Salzsaeure', 2: 'pepsinogen.' } })).toBe('richtig');
    expect(bewerteAntwort(cl, { typ: 'cloze', luecken: { 0: 'Magen', 1: 'Salzsäure', 2: 'Pepsin' } })).toBe('teilweise');
    expect(bewerteAntwort(cl, { typ: 'cloze', luecken: { 0: 'Magen' } })).toBe('falsch');
    expect(gleicheAntwort('', '')).toBe(false);
    const rf = k('r', { typ: 'reihenfolge', elemente: ['A', 'B', 'C', 'D'] });
    expect(bewerteAntwort(rf, { typ: 'reihenfolge', folge: [0, 1, 2, 3] })).toBe('richtig');
    expect(bewerteAntwort(rf, { typ: 'reihenfolge', folge: [0, 1, 3, 2] })).toBe('teilweise');
    expect(bewerteAntwort(rf, { typ: 'reihenfolge', folge: [3, 2, 1, 0] })).toBe('falsch');
    const zu = k('z', { typ: 'zuordnung', paare: [{ element: 'Ileum', gruppe: 'Dünndarm' }, { element: 'Kolon', gruppe: 'Dickdarm' }] });
    expect(bewerteAntwort(zu, { typ: 'zuordnung', gruppen: { 0: 'Dünndarm', 1: 'Dickdarm' } })).toBe('richtig');
    expect(bewerteAntwort(zu, { typ: 'zuordnung', gruppen: { 0: 'Dünndarm', 1: 'Dünndarm' } })).toBe('teilweise');
  });

  it('Auswertung: Punkte, Prozent, Note, Ergebnis je Station', () => {
    const karten = [k('a'), k('b'), k('c', { stationId: 's2' }), k('d', { stationId: 's2' })];
    const pk = werteAus({ titel: 'Probe', begonnenAm: T, zeitlimitMin: 45, karten, ergebnisse: ['richtig', 'teilweise', 'falsch', 'richtig'],
      markiert: [false, true, false, false], schluessel: IHK }, new Date(T.getTime() + 600_000));
    expect(pk).toMatchObject({ punkte: 2.5, maxPunkte: 4, prozent: 62.5, note: 4, zeitlimitMin: 45 });
    expect(pk.fragen[1]).toMatchObject({ markiert: true, punkte: 0.5, stationKey: 'lp/s1' });
    expect(stationsErgebnisse(pk.fragen)).toEqual([
      { stationKey: 'lp/s2', punkte: 1, max: 2, anteil: 0.5 },
      { stationKey: 'lp/s1', punkte: 1.5, max: 2, anteil: 0.75 },
    ]);
  });

  it('Falsche Karten: kein FSRS, sondern Schwäche – bis zweimal in Folge Gut/Leicht; Abgleich über Lernstand', async () => {
    const d = await frischeDb();
    await importiereKartenpaket(beispielPaketText(), d, T);
    const alle = await d.karten.toArray();
    await annehmen(d, alle.map((x) => x.id), T);
    const karten = (await d.karten.toArray()).filter((x) => x.typ === 'basic').slice(0, 3);
    const pk = werteAus({ titel: 'Probe', begonnenAm: T, zeitlimitMin: 45, karten, ergebnisse: ['falsch', 'teilweise', 'richtig'], schluessel: IHK }, T);
    expect(await speichereProbeklausur(d, pk)).toBe(2);
    expect(await d.fsrs.count()).toBe(0);
    expect(await d.lernereignisse.count()).toBe(0);
    const schwach = await d.karten.get(karten[0]!.id);
    expect(schwach).toMatchObject({ schwaeche: true, schwaecheSeit: T.toISOString() });
    expect((await d.karten.get(karten[2]!.id))?.schwaeche).toBeUndefined();

    const a = abfragenFuerKarte(schwach!)[0]!;
    const bew = async (b: 1 | 2 | 3 | 4, min: number) => bewerteAbfrage(d, { abfrage: a, bewertung: b, dauerMs: 1000, geraet: 'A', jetzt: new Date(T.getTime() + min * 60_000) });
    await bew(3, 1);
    await bew(1, 2); // Kette reißt
    await bew(4, 3);
    expect((await d.karten.get(a.karteId))?.schwaeche).toBe(true);
    // Abgleich: das Flag reist im Lernstand mit
    const b = await frischeDb();
    await importiereLernstand(b, (await exportiereLernstand(d, { mitPdfs: false })).bytes);
    expect((await b.karten.get(a.karteId))?.schwaeche).toBe(true);
    expect(await b.probeklausuren.count()).toBe(1);
    await bew(3, 4);
    expect((await d.karten.get(a.karteId))?.schwaeche).toBeUndefined();
    expect(schwaecheUeberwunden({ schwaeche: true, schwaecheSeit: T.toISOString() }, [])).toBe(false);
    // FSRS läuft für normale Bewertungen weiter
    expect((await ladeWarteschlangenEingabe(d, 15, T)).zustaende.has(a.abfrageId)).toBe(true);
  });
});
