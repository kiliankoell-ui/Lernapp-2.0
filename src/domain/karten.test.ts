import type { LernDb } from '../db/db';
import type { Karte } from '../db/typen';
import { beispielPaketText, frischeDb } from '../test/hilfen';
import { clozeTokens, entferneLuecke, setzeLuecke } from './cloze';
import { erstelleKarte, filtereKarten, legeStationAn, speichereKarte, stationAendern, zurueckInWarteschlange } from './karten';
import { importiereKartenpaket, uebernehmeKartenpaket, pruefeKartenpaket } from './kartenpaket';
import { falte } from './text';

const T = new Date('2026-12-09T10:00:00Z');

describe('Lücke per Antippen', () => {
  it('zerlegt in Wörter und vorhandene Lücken', () => {
    const t = clozeTokens('Der {{c1::Pylorus}} ist 25–30 cm lang.');
    expect(t.filter((x) => x.art === 'wort').map((x) => x.text)).toEqual(['Der', 'ist', '25–30', 'cm', 'lang']);
    expect(t.find((x) => x.art === 'luecke')).toMatchObject({ text: 'Pylorus', nummer: 1 });
    expect(t.map((x) => (x.art === 'luecke' ? `{{c${x.nummer}::${x.text}}}` : x.text)).join('')).toBe('Der {{c1::Pylorus}} ist 25–30 cm lang.');
  });

  it('macht das angetippte Wort zur nächsten Lücke und löst sie wieder auf', () => {
    let text = 'Der Magenausgang heißt Pylorus.';
    const pylorus = clozeTokens(text).find((x) => x.art === 'wort' && x.text === 'Pylorus')!;
    if (pylorus.art !== 'wort') throw new Error();
    text = setzeLuecke(text, pylorus.start, pylorus.ende);
    expect(text).toBe('Der Magenausgang heißt {{c1::Pylorus}}.');
    const magen = clozeTokens(text).find((x) => x.art === 'wort' && x.text === 'Magenausgang')!;
    if (magen.art !== 'wort') throw new Error();
    text = setzeLuecke(text, magen.start, magen.ende);
    expect(text).toBe('Der {{c2::Magenausgang}} heißt {{c1::Pylorus}}.');
    const l = clozeTokens(text).find((x) => x.art === 'luecke' && x.nummer === 1)!;
    if (l.art !== 'luecke') throw new Error();
    expect(entferneLuecke(text, l.start, l.ende)).toBe('Der {{c2::Magenausgang}} heißt Pylorus.');
  });
});

describe('Eigene Karten und Kartenbrowser', () => {
  let d: LernDb;
  beforeEach(async () => { d = await frischeDb(); await importiereKartenpaket(beispielPaketText(), d, T); });
  afterEach(async () => { await d.delete(); });

  it('von Hand erstellte Karte ist sofort geprüft; „Eigene Karten“ entsteht bei Bedarf', async () => {
    const r = await erstelleKarte(d, { typ: 'basic', vorne: ' Was ist der Pylorus? ', hinten: 'Magenausgang', hinweis: ' ',
      lernpfadId: 'eigene', stationId: 'allgemein', quelle: { dokumentDateiname: 'beispiel-unterlage.pdf', seiten: [12] } }, T);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.karte).toMatchObject({ herkunft: 'hand', status: 'geprueft', vorne: 'Was ist der Pylorus?' });
    expect(r.karte.hinweis).toBeUndefined();
    expect((await d.lernpfade.get('eigene'))!.titel).toBe('Eigene Karten');
    // ohne Unterlage ist die Seitenangabe optional
    const ohne = await erstelleKarte(d, { typ: 'cloze', vorne: 'Der {{c1::Magen}}', lernpfadId: 'eigene', stationId: 'allgemein', quelle: { dokumentDateiname: '', seiten: [] } }, T);
    expect(ohne.ok).toBe(true);
    const falsch = await erstelleKarte(d, { typ: 'cloze', vorne: 'ohne Lücke', lernpfadId: 'eigene', stationId: 'allgemein', quelle: { dokumentDateiname: '', seiten: [] } }, T);
    expect(falsch).toMatchObject({ ok: false, fehler: [expect.stringContaining('Lücke')] });
    const station = await erstelleKarte(d, { typ: 'basic', vorne: 'a', hinten: 'b', lernpfadId: 'gibtsnicht', stationId: 'x', quelle: { dokumentDateiname: '', seiten: [] } }, T);
    expect(station.ok).toBe(false);
  });

  it('Station anlegen, Karte im Editor speichern (bearbeitet, Paket-Re-Import überschreibt nicht)', async () => {
    const sid = (await legeStationAn(d, 'beispiel-gi-pfad', 'Leber'))!;
    expect(sid).toBe('leber');
    const alt = (await d.karten.get('beispiel-gi/k01'))!;
    expect(await speichereKarte(d, alt.id, { ...alt, hinten: 'Ösophagus!', stationId: sid }, T)).toEqual([]);
    const neu = (await d.karten.get(alt.id))!;
    expect(neu).toMatchObject({ hinten: 'Ösophagus!', stationId: 'leber', bearbeitet: true, paketId: 'beispiel-gi', herkunft: 'kartenpaket' });
    const p = pruefeKartenpaket(beispielPaketText());
    if (!p.ok) throw new Error();
    expect((await uebernehmeKartenpaket(p.paket, d, T)).uebersprungen).toBe(12);
  });

  it('filtert nach Station, Typ, Status, Herkunft, Konflikt und Text (umlaut-tolerant)', async () => {
    const karten = await d.karten.toArray();
    expect(filtereKarten(karten, { typ: 'mc' })).toHaveLength(2);
    expect(filtereKarten(karten, { station: 'beispiel-gi-pfad/magen' })).toHaveLength(4);
    expect(filtereKarten(karten, { konflikt: true }).map((k) => k.id)).toEqual(['beispiel-gi/k02']);
    expect(filtereKarten(karten, { suche: 'oesophagus' }).map((k) => k.id)).toEqual(['beispiel-gi/k01']);
    expect(filtereKarten(karten, { suche: 'Dünndarm abschnitte' }).map((k) => k.id)).toEqual(['beispiel-gi/k09', 'beispiel-gi/k10', 'beispiel-gi/k12']);
    expect(filtereKarten(karten, { herkunft: 'hand' })).toHaveLength(0);
    expect(falte('Straße Ösophagus')).toBe('strasse oesophagus');
  });

  it('Sammelaktionen: Station ändern, zurück in die Warteschlange', async () => {
    const ids = ['beispiel-gi/k01', 'beispiel-gi/k02'];
    await d.karten.bulkUpdate(ids.map((id) => ({ key: id, changes: { status: 'geprueft' as const } })));
    await stationAendern(d, ids, 'beispiel-gi-pfad', 'darm', T);
    await zurueckInWarteschlange(d, ids, T);
    const k = (await d.karten.bulkGet(ids)) as Karte[];
    expect(k.map((x) => [x.stationId, x.status, x.bearbeitet])).toEqual([['darm', 'vorgeschlagen', true], ['darm', 'vorgeschlagen', true]]);
  });
});
