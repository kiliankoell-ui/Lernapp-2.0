import { describe, expect, it } from 'vitest';
import { ladeEinstellungen, speichereEinstellungen } from '../db/db';
import type { Karte, Pruefung } from '../db/typen';
import { beispielPaketText, frischeDb } from '../test/hilfen';
import { abfragenFuerKarte } from './abfragen';
import { berechneHeute } from './heute';
import { importiereKartenpaket } from './kartenpaket';
import { baueWarteschlange, bewerteAbfrage, ladeWarteschlangenEingabe } from './lernen';
import { exportiereLernstand, importiereLernstand } from './lernstand';
import { annehmen } from './pruefen';
import {
  effektiveNeueProTag, erinnerungsIcs, erzeugeIcs, kommende, lernplan, loeschePruefung, naechstePruefung, ohneErgebnis, plusTage, speicherePruefung,
  stoffBereit, tageBis, uebernehmePlan,
} from './pruefungen';

// Mittwoch, 9. Dezember 2026, 10:00 Ortszeit (Lerntag 2026-12-09)
const JETZT = new Date(2026, 11, 9, 10, 0);
const DARM = 'beispiel-gi-pfad/darm';

const p = (teil: Partial<Pruefung>): Pruefung => ({
  id: crypto.randomUUID(), titel: 'Klausur', art: 'schulklausur', datum: '2026-12-20', stationIds: [], geaendertAm: JETZT.toISOString(), ...teil,
});

async function mitPaket() {
  const d = await frischeDb();
  await importiereKartenpaket(beispielPaketText(), d, JETZT);
  await annehmen(d, (await d.karten.toArray()).map((k) => k.id), JETZT);
  return d;
}

