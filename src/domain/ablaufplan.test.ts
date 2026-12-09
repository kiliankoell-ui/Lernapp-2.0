import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Ablaufplan, AblaufplanAbschnitt } from '../db/typen';
import { frischeDb } from '../test/hilfen';
import {
  ablaufplanGeuebt, erzeugeReihenfolgeKarten, leereVorlage, loescheAblaufplan, neuerAblaufplan, PRAKTISCH_LERNPFAD, speichereAblaufplan,
  vergleicheMitMuster, verschiebeZeile,
} from './ablaufplan';
import { waehleFaelle } from './fall';
import { importiereKartenpaket } from './kartenpaket';
import { exportiereLernstand, importiereLernstand } from './lernstand';
import { annehmen } from './pruefen';

const T0 = new Date('2026-12-09T09:00:00Z');
const zeilen = (...t: string[]) => t.map((text, i) => ({ id: `z${i}`, text }));

function muster(): Ablaufplan {
  const p = neuerAblaufplan('ablaufplan', T0, 'm1');
  p.muster = true;
  p.titel = 'Muster Beispiel-Eingriff';
  p.eingriff = 'Erfundener Eingriff';
  p.abschnitte[0]!.zeilen = zeilen('Saal vorbereiten', 'Geräte prüfen', 'Instrumente richten');
  p.abschnitte[1]!.zeilen = zeilen('Hautschnitt', 'Präparation', 'Zählkontrolle');
  return p;
}

describe('Ablaufplan (M20)', () => {
  it('Vorlage: Abschnitte prä-, intra-, postoperativ, Hygiene, Risiken; Fallvorstellung mit Gliederung', () => {
    expect(neuerAblaufplan('ablaufplan', T0).abschnitte.map((a) => a.titel))
      .toEqual(['Präoperativ', 'Intraoperativ', 'Postoperativ', 'Hygiene', 'Risiken und Gegenmaßnahmen']);
    expect(neuerAblaufplan('fallvorstellung', T0).abschnitte.map((a) => a.titel))
      .toEqual(['Patient (fiktiv)', 'Eingriff', 'Indikation', 'Lagerung', 'Besonderheiten', 'Eigene Rolle', 'Hygiene', 'Risiken']);
    expect(leereVorlage(muster()).every((a) => a.zeilen.length === 0)).toBe(true);
  });

  it('Zeilen verschieben (ziehen/Pfeile) innerhalb eines Abschnitts', () => {
    const p = verschiebeZeile(muster(), 'praeop', 2, 0);
    expect(p.abschnitte[0]!.zeilen.map((z) => z.text)).toEqual(['Instrumente richten', 'Saal vorbereiten', 'Geräte prüfen']);
    expect(verschiebeZeile(p, 'praeop', 0, 99).abschnitte[0]!.zeilen.at(-1)!.text).toBe('Instrumente richten');
    expect(muster().abschnitte[0]!.zeilen[0]!.text).toBe('Saal vorbereiten'); // rein
  });

  it('Vergleich mit dem Muster: normalisiert, fehlend und überzählig je Abschnitt', () => {
    const versuch: AblaufplanAbschnitt[] = leereVorlage(muster());
    versuch[0]!.zeilen = zeilen('saal vorbereiten.', 'Geraete pruefen', 'Kaffee kochen');
    versuch[1]!.zeilen = zeilen('Hautschnitt');
    const { vergleich, anteil } = vergleicheMitMuster(muster(), versuch);
    expect(vergleich[0]).toEqual({ abschnitt: 'Präoperativ', fehlend: ['Instrumente richten'], ueberzaehlig: ['Kaffee kochen'], treffer: 2, muster: 3 });
    expect(vergleich[1]!.fehlend).toEqual(['Präparation', 'Zählkontrolle']);
    expect(vergleich[2]).toMatchObject({ treffer: 0, muster: 0, fehlend: [], ueberzaehlig: [] });
    expect(anteil).toBeCloseTo(3 / 6);
  });

  it('Reihenfolge üben: eine Karte je Abschnitt (≥ 2 Zeilen) in der Warteschlange, ohne Doppelungen', async () => {
    const d = await frischeDb();
    const b1 = await erzeugeReihenfolgeKarten(d, muster(), T0);
    expect(b1).toEqual({ neu: 2, aktualisiert: 0, unveraendert: 0 });
    const k = await d.karten.get('ablauf/m1/praeop');
    expect(k).toMatchObject({ typ: 'reihenfolge', status: 'vorgeschlagen', elemente: ['Saal vorbereiten', 'Geräte prüfen', 'Instrumente richten'],
      lernpfadId: PRAKTISCH_LERNPFAD.id });
    expect(k!.vorne).toContain('Präoperativ');
    expect(await erzeugeReihenfolgeKarten(d, muster(), T0)).toEqual({ neu: 0, aktualisiert: 0, unveraendert: 2 });
    const geaendert = verschiebeZeile(muster(), 'praeop', 0, 2);
    expect(await erzeugeReihenfolgeKarten(d, geaendert, T0)).toEqual({ neu: 0, aktualisiert: 1, unveraendert: 1 });
    expect((await d.lernpfade.get(PRAKTISCH_LERNPFAD.id))!.stationen.map((s) => s.titel)).toEqual(['Muster Beispiel-Eingriff']);
  });

  it('Lernstand: Ablaufpläne reisen mit (jüngeres geaendertAm gewinnt, Löschmarkierung auch)', async () => {
    const a = await frischeDb();
    await speichereAblaufplan(a, { ...muster(), abschnitte: muster().abschnitte.map((x) => ({ ...x, zeilen: [...x.zeilen, { id: 'leer', text: '  ' }] })) }, T0);
    expect((await a.ablaufplaene.get('m1'))!.abschnitte[0]!.zeilen).toHaveLength(3); // leere Zeilen fallen weg
    const b = await frischeDb();
    const bericht = await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false, jetzt: T0 })).bytes);
    if (!bericht.ok) throw new Error(bericht.fehler.join());
    expect(bericht.arten.find((x) => x.art === 'Ablaufpläne')).toMatchObject({ neu: 1 });
    await loescheAblaufplan(a, 'm1', new Date(T0.getTime() + 1000));
    await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false, jetzt: T0 })).bytes);
    expect((await b.ablaufplaene.get('m1'))!.geloescht).toBe(true);
    expect(ablaufplanGeuebt([{ art: 'ablaufplan' }, { art: 'muendlich' }, { art: 'ablaufplan' }])).toBe(2);
  });

  it('Reflexion: Fall-Karten mit fallArt aus dem Paket, nur in der Reflexions-Simulation', async () => {
    const d = await frischeDb();
    await importiereKartenpaket(readFileSync(resolve(__dirname, '../../testdaten/reflexion.kartenpaket.json'), 'utf8'), d, T0);
    const ids = (await d.karten.toArray()).map((k) => k.id);
    await annehmen(d, ids);
    const karten = await d.karten.toArray();
    expect(karten.every((k) => k.fallArt === 'reflexion')).toBe(true);
    const lp = await d.lernpfade.toArray();
    expect(waehleFaelle(karten, lp, [], 5, () => 0.5)).toHaveLength(0);
    expect(waehleFaelle(karten, lp, [], 5, () => 0.5, 'reflexion')).toHaveLength(3);
  });
});
