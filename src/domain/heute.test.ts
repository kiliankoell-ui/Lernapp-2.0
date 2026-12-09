import type { Karte, Lernpfad } from '../db/typen';
import { bewerte, type Card } from './fsrs';
import { berechneHeute, berechneSerie, wochenSchluessel } from './heute';

// Dezember 2026: Mo 7., Di 8., … So 13.; Vorwoche Mo 30.11. – So 6.12.
const tag = (t: number, std = 12) => new Date(2026, 11, t, std, 0);
const tage = (...s: string[]) => new Set(s);

describe('Serie mit Jokern', () => {
  it('Wochenschlüssel ist der Montag', () => {
    expect(wochenSchluessel('2026-12-13')).toBe('2026-12-07');
    expect(wochenSchluessel('2026-12-07')).toBe('2026-12-07');
    expect(wochenSchluessel('2026-12-06')).toBe('2026-11-30');
  });

  it('zählt zusammenhängende Lerntage; heute ungelernt bricht nicht', () => {
    expect(berechneSerie(tage('2026-12-06', '2026-12-07', '2026-12-08'), tag(8)).tage).toBe(3);
    expect(berechneSerie(tage('2026-12-06', '2026-12-07'), tag(8))).toMatchObject({ tage: 2, heuteGelernt: false });
  });

  it('zwei fehlende Tage pro Woche sind Joker, der dritte bricht', () => {
    // Woche 7.–13.12.: gelernt 7., 10., 13. → 8., 9., 11., 12. fehlen (4) → bricht vor 2 Jokern
    const s1 = berechneSerie(tage('2026-12-07', '2026-12-10', '2026-12-12', '2026-12-13'), tag(13));
    // fehlen: 8., 9., 11. → 11. Joker 1, 9. Joker 2, 8. → Bruch
    expect(s1).toMatchObject({ tage: 3, jokerUebrig: 0 });
    // 8. und 11. fehlen → beide Joker, Serie reicht bis 7.
    const s2 = berechneSerie(tage('2026-12-07', '2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'), tag(13));
    expect(s2).toMatchObject({ tage: 5, jokerUebrig: 0 });
  });

  it('Joker gelten je Kalenderwoche', () => {
    // Vorwoche: 30.11. gelernt, 1.–2.12. fehlen (2 Joker), 3.–6.12. gelernt; diese Woche: 7. fehlt (Joker), 8. gelernt
    const s = berechneSerie(tage('2026-11-30', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-08'), tag(8));
    expect(s).toMatchObject({ tage: 6, jokerUebrig: 1 });
  });

  it('Lerntag beginnt um 4 Uhr: 2 Uhr nachts zählt zum Vortag', () => {
    expect(berechneSerie(tage('2026-12-07'), tag(8, 2))).toMatchObject({ tage: 1, heuteGelernt: true });
  });

  it('Wochenpunkte Mo–So: gelernt, Joker, verpasst, heute, später', () => {
    // Do 10.12.: gelernt Mo 7., Joker Di 8., gelernt Mi 9., heute offen
    const w = berechneSerie(tage('2026-12-07', '2026-12-09'), tag(10)).woche;
    expect(w.map((x) => x.kurz)).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(w.map((x) => x.status)).toEqual(['gelernt', 'joker', 'gelernt', 'heute', 'spaeter', 'spaeter', 'spaeter']);
    // Serie erst ab Mi: Mo/Di vorher sind verpasst, nicht Joker
    expect(berechneSerie(tage('2026-12-09'), tag(10)).woche.slice(0, 3).map((x) => x.status)).toEqual(['verpasst', 'verpasst', 'gelernt']);
    expect(berechneSerie(new Set(), tag(10)).woche.slice(0, 4).map((x) => x.status)).toEqual(['verpasst', 'verpasst', 'verpasst', 'heute']);
  });

  it('ohne Lerntage ist die Serie 0', () => {
    expect(berechneSerie(new Set(), tag(8))).toMatchObject({ tage: 0, jokerUebrig: 2, heuteGelernt: false });
  });
});

describe('Heute-Zahlen (Testdatensatz)', () => {
  const lp: Lernpfad = { id: 'lp', titel: 'LP', schwerpunkte: [], stationen: [{ id: 's', titel: 'S', reihenfolge: 1 }] };
  const karte = (id: string, extra: Partial<Karte> = {}): Karte => ({
    id, lernpfadId: 'lp', stationId: 's', typ: 'basic', vorne: 'v', hinten: 'h', quelle: { dokumentDateiname: 'a.pdf', seiten: [1] },
    herkunft: 'kartenpaket', status: 'geprueft', geaendertAm: '', ...extra,
  });
  const jetzt = tag(8, 10);

  it('fällig, neu, Tagesziel, Prüf-Hinweis und Export-Hinweis', () => {
    const faellig = (due: Date): Card => ({ ...bewerte(undefined, 4, tag(1)), due });
    const karten = [
      karte('f1'), karte('f2'), karte('spaeter'), karte('morgen'),
      ...Array.from({ length: 20 }, (_, i) => karte(`n${i}`)),
      karte('v', { status: 'vorgeschlagen' }), karte('g', { status: 'gemeldet' }), karte('x', { status: 'verworfen' }),
    ];
    const zustaende = new Map<string, Card>([
      ['f1', faellig(tag(7))], ['f2', faellig(tag(8, 9))],
      ['spaeter', faellig(tag(8, 22))],           // heute noch fällig (vor 4 Uhr morgen)
      ['morgen', faellig(tag(9, 5))],             // morgen nach Tagesbeginn
      ['n0', faellig(tag(20))], ['n1', faellig(tag(20))],
    ]);
    const ereignisse = [
      { abfrageId: 'n0', zeitpunkt: tag(8, 8).toISOString(), dauerMs: 60_000 },
      { abfrageId: 'n1', zeitpunkt: tag(8, 9).toISOString(), dauerMs: 90_000 },
      { abfrageId: 'f1', zeitpunkt: tag(1).toISOString(), dauerMs: 30_000 },
    ];
    const z = berechneHeute({ karten, lernpfade: [lp], zustaende, ereignisse, jetzt,
      einstellungen: { tageszielMin: 10, neueProTag: 15 }, letzterExport: tag(2).toISOString() });
    expect(z).toMatchObject({
      faelligHeute: 3,            // f1, f2, spaeter
      neuHeute: 13,               // 15 − 2 heute neu gelernte (n0, n1)
      gelerntMin: 3,              // 150 s ≈ 3 Min.
      zielAnteil: 0.25,
      bewertungenHeute: 2,
      pruefWartend: 2,
      exportHinweis: null,        // Export vor 6 Tagen
    });
    expect(z.serie).toMatchObject({ tage: 1, heuteGelernt: true });
    expect(berechneHeute({ karten, lernpfade: [lp], zustaende, ereignisse, jetzt,
      einstellungen: { tageszielMin: 10, neueProTag: 15 }, letzterExport: tag(1, 9).toISOString() }).exportHinweis).toBe('alt');
    expect(berechneHeute({ karten, lernpfade: [lp], zustaende, ereignisse, jetzt,
      einstellungen: { tageszielMin: 10, neueProTag: 15 } }).exportHinweis).toBe('nie');
    // 200 Lernereignisse seit dem Export (vor 1 Stunde) → erinnern, auch wenn noch keine 7 Tage um sind
    const viele = Array.from({ length: 200 }, (_, i) => ({ abfrageId: `x${i}`, zeitpunkt: new Date(jetzt.getTime() - 1000 * (i + 1)).toISOString(), dauerMs: 1000 }));
    const seit = new Date(jetzt.getTime() - 3600_000).toISOString();
    expect(berechneHeute({ karten, lernpfade: [lp], zustaende, ereignisse: [...ereignisse, ...viele], jetzt,
      einstellungen: { tageszielMin: 10, neueProTag: 15 }, letzterExport: seit }).exportHinweis).toBe('viele');
    expect(berechneHeute({ karten, lernpfade: [lp], zustaende, ereignisse: [...ereignisse, ...viele.slice(1)], jetzt,
      einstellungen: { tageszielMin: 10, neueProTag: 15 }, letzterExport: seit }).exportHinweis).toBe(null);
  });
});