describe('Prüfungskalender (M11)', () => {
  it('Countdown in Kalendertagen ab dem Lerntag (vor 4 Uhr zählt der Vortag)', () => {
    expect(tageBis('2026-12-09', JETZT)).toBe(0);
    expect(tageBis('2026-12-20', JETZT)).toBe(11);
    expect(tageBis('2026-12-08', JETZT)).toBe(-1);
    expect(tageBis('2026-12-10', new Date(2026, 11, 10, 3, 0))).toBe(1); // 3 Uhr nachts gehört noch zum 9.
    expect(tageBis('2027-03-28', new Date(2027, 2, 27, 12))).toBe(1); // Sommerzeit-Umstellung
    expect(plusTage('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('nächste Prüfung gewinnt, gelöschte und vergangene zählen nicht; vergangene ohne Ergebnis werden angemahnt', () => {
    const liste = [
      p({ titel: 'Später', datum: '2027-01-10' }),
      p({ titel: 'Bald', datum: '2026-12-15' }),
      p({ titel: 'Gelöscht', datum: '2026-12-10', geloescht: true }),
      p({ titel: 'Vorbei', datum: '2026-12-01' }),
      p({ titel: 'Vorbei mit Note', datum: '2026-11-01', ergebnis: '2' }),
    ];
    expect(naechstePruefung(liste, JETZT)?.titel).toBe('Bald');
    expect(kommende(liste, JETZT).map((x) => x.titel)).toEqual(['Bald', 'Später']);
    expect(ohneErgebnis(liste, JETZT).map((x) => x.titel)).toEqual(['Vorbei']);
  });

  it('Stoff bereit und Lernplan-Empfehlung: alle neuen bis 2 Tage vor dem Termin', async () => {
    const d = await mitPaket();
    const karten = await d.karten.toArray();
    const darm = karten.filter((k) => `${k.lernpfadId}/${k.stationId}` === DARM);
    const neuDarm = darm.flatMap((k) => abfragenFuerKarte(k)).length;
    const pr = p({ datum: '2026-12-20', stationIds: [DARM] });
    expect(stoffBereit(pr, karten, new Map(), JETZT)).toBe(0);
    expect(stoffBereit(p({ stationIds: [] }), karten, new Map(), JETZT)).toBeNull();
    // 11 Tage bis zum Termin → heute bis 18.12. = 10 Einführungstage
    const plan = lernplan(pr, karten, new Map(), JETZT);
    expect(plan).toEqual({ neuRest: neuDarm, tage: 10, empfohlen: Math.ceil(neuDarm / 10), bis: '2026-12-18' });
    // Termin übermorgen → nur heute
    expect(lernplan(p({ datum: '2026-12-11', stationIds: [DARM] }), karten, new Map(), JETZT)).toMatchObject({ tage: 1, empfohlen: neuDarm, bis: '2026-12-09' });
    // verworfene Karten zählen nicht
    const ohneEine: Karte[] = karten.map((k) => (k.id === darm[0]!.id ? { ...k, status: 'verworfen' as const } : k));
    expect(lernplan(pr, ohneEine, new Map(), JETZT).neuRest).toBe(neuDarm - abfragenFuerKarte(darm[0]!).length);
  });

  it('„übernehmen“ setzt das Tageskontingent bis zum letzten Einführungstag; Löschen hebt es auf', async () => {
    const d = await mitPaket();
    const r = await speicherePruefung(d, { titel: '  Darm-Test ', art: 'schulklausur', datum: '2026-12-11', stationIds: [DARM, DARM], ort: ' ' }, JETZT);
    if (!r.ok) throw new Error(r.fehler.join());
    expect(r.pruefung).toMatchObject({ titel: 'Darm-Test', stationIds: [DARM] });
    expect(r.pruefung.ort).toBeUndefined();
    const plan = lernplan(r.pruefung, await d.karten.toArray(), new Map(), JETZT);
    await uebernehmePlan(d, r.pruefung, plan);
    const e = await ladeEinstellungen(d);
    expect(e.neuePlan).toEqual({ wert: plan.empfohlen, bis: '2026-12-09', pruefungId: r.pruefung.id });
    expect(effektiveNeueProTag({ ...e, neueProTag: 2 }, JETZT)).toBe(plan.empfohlen);
    expect(effektiveNeueProTag({ ...e, neueProTag: 2 }, new Date(2026, 11, 10, 10))).toBe(2); // Plan abgelaufen
    await loeschePruefung(d, r.pruefung.id, JETZT);
    expect((await ladeEinstellungen(d)).neuePlan).toBeUndefined();
    expect((await d.pruefungen.get(r.pruefung.id))?.geloescht).toBe(true);
  });

  it('Eingaben werden geprüft', async () => {
    const d = await frischeDb();
    const r = await speicherePruefung(d, { titel: '', art: 'schulklausur', datum: '2026-13-01', uhrzeit: '25:00', stationIds: [] }, JETZT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toHaveLength(3);
  });

  it('neue Karten des Prüfungsstoffs kommen zuerst (Warteschlange und Heute)', async () => {
    const d = await mitPaket();
    await speichereEinstellungen({ neueProTag: 3 }, d);
    const ohne = baueWarteschlange(await ladeWarteschlangenEingabe(d, 3, JETZT));
    expect(ohne.neu.every((a) => a.karteId.includes('/k0'))).toBe(true); // Mund zuerst (Stationsreihenfolge)
    await speicherePruefung(d, { titel: 'Darm', art: 'schulklausur', datum: '2026-12-20', stationIds: [DARM] }, JETZT);
    const mit = baueWarteschlange(await ladeWarteschlangenEingabe(d, 3, JETZT));
    const karten = new Map((await d.karten.toArray()).map((k) => [k.id, k]));
    expect(mit.neu.map((a) => karten.get(a.karteId)!.stationId)).toEqual(['darm', 'darm', 'darm']);
    // Heute nutzt den übernommenen Plan
    const heute = berechneHeute({
      karten: [...karten.values()], lernpfade: await d.lernpfade.toArray(), zustaende: new Map(), ereignisse: [],
      einstellungen: { tageszielMin: 10, neueProTag: 3, neuePlan: { wert: 7, bis: '2026-12-18', pruefungId: 'x' } }, jetzt: JETZT,
      pruefungen: await d.pruefungen.toArray(),
    });
    expect(heute.neuHeute).toBe(7);
  });

  it('Stoff bereit steigt mit sicheren Karten', async () => {
    const d = await mitPaket();
    const pr = p({ stationIds: [DARM] });
    const karten = await d.karten.toArray();
    const darm = karten.filter((k) => k.stationId === 'darm');
    let t = new Date(JETZT);
    for (const a of darm.flatMap((k) => abfragenFuerKarte(k))) {
      for (let i = 0; i < 4; i++) {
        await bewerteAbfrage(d, { abfrage: a, bewertung: 4, dauerMs: 1000, geraet: 'A', jetzt: t });
        t = new Date(t.getTime() + 40 * 86_400_000);
      }
    }
    const { zustaende } = await ladeWarteschlangenEingabe(d, 15, t);
    expect(stoffBereit(pr, karten, zustaende, t)).toBe(1);
  });

  it('.ics: ganztägig und mit Uhrzeit, Sonderzeichen maskiert, lange Zeilen gefaltet', () => {
    const ics = erzeugeIcs([
      p({ id: 'a', titel: 'Klausur GI; Teil 1, Anatomie', datum: '2026-12-20', ort: 'Raum 3', notiz: 'Taschenrechner\nmitbringen' }),
      p({ id: 'b', titel: 'Staatliche Prüfung schriftlich – Verdauungstrakt und Ernährung mit sehr langem Titel', art: 'staatlich_schriftlich', datum: '2027-05-04', uhrzeit: '08:30' }),
      p({ id: 'c', titel: 'gelöscht', geloescht: true }),
    ], JETZT);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221');
    expect(ics).toContain('SUMMARY:Klausur GI\\; Teil 1\\, Anatomie');
    expect(ics).toContain('DESCRIPTION:Schulklausur\\nTaschenrechner\\nmitbringen');
    expect(ics).toContain('DTSTART:20270504T083000\r\nDURATION:PT2H');
    expect(ics).toContain('UID:a@ota-lernapp');
    expect(ics).toContain('TRIGGER:-P1D');
    const enc = new TextEncoder();
    for (const zeile of ics.split('\r\n')) expect(enc.encode(zeile).length).toBeLessThanOrEqual(75);
    // Entfaltet ergibt sich der Titel wieder
    expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:Staatliche Prüfung schriftlich – Verdauungstrakt und Ernährung mit sehr langem Titel');
  });

  it('Lernstand: Prüfungen werden abgeglichen, jüngere Änderung (auch Löschen) gewinnt', async () => {
    const a = await frischeDb();
    const b = await frischeDb();
    const r = await speicherePruefung(a, { titel: 'Klausur', art: 'schulklausur', datum: '2026-12-20', stationIds: [] }, JETZT);
    if (!r.ok) throw new Error();
    await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false })).bytes);
    expect((await b.pruefungen.toArray()).map((x) => x.titel)).toEqual(['Klausur']);
    const spaeter = new Date(JETZT.getTime() + 60_000);
    await speicherePruefung(b, { ...r.pruefung, ergebnis: '2' }, spaeter);
    await loeschePruefung(a, r.pruefung.id, new Date(JETZT.getTime() + 120_000));
    await importiereLernstand(a, (await exportiereLernstand(b, { mitPdfs: false })).bytes);
    expect((await a.pruefungen.get(r.pruefung.id))?.geloescht).toBe(true); // Löschen war jünger
    await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false })).bytes);
    expect((await b.pruefungen.get(r.pruefung.id))?.geloescht).toBe(true);
  });
});

describe('Lern-Erinnerung (.ics)', () => {
  it('wiederkehrender Termin ab heute mit Alarm zum Beginn', () => {
    const ics = erinnerungsIcs({ uhrzeit: '18:30', werktags: false, minuten: 10, appUrl: 'https://example.org/app/' }, new Date(2026, 11, 11, 2));
    const z = ics.split('\r\n');
    expect(z).toContain('DTSTART:20261211T183000');
    expect(z).toContain('DURATION:PT10M');
    expect(z).toContain('RRULE:FREQ=DAILY');
    expect(z).toContain('TRIGGER:PT0M');
    expect(z).toContain('UID:lernerinnerung@ota-lernapp');
    expect(z).toContain('URL:https://example.org/app/');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    const w = erinnerungsIcs({ uhrzeit: '07:05', werktags: true, minuten: 15 }, new Date(2026, 11, 11, 12));
    expect(w).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
    expect(w).not.toContain('URL:');
    expect(() => erinnerungsIcs({ uhrzeit: '25:00', werktags: false, minuten: 10 }, new Date())).toThrow();
  });
});
