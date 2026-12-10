import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { speichereEinstellungen, type LernDb } from '../db/db';
import { beispielPaketText, frischeDb } from '../test/hilfen';
import { importierePdf } from './dokumente';
import { normalisiereCard, spieleAb } from './fsrs';
import { importiereKartenpaket } from './kartenpaket';
import { bewerteAbfrage, ladeWarteschlangenEingabe, naechsteAbfrage } from './lernen';
import { allesLoeschen, exportiereLernstand, importiereLernstand, lernstandDateiname } from './lernstand';
import { annehmen, bearbeiten } from './pruefen';

const T0 = new Date('2026-12-08T10:00:00Z');

async function lerne(d: LernDb, anzahl: number, geraet: string, start: Date): Promise<Date> {
  let t = start;
  for (let i = 0; i < anzahl; i++) {
    const a = naechsteAbfrage(await ladeWarteschlangenEingabe(d, 15, t));
    if (!a) throw new Error('nichts zu lernen');
    await bewerteAbfrage(d, { abfrage: a, bewertung: (i % 4 + 1) as 1 | 2 | 3 | 4, dauerMs: 5000, geraet, jetzt: t });
    t = new Date(t.getTime() + 61_000);
  }
  return t;
}

/** Inhalt aller Tabellen (ohne PDF-Bytes) – zum Vergleichen. */
async function abbild(d: LernDb) {
  const [karten, ereignisse, fsrs, lernpfade, konflikte, pakete, dokumente] = await Promise.all([
    d.karten.orderBy('id').toArray(), d.lernereignisse.orderBy('id').toArray(), d.fsrs.orderBy('abfrageId').toArray(),
    d.lernpfade.toArray(), d.konflikte.toArray(), d.pakete.toArray(),
    d.dokumente.toArray().then((x) => x.map(({ daten: _d, ...m }) => m)),
  ]);
  return { karten, ereignisse, fsrs, lernpfade, konflikte, pakete, dokumente };
}

