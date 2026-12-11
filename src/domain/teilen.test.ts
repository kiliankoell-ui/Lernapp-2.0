import { strFromU8, unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LernDb } from '../db/db';
import { speichereEinstellungen } from '../db/db';
import { frischeDb, beispielPaketText } from '../test/hilfen';
import { ausDatenUrl, speichereBild } from './bilder';
import { erstelleKarte } from './karten';
import { importiereKartenpaket, paketKarteId } from './kartenpaket';
import { speichereKiEinstellungen } from './ki';
import { kartenpaketText, teileKarten, teilPaketId } from './teilen';

const T0 = new Date('2026-12-09T09:00:00Z');
const T1 = new Date('2026-12-10T09:00:00Z');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ohneQuelle = { dokumentDateiname: '', seiten: [] as number[] };

async function textAus(bytes: Uint8Array): Promise<string> {
  const r = kartenpaketText(bytes);
  if (!r.ok) throw new Error(r.fehler);
  return r.text;
}

describe('Lerngruppe: Karten als Paket teilen (M21)', () => {
  let a: LernDb;
  let b: LernDb;
  beforeEach(async () => { a = await frischeDb(); b = await frischeDb(); });
  afterEach(async () => { await a.delete(); await b.delete(); });

  it('Paket A → B: Karten in der Warteschlange mit Autor, kein Lernstand, keine Flags, keine Aufnahmen', async () => {
    await speichereEinstellungen({ geraeteName: 'iPad Anna' }, a);
    await speichereKiEinstellungen(a, { an: true, schluessel: 'sk-ant-GEHEIMER-SCHLUESSEL' });
    const k1 = await erstelleKarte(a, { typ: 'basic', vorne: 'Erfundene Frage A', hinten: 'Antwort A', lernpfadId: 'eigene', stationId: 'allgemein', quelle: ohneQuelle }, T0);
    const k2 = await erstelleKarte(a, { typ: 'cloze', vorne: 'Ein {{c1::Lückenwort}} hier', lernpfadId: 'eigene', stationId: 'allgemein',
      quelle: { dokumentDateiname: 'erfundene-unterlage.pdf', seiten: [3] } }, T0);
    if (!k1.ok || !k2.ok) throw new Error('Karte fehlt');
    await a.karten.update(k1.karte.id, { schwaeche: true, schwaecheSeit: T0.toISOString() });
    await a.lernereignisse.add({ id: 'e1', karteId: k1.karte.id, abfrageId: k1.karte.id, zeitpunkt: T0.toISOString(), bewertung: 3, dauerMs: 1000, geraet: 'iPad Anna' });
    await a.aufnahmen.put({ id: 'a1', simulationId: 's1', bezug: k1.karte.id, daten: new TextEncoder().encode('GEHEIME-AUFNAHME').buffer as ArrayBuffer,
      mime: 'audio/webm', dauerMs: 1000, erstelltAm: T0.toISOString() });

    const r = await teileKarten(a, { karteIds: [k1.karte.id, k2.karte.id], titel: 'Meine Lernkarten', jetzt: T0 });
    expect(r).not.toBeNull();
    expect(r!.datei.dateiname).toBe('meine-lernkarten.kartenpaket.json');
    expect(r!.karten).toBe(2);
    const text = await textAus(r!.datei.bytes);
    expect(text).not.toMatch(/schwaeche|lernereignis|GEHEIM|sk-ant|aufnahme|bewertung|status|bearbeitet|herkunft/i);
    const json = JSON.parse(text);
    expect(json.paket.autor).toBe('iPad Anna');
    expect(json.paket.quelle).toEqual({ dokumentDateiname: 'erfundene-unterlage.pdf', seiten: 3 });

    const imp = await importiereKartenpaket(text, b, T0);
    expect(imp).toMatchObject({ ok: true, neu: 2 });
    const karten = await b.karten.toArray();
    expect(karten.every((k) => k.status === 'vorgeschlagen' && k.herkunft === 'kartenpaket' && !k.schwaeche)).toBe(true);
    expect((await b.pakete.get(r!.paketId))?.autor).toBe('iPad Anna');
    expect(await b.lernereignisse.count()).toBe(0);
    expect(await b.aufnahmen.count()).toBe(0);
    // Karte ohne Unterlage bleibt ohne Quelle (nicht der Paket-Dateiname)
    const ohne = karten.find((k) => k.vorne === 'Erfundene Frage A')!;
    expect(ohne.quelle).toEqual(ohneQuelle);
    expect(karten.find((k) => k.typ === 'cloze')!.quelle).toEqual({ dokumentDateiname: 'erfundene-unterlage.pdf', seiten: [3] });
  });

  it('Erneutes Teilen: gleiche Paket- und Karten-IDs; bearbeitete Karten bleiben beim Empfänger unangetastet', async () => {
    const k1 = await erstelleKarte(a, { typ: 'basic', vorne: 'F1', hinten: 'A1', lernpfadId: 'eigene', stationId: 'allgemein', quelle: ohneQuelle }, T0);
    const k2 = await erstelleKarte(a, { typ: 'basic', vorne: 'F2', hinten: 'A2', lernpfadId: 'eigene', stationId: 'allgemein', quelle: ohneQuelle }, T0);
    if (!k1.ok || !k2.ok) throw new Error('Karte fehlt');
    const ids = [k1.karte.id, k2.karte.id];
    const erst = await teileKarten(a, { karteIds: ids, titel: 'Gruppe', autor: 'Anna', jetzt: T0 });
    await importiereKartenpaket(await textAus(erst!.datei.bytes), b, T0);
    expect(await teilPaketId(a, ' gruppe ')).toBe(erst!.paketId);

    // B bearbeitet F1, A ändert beide Antworten und teilt erneut
    await b.karten.update(paketKarteId(erst!.paketId, k1.karte.id), { hinten: 'B ändert', bearbeitet: true });
    await a.karten.update(k1.karte.id, { hinten: 'A1 neu' });
    await a.karten.update(k2.karte.id, { hinten: 'A2 neu' });
    const zweit = await teileKarten(a, { karteIds: ids, titel: 'Gruppe', autor: 'Anna', jetzt: T1 });
    expect(zweit!.paketId).toBe(erst!.paketId);
    const imp = await importiereKartenpaket(await textAus(zweit!.datei.bytes), b, T1);
    expect(imp).toMatchObject({ ok: true, neu: 0, aktualisiert: 1, uebersprungen: 1 });
    expect((await b.karten.get(paketKarteId(erst!.paketId, k1.karte.id)))!.hinten).toBe('B ändert');
    expect((await b.karten.get(paketKarteId(erst!.paketId, k2.karte.id)))!.hinten).toBe('A2 neu');
    // anderer Titel = anderes Paket
    expect(await teilPaketId(a, 'Andere Gruppe')).not.toBe(erst!.paketId);
  });

  it('Mit Bildern ZIP; ganzer Lernpfad aus einem Paket; ungeeignete Karten fallen heraus', async () => {
    const bild = await speichereBild(a, { ...ausDatenUrl(PNG)!, breite: 1, hoehe: 1 }, T0);
    const bk = await erstelleKarte(a, { typ: 'bildverdecken', vorne: 'Was ist verdeckt?', bildId: bild.id, lernpfadId: 'eigene', stationId: 'allgemein',
      verdeckungen: [{ id: 'o1', x: 0.1, y: 0.1, b: 0.2, h: 0.2 }], modus: 'eins', quelle: ohneQuelle }, T0);
    if (!bk.ok) throw new Error(bk.fehler.join());
    await importiereKartenpaket(beispielPaketText(), a, T0);
    const lp = (await a.lernpfade.toArray()).find((l) => l.id !== 'eigene')!;
    const lpKarten = await a.karten.where('lernpfadId').equals(lp.id).toArray();
    // eine Fragen-Karte ohne Antwort kann nicht geteilt werden
    const leer = await erstelleKarte(a, { typ: 'basic', vorne: 'Frage ohne Antwort', hinten: '', lernpfadId: 'eigene', stationId: 'allgemein', quelle: ohneQuelle }, T0,
      { herkunft: 'regel', status: 'vorgeschlagen' });

    const ids = [bk.karte.id, ...lpKarten.map((k) => k.id), ...(leer.ok ? [leer.karte.id] : [])];
    const r = await teileKarten(a, { karteIds: ids, titel: lp.titel, autor: 'Anna', jetzt: T0 });
    expect(r!.datei.mime).toBe('application/zip');
    expect(Object.keys(unzipSync(r!.datei.bytes))).toEqual([`${r!.datei.dateiname.replace(/\.zip$/, '')}.json`]);
    expect(r!.karten).toBe(lpKarten.length + 1);
    expect(r!.ausgelassen).toBe(leer.ok ? 1 : 0);
    const json = JSON.parse(strFromU8(unzipSync(r!.datei.bytes)[r!.datei.dateiname.replace(/\.zip$/, '.json')]!));
    // Karten aus zwei Lernpfaden → Stationsnamen mit Lernpfad
    expect(json.lernpfad.stationen.some((s: { titel: string }) => s.titel.startsWith(`${lp.titel} › `))).toBe(true);

    const imp = await importiereKartenpaket(await textAus(r!.datei.bytes), b, T0);
    expect(imp).toMatchObject({ ok: true, neu: lpKarten.length + 1 });
    const bildKarte = (await b.karten.toArray()).find((k) => k.typ === 'bildverdecken')!;
    expect(await b.bilder.get(bildKarte.bildId!)).toBeTruthy();
  });

  it('Lernkarte mit Bild wird als ZIP geteilt und kommt mit Bild an (2026-12-11)', async () => {
    const bild = await speichereBild(a, { ...ausDatenUrl(PNG)!, breite: 1, hoehe: 1 }, T0);
    const k = await erstelleKarte(a, { typ: 'basic', vorne: 'Was zeigt das Bild?', hinten: 'Testdrüse', bildId: bild.id, lernpfadId: 'eigene', stationId: 'allgemein', quelle: ohneQuelle }, T0);
    if (!k.ok) throw new Error(k.fehler.join());
    const r = await teileKarten(a, { karteIds: [k.karte.id], titel: 'Mit Bild', autor: 'Anna', jetzt: T0 });
    expect(r!.datei.mime).toBe('application/zip');
    expect(await importiereKartenpaket(await textAus(r!.datei.bytes), b, T0)).toMatchObject({ ok: true, neu: 1 });
    const an = (await b.karten.toArray())[0]!;
    expect(an).toMatchObject({ typ: 'basic', bildId: expect.stringContaining('/bild/') });
    expect(an.bildHinten).toBeUndefined();
    expect(await b.bilder.get(an.bildId!)).toBeTruthy();
  });

  it('kaputte ZIP / ZIP ohne Paket: verständliche Meldung', () => {
    expect(kartenpaketText(new Uint8Array([0x50, 0x4b, 1, 2]))).toEqual({ ok: false, fehler: 'Die ZIP-Datei ist beschädigt.' });
  });
});