describe('Lernstand-Abgleich (Abnahmekriterium 6)', () => {
  let a: LernDb;
  let b: LernDb;
  beforeEach(async () => {
    a = await frischeDb(); b = await frischeDb();
    await speichereEinstellungen({ geraeteName: 'Surface Pro' }, a);
    await speichereEinstellungen({ geraeteName: 'iPad', neueProTag: 7 }, b);
  });
  afterEach(async () => { await a.delete(); await b.delete(); });

  it('A → B → A: keine verlorenen, keine doppelten Ereignisse; zweiter Import ändert nichts', async () => {
    await importiereKartenpaket(beispielPaketText(), a, T0);
    await annehmen(a, (await a.karten.toArray()).map((k) => k.id), T0);
    let t = await lerne(a, 4, 'Surface Pro', T0);

    const exportA = await exportiereLernstand(a, { mitPdfs: false, jetzt: t });
    expect(exportA.dateiname).toMatch(/^lernstand-surface-pro-2026-12-08-\d{4}\.json$/);
    const r1 = await importiereLernstand(b, exportA.bytes);
    expect(r1).toMatchObject({ ok: true, ereignisseNeu: 4, kartenNeu: 12 });
    expect((await b.meta.get('einstellungen'))?.wert).toMatchObject({ geraeteName: 'iPad', neueProTag: 7 }); // lokal bleibt

    // B lernt weiter und bearbeitet eine Karte
    t = await lerne(b, 3, 'iPad', new Date(t.getTime() + 3600_000));
    await bearbeiten(b, 'beispiel-gi/k01', { hinten: 'Ösophagus – auf dem iPad korrigiert' }, t);
    const exportB = await exportiereLernstand(b, { mitPdfs: false, jetzt: t });

    const r2 = await importiereLernstand(a, exportB.bytes);
    expect(r2).toMatchObject({ ok: true, ereignisseNeu: 3, ereignisseVorhanden: 4, kartenAktualisiert: 1 });
    const ereignisseA = await a.lernereignisse.toArray();
    expect(ereignisseA).toHaveLength(7);
    expect(new Set(ereignisseA.map((e) => e.id)).size).toBe(7);
    expect(ereignisseA.filter((e) => e.geraet === 'iPad')).toHaveLength(3);
    expect((await a.karten.get('beispiel-gi/k01'))?.hinten).toBe('Ösophagus – auf dem iPad korrigiert');

    // FSRS-Zustände = Abspielen aller Ereignisse; beide Geräte gleich
    for (const z of await a.fsrs.toArray()) {
      const alle = ereignisseA.filter((e) => e.abfrageId === z.abfrageId);
      expect(normalisiereCard(z.card)).toEqual(spieleAb(alle));
    }
    expect((await abbild(a)).fsrs).toEqual((await abbild(b)).fsrs);

    // Idempotent
    const vorher = await abbild(a);
    const r3 = await importiereLernstand(a, exportB.bytes);
    expect(r3).toMatchObject({ ok: true, ereignisseNeu: 0, kartenNeu: 0, kartenAktualisiert: 0, neuBerechnet: 0 });
    expect(await abbild(a)).toEqual(vorher);
  });

  it('ältere Kartenänderung überschreibt keine jüngere', async () => {
    await importiereKartenpaket(beispielPaketText(), a, T0);
    const exportAlt = await exportiereLernstand(a, { mitPdfs: false, jetzt: T0 });
    await bearbeiten(a, 'beispiel-gi/k01', { hinten: 'neuer' }, new Date('2026-12-09T10:00:00Z'));
    const r = await importiereLernstand(a, exportAlt.bytes);
    expect(r).toMatchObject({ ok: true, kartenAktualisiert: 0, kartenUnveraendert: 12 });
    expect((await a.karten.get('beispiel-gi/k01'))?.hinten).toBe('neuer');
  });

  it('mit PDFs als ZIP; PDF kommt auf dem anderen Gerät an', async () => {
    await importiereKartenpaket(beispielPaketText(), a, T0);
    const pdf = readFileSync(resolve(__dirname, '../../testdaten/beispiel-unterlage.pdf'));
    await importierePdf(a, new Blob([pdf]), 'beispiel-unterlage.pdf', async () => 20, T0);
    const exp = await exportiereLernstand(a, { mitPdfs: true, jetzt: T0 });
    expect(exp.dateiname).toMatch(/^lernstand-surface-pro-2026-12-08-\d{4}\.zip$/);
    expect(Object.keys(unzipSync(exp.bytes)).sort()).toEqual(['lernstand.json', expect.stringMatching(/^pdfs\/[0-9a-f]{64}\.pdf$/)]);
    const r = await importiereLernstand(b, exp.bytes);
    expect(r).toMatchObject({ ok: true, dokumenteNeu: 1 });
    const dok = await b.dokumente.where('dateiname').equals('beispiel-unterlage.pdf').first();
    expect(new Uint8Array(dok!.daten)).toEqual(new Uint8Array(pdf));
    expect(await importiereLernstand(b, exp.bytes)).toMatchObject({ dokumenteNeu: 0 });
  });

  it('Zusammenfassung je Art und Warnung bei älterer Datei vom selben Gerät', async () => {
    await importiereKartenpaket(beispielPaketText(), a, T0);
    await annehmen(a, (await a.karten.toArray()).map((k) => k.id), T0);
    const t = await lerne(a, 2, 'Surface Pro', T0);
    const alt = await exportiereLernstand(a, { mitPdfs: false, jetzt: t });
    await bearbeiten(a, 'beispiel-gi/k01', { hinten: 'neu' }, new Date(t.getTime() + 60_000));
    const t2 = await lerne(a, 1, 'Surface Pro', new Date(t.getTime() + 120_000));
    const neu = await exportiereLernstand(a, { mitPdfs: false, jetzt: t2 });

    const r1 = await importiereLernstand(b, alt.bytes);
    if (!r1.ok) throw new Error('Import fehlgeschlagen');
    expect(r1.warnung).toBeUndefined();
    expect(r1.arten.find((x) => x.art === 'Karten')).toEqual({ art: 'Karten', neu: 12, aktualisiert: 0, unveraendert: 0 });
    expect(r1.arten.find((x) => x.art === 'Lernereignisse')).toEqual({ art: 'Lernereignisse', neu: 2, aktualisiert: 0, unveraendert: 0 });
    expect(r1.arten.map((x) => x.art)).toEqual(['Karten', 'Lernereignisse', 'Lernpfade', 'Kartenpakete', 'Glossar', 'Widersprüche']);

    const r2 = await importiereLernstand(b, neu.bytes);
    if (!r2.ok) throw new Error('Import fehlgeschlagen');
    expect(r2.warnung).toBeUndefined();
    expect(r2.arten.find((x) => x.art === 'Karten')).toEqual({ art: 'Karten', neu: 0, aktualisiert: 1, unveraendert: 11 });
    expect(r2.arten.find((x) => x.art === 'Lernereignisse')).toEqual({ art: 'Lernereignisse', neu: 1, aktualisiert: 0, unveraendert: 2 });

    // Die ältere Datei noch einmal: Warnung, aber kein Abbruch und kein Verlust
    const r3 = await importiereLernstand(b, alt.bytes);
    expect(r3).toMatchObject({ ok: true, warnung: expect.stringContaining('älter') });
    expect((await b.karten.get('beispiel-gi/k01'))?.hinten).toBe('neu');
    expect(await b.lernereignisse.count()).toBe(3);
    // Die Merkliste der Importe reist nicht mit
    expect(JSON.stringify(JSON.parse(strFromU8((await exportiereLernstand(b, { mitPdfs: false, jetzt: t2 })).bytes)))).not.toContain('letzteImporte');
  });

  it('merkt sich den letzten Export', async () => {
    await exportiereLernstand(a, { mitPdfs: false, jetzt: T0 });
    expect((await a.meta.get('letzterExport'))?.wert).toBe(T0.toISOString());
  });

  it('weist kaputte und fremde Dateien verständlich ab', async () => {
    expect(await importiereLernstand(a, strToU8('{kaputt'))).toEqual({ ok: false, fehler: [expect.stringContaining('keine gültige JSON-Datei')] });
    expect(await importiereLernstand(a, strToU8(beispielPaketText()))).toEqual({ ok: false, fehler: [expect.stringContaining('Kartenpakete importierst du in der Bibliothek')] });
    const r = await importiereLernstand(a, strToU8(JSON.stringify({ format: 'ota-lernapp-lernstand', version: 1 })));
    expect(r.ok).toBe(false);
    expect(await a.karten.count()).toBe(0);
  });

  it('Dateiname ohne Umlaute und Sonderzeichen', () => {
    expect(lernstandDateiname('Jonas’ iPhone 14', new Date(2026, 11, 8, 7, 5), false)).toBe('lernstand-jonas-iphone-14-2026-12-08-0705.json');
    expect(lernstandDateiname('Küche', new Date(2026, 11, 8, 21, 30), true)).toBe('lernstand-kueche-2026-12-08-2130.zip');
    expect(lernstandDateiname('', new Date(2026, 11, 8), false)).toBe('lernstand-geraet-2026-12-08-0000.json');
  });

  it('Alles löschen leert alle Tabellen', async () => {
    await importiereKartenpaket(beispielPaketText(), a, T0);
    await allesLoeschen(a);
    for (const t of a.tables) expect(await t.count()).toBe(0);
  });
});
