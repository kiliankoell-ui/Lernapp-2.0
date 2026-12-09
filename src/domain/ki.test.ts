import { describe, expect, it, vi } from 'vitest';
import type { LernDb } from '../db/db';
import { frischeDb } from '../test/hilfen';
import { exportiereLernstand } from './lernstand';
import {
  jsonAus, kostenEuro, ladeKiEinstellungen, ladeVerbrauch, MAX_AUSGABE, naechsterMonatserster, pruefeBudget, rufeKi,
  schaetzeKosten, speichereKiEinstellungen, STANDARD_KI, type FetchFn,
} from './ki';
import {
  bewerteAntwort, bewertungAusErgebnis, kiKartenVorschlagen, MAX_SEITEN_JE_AUFRUF, pruefeKiKarten, teileInPakete, waehleTutorQuellen,
  zerlegeBelege,
} from './kifunktionen';
import { speichereSeitentexte } from './seitentexte';
import { ausDemText, kiFaelleVorschlagen, kiPrueferBewertung, kiRueckfrage, pruefeKiFaelle, PRUEFER_SYSTEM } from './kipruefer';
import type { Karte } from '../db/typen';

const JETZT = new Date(2026, 11, 9, 10, 0);
const GEHEIM = 'sk-ant-test-GEHEIMER-SCHLUESSEL-123';

/** Gemockte Messages-API: liefert den Text und eine feste usage. */
function mockApi(text: string | ((body: Record<string, unknown>) => string), usage = { input_tokens: 1000, output_tokens: 500 }) {
  const aufrufe: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
  const fn: FetchFn = async (url, init) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    aufrufe.push({ url, init, body });
    const t = typeof text === 'function' ? text(body) : text;
    return new Response(JSON.stringify({ model: body.model, content: [{ type: 'text', text: t }], stop_reason: 'end_turn', usage }), { status: 200 });
  };
  return { fn, aufrufe };
}

async function kiDb(teil: Partial<typeof STANDARD_KI> = {}): Promise<LernDb> {
  const d = await frischeDb();
  await speichereKiEinstellungen(d, { an: true, schluessel: GEHEIM, ...teil });
  return d;
}

describe('KI: Kostenrechnung und Budget (M14)', () => {
  it('rechnet usage mit der Preistabelle und dem Dollarkurs in Euro um', () => {
    const e = { ...STANDARD_KI, usdZuEur: 0.9 };
    // Haiku 5.5: 0,10 $ / 0,50 $ je 1 Mio.
    expect(kostenEuro({ inputTokens: 1_000_000, outputTokens: 0 }, 'claude-haiku-5-5', e)).toBeCloseTo(0.09);
    expect(kostenEuro({ inputTokens: 2000, outputTokens: 1000 }, 'claude-sonnet-5-5', e)).toBeCloseTo((2000 * 2 + 1000 * 10) / 1e6 * 0.9);
    // Unbekanntes Modell (z. B. Ersatzmodell) → Preis des eingestellten Modells
    expect(kostenEuro({ inputTokens: 1_000_000, outputTokens: 0 }, 'unbekannt', e)).toBeCloseTo(0.09);
    // Schätzung: Zeichen/4 (+25 %) Eingabe + volle maximale Ausgabe
    expect(schaetzeKosten(4000, 1000, 'claude-sonnet-5-5', e)).toBeCloseTo((1250 * 2 + 1000 * 10) / 1e6 * 0.9);
  });

  it('sperrt bei erreichtem Deckel bis zum Monatsersten und verweigert zu teure Aufrufe', () => {
    const e = { ...STANDARD_KI, deckelEuro: 5 };
    expect(pruefeBudget(1, 0.5, e, JETZT)).toEqual({ ok: true, rest: 4 });
    const zuTeuer = pruefeBudget(4.9, 0.2, e, JETZT);
    expect(zuTeuer.ok).toBe(false);
    if (!zuTeuer.ok) expect(zuTeuer.gesperrt).toBe(false);
    const gesperrt = pruefeBudget(5, 0.0001, e, JETZT);
    expect(gesperrt.ok).toBe(false);
    if (!gesperrt.ok) { expect(gesperrt.gesperrt).toBe(true); expect(gesperrt.meldung).toContain('bis zum 1.1.2027'); }
    expect(naechsterMonatserster(new Date(2026, 11, 31, 23, 59))).toEqual(new Date(2027, 0, 1));
    // vorgemerkte laufende Aufrufe zählen mit
    expect(pruefeBudget(4, 0.6, e, JETZT, 0.5).ok).toBe(false);
  });

  it('Monatswechsel: Verbrauch des Vormonats zählt nicht, die Sperre fällt am Ersten', async () => {
    const d = await kiDb();
    await d.kiverbrauch.add({ id: 'a', zeitpunkt: new Date(2026, 10, 30, 23, 0).toISOString(), modell: 'claude-haiku-5-5', inputTokens: 0, outputTokens: 0, euro: 5, zweck: 'test' });
    await d.kiverbrauch.add({ id: 'b', zeitpunkt: new Date(2026, 11, 1, 0, 30).toISOString(), modell: 'claude-haiku-5-5', inputTokens: 0, outputTokens: 0, euro: 1.25, zweck: 'test' });
    expect(await ladeVerbrauch(d, new Date(2026, 10, 30, 23, 30))).toBe(5);
    expect(await ladeVerbrauch(d, JETZT)).toBe(1.25);
    const api = mockApi('ok');
    expect((await rufeKi(d, { zweck: 'test', system: '', nachrichten: [{ role: 'user', content: 'Hallo' }] }, new Date(2026, 10, 30, 23, 30), api.fn)).ok).toBe(false);
    expect((await rufeKi(d, { zweck: 'test', system: '', nachrichten: [{ role: 'user', content: 'Hallo' }] }, JETZT, api.fn)).ok).toBe(true);
    expect(api.aufrufe).toHaveLength(1);
  });

  it('gibt an der Budgetgrenze nie mehr als den Monatsdeckel aus (simulierte Antworten)', async () => {
    // Sonnet: jeder Aufruf schöpft die maximale Ausgabe voll aus und die Eingabe genau wie geschätzt.
    const d = await kiDb({ modell: 'claude-sonnet-5-5', deckelEuro: 0.5 });
    const frage = 'x'.repeat(4000);
    const api = mockApi('Antwort', { input_tokens: 1250, output_tokens: MAX_AUSGABE.erklaeren });
    let erfolgreich = 0;
    for (let i = 0; i < 100; i++) {
      const r = await rufeKi(d, { zweck: 'erklaeren', system: '', nachrichten: [{ role: 'user', content: frage }] }, JETZT, api.fn);
      if (!r.ok) break;
      erfolgreich++;
    }
    const verbrauch = await ladeVerbrauch(d, JETZT);
    expect(erfolgreich).toBeGreaterThan(0);
    expect(verbrauch).toBeLessThanOrEqual(0.5);
    // Danach wird nicht mehr angefragt
    const vorher = api.aufrufe.length;
    expect((await rufeKi(d, { zweck: 'erklaeren', system: '', nachrichten: [{ role: 'user', content: frage }] }, JETZT, api.fn)).ok).toBe(false);
    expect(api.aufrufe.length).toBe(vorher);
  });

  it('parallele Aufrufe reißen den Deckel nicht gemeinsam', async () => {
    const d = await kiDb({ modell: 'claude-sonnet-5-5', deckelEuro: 0.03 });
    const api = mockApi('ok', { input_tokens: 10, output_tokens: MAX_AUSGABE.erklaeren });
    // ein Aufruf kostet höchstens ~0,013 € → nur zwei passen gleichzeitig hinein
    const ergebnisse = await Promise.all([1, 2, 3, 4].map(() =>
      rufeKi(d, { zweck: 'erklaeren', system: '', nachrichten: [{ role: 'user', content: 'Hallo' }] }, JETZT, api.fn)));
    expect(ergebnisse.filter((r) => r.ok).length).toBe(2);
    expect(await ladeVerbrauch(d, JETZT)).toBeLessThanOrEqual(0.03);
  });

  it('ohne Einschalten oder Schlüssel gibt es keinen Netzaufruf', async () => {
    const d = await frischeDb();
    const api = mockApi('x');
    expect((await rufeKi(d, { zweck: 'test', system: '', nachrichten: [{ role: 'user', content: 'Hallo' }] }, JETZT, api.fn)).ok).toBe(false);
    await speichereKiEinstellungen(d, { schluessel: GEHEIM });
    expect((await rufeKi(d, { zweck: 'test', system: '', nachrichten: [{ role: 'user', content: 'Hallo' }] }, JETZT, api.fn)).ok).toBe(false);
    await speichereKiEinstellungen(d, { an: true, schluessel: '  ' });
    expect((await rufeKi(d, { zweck: 'test', system: '', nachrichten: [{ role: 'user', content: 'Hallo' }] }, JETZT, api.fn)).ok).toBe(false);
    expect(api.aufrufe).toHaveLength(0);
  });

  it('sendet die nötigen Kopfzeilen und verbucht die usage in kiverbrauch', async () => {
    const d = await kiDb();
    const api = mockApi('Hallo zurück');
    const r = await rufeKi(d, { zweck: 'erklaeren', system: 'S', nachrichten: [{ role: 'user', content: 'Hallo' }] }, JETZT, api.fn);
    expect(r).toMatchObject({ ok: true, text: 'Hallo zurück' });
    const { url, init, body } = api.aufrufe[0]!;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers).toMatchObject({ 'x-api-key': GEHEIM, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' });
    expect(body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: MAX_AUSGABE.erklaeren, system: 'S' });
    const v = await d.kiverbrauch.toArray();
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ modell: 'claude-haiku-5-5', inputTokens: 1000, outputTokens: 500, zweck: 'erklaeren' });
    expect(v[0]!.euro).toBeCloseTo((1000 * 0.1 + 500 * 0.5) / 1e6 * 0.86);
  });

  it('meldet Fehler verständlich (401, Netz)', async () => {
    const d = await kiDb();
    const r401 = await rufeKi(d, { zweck: 'test', system: '', nachrichten: [{ role: 'user', content: 'x' }] }, JETZT,
      async () => new Response('{"error":{"message":"invalid x-api-key"}}', { status: 401 }));
    expect(r401).toMatchObject({ ok: false, meldung: expect.stringContaining('Schlüssel wurde abgelehnt') });
    const netz = await rufeKi(d, { zweck: 'test', system: '', nachrichten: [{ role: 'user', content: 'x' }] }, JETZT,
      async () => { throw new TypeError('Failed to fetch'); });
    expect(netz).toMatchObject({ ok: false, meldung: expect.stringContaining('Keine Verbindung') });
    expect(await d.kiverbrauch.count()).toBe(0);
  });

  it('der API-Schlüssel steht nie im Lernstand-Export', async () => {
    const d = await kiDb();
    await d.kiverbrauch.add({ id: 'v', zeitpunkt: JETZT.toISOString(), modell: 'claude-haiku-5-5', inputTokens: 1, outputTokens: 1, euro: 0.01, zweck: 'test' });
    const exp = new TextDecoder().decode((await exportiereLernstand(d, { mitPdfs: true, jetzt: JETZT })).bytes);
    expect(exp).toContain('ota-lernapp-lernstand');
    expect(exp).not.toContain(GEHEIM);
    expect(exp).not.toContain('sk-ant');
    expect((await ladeKiEinstellungen(d)).schluessel).toBe(GEHEIM);
  });

  it('Opus-Antwort mit Datumszusatz wird mit dem Opus-Preis verbucht, nicht mit dem Standardmodell', async () => {
    const d = await kiDb();
    const fn: FetchFn = async () => new Response(JSON.stringify({
      model: 'claude-opus-5-5-20261101', content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn',
      usage: { input_tokens: 1_000_000, output_tokens: 0 } }), { status: 200 });
    await speichereKiEinstellungen(d, { deckelEuro: 100 });
    const r = await rufeKi(d, { zweck: 'tutor', system: 's', nachrichten: [{ role: 'user', content: 'x' }], modell: 'claude-opus-5-5' }, JETZT, fn);
    expect(r.ok).toBe(true);
    // Opus 5.5: 4 $ je 1 Mio. Eingabe × 0,86
    expect((await d.kiverbrauch.toArray())[0]!.euro).toBeCloseTo(3.44);
  });

  it('Fehlermeldungen und Verbrauchseinträge enthalten den Schlüssel nicht', async () => {
    const d = await kiDb();
    const fn: FetchFn = async () => new Response(JSON.stringify({ error: { message: 'invalid x-api-key' } }), { status: 401 });
    const r = await rufeKi(d, { zweck: 'test', system: 's', nachrichten: [{ role: 'user', content: 'x' }] }, JETZT, fn);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain(GEHEIM);
    expect(await d.kiverbrauch.count()).toBe(0);
  });

  it('„Alles löschen“ entfernt den Schlüssel, behält aber den Verbrauch dieses Monats (Deckel bleibt wirksam)', async () => {
    const { allesLoeschen } = await import('./lernstand');
    const d = await kiDb();
    await d.kiverbrauch.bulkAdd([
      { id: 'jetzt', zeitpunkt: JETZT.toISOString(), modell: 'claude-haiku-5-5', inputTokens: 1, outputTokens: 1, euro: 5, zweck: 'test' },
      { id: 'alt', zeitpunkt: new Date(2026, 10, 20).toISOString(), modell: 'claude-haiku-5-5', inputTokens: 1, outputTokens: 1, euro: 1, zweck: 'test' },
    ]);
    await allesLoeschen(d, JETZT);
    expect((await ladeKiEinstellungen(d)).schluessel).toBe('');
    expect((await d.kiverbrauch.toArray()).map((v) => v.id)).toEqual(['jetzt']);
    expect(await ladeVerbrauch(d, JETZT)).toBe(5);
  });

  it('jsonAus findet JSON auch in Codeblöcken', () => {
    expect(jsonAus('Hier:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonAus('{"a":[1,2]} danke')).toEqual({ a: [1, 2] });
    expect(jsonAus('kein json')).toBeNull();
  });
});

describe('KI-Funktionen (M14)', () => {
  it('Schema-Prüfung: ungültige Karten werden verworfen', () => {
    const { karten, verworfen } = pruefeKiKarten({
      karten: [
        { typ: 'basic', vorne: 'Was ist X?', hinten: 'Y', seiten: [2] },
        { typ: 'basic', vorne: 'Ohne Seite', hinten: 'Y' },
        { typ: 'basic', vorne: 'Falsche Seite', hinten: 'Y', seiten: [99] },
        { typ: 'cloze', vorne: 'Ohne Lücke', seiten: [2] },
        { typ: 'cloze', vorne: 'Der {{c1::Magen}} speichert.', seiten: [3, 2, 3] },
        { typ: 'mc', vorne: 'Q', optionen: ['a', 'b'], richtig: [5], seiten: [2] },
        { typ: 'zuordnung', vorne: 'Ordne', paare: [{ element: 'a', gruppe: 'g' }, { element: 'b', gruppe: 'g' }], seiten: [2] },
        { typ: 'bildverdecken', vorne: 'nein', seiten: [2] },
        'Unsinn',
      ],
    }, [1, 2, 3]);
    expect(karten.map((k) => k.vorne)).toEqual(['Was ist X?', 'Der {{c1::Magen}} speichert.']);
    expect(karten[1]!.seiten).toEqual([2, 3]);
    expect(verworfen).toBe(7);
    expect(pruefeKiKarten({ nix: 1 }, [1])).toEqual({ karten: [], verworfen: 0 });
  });

  it('teilt abschnittsweise in Pakete zu höchstens 5 Seiten', () => {
    const viel = (n: number) => Array.from({ length: n }, (_, i) => `Zeile ${i}`);
    const seiten = [
      { seite: 1, zeilen: ['Mund'] }, ...[2, 3, 4, 5, 6, 7, 8].map((s) => ({ seite: s, zeilen: viel(4) })),
      { seite: 9, zeilen: ['Magen'] }, { seite: 10, zeilen: viel(4) },
    ];
    const pakete = teileInPakete(seiten);
    expect(pakete.map((p) => p.seiten.map((s) => s.seite))).toEqual([[1, 2, 3, 4, 5], [6, 7, 8], [9, 10]]);
    expect(pakete.every((p) => p.seiten.length <= MAX_SEITEN_JE_AUFRUF)).toBe(true);
    expect(pakete.map((p) => p.titel)).toEqual(['Mund', 'Mund', 'Magen']);
  });

  it('Karten vorschlagen: herkunft ki, vorgeschlagen, jede Seite nur einmal (außer erzwungen)', async () => {
    const d = await kiDb();
    await d.dokumente.add({ id: 'dok', titel: 'Testfolien', dateiname: 'test.pdf', seiten: 7, sha256: 'x', daten: new ArrayBuffer(0), importiertAm: JETZT.toISOString(), herkunft: 'eigen' });
    await speichereSeitentexte(d, 'dok', [
      ['Magen'], ['Der Magen speichert Nahrung.', 'Er bildet Salzsäure.', 'Pepsin spaltet Eiweiß.'],
      ['Die Magenwand hat drei Muskelschichten.', 'Längs', 'Ring', 'Schräg'], ['a', 'b', 'c'], ['d', 'e', 'f'], ['g', 'h', 'i'], ['j', 'k', 'l'],
    ]);
    const api = mockApi((body) => {
      const inhalt = String((body.messages as { content: string }[])[0]!.content);
      const ersteSeite = Number(/=== Seite (\d+) ===/.exec(inhalt)![1]);
      return JSON.stringify({ karten: [
        { typ: 'basic', vorne: `Frage zu Seite ${ersteSeite}`, hinten: 'Antwort', seiten: [ersteSeite] },
        { typ: 'basic', vorne: 'kaputt', seiten: [ersteSeite] },
      ] });
    });
    const b = await kiKartenVorschlagen(d, { id: 'dok', titel: 'Testfolien', dateiname: 'test.pdf' }, { von: 1, bis: 7 }, JETZT, api.fn);
    expect(b).toMatchObject({ neu: 2, verworfen: 2, aufrufe: 2, seiten: [1, 2, 3, 4, 5, 6, 7] });
    expect(api.aufrufe.every((a) => (String((a.body.messages as { content: string }[])[0]!.content).match(/=== Seite/g) ?? []).length <= 5)).toBe(true);
    const karten = await d.karten.toArray();
    expect(karten.every((k) => k.herkunft === 'ki' && k.status === 'vorgeschlagen')).toBe(true);
    expect(karten[0]!.quelle.dokumentDateiname).toBe('test.pdf');
    expect((await d.lernpfade.get('regel/dok'))!.stationen.map((s) => s.titel)).toEqual(['Magen']);

    // zweiter Lauf: alle Seiten schon ausgewertet → kein Aufruf
    const zweiter = await kiKartenVorschlagen(d, { id: 'dok', titel: 'Testfolien', dateiname: 'test.pdf' }, { von: 1, bis: 7 }, JETZT, api.fn);
    expect(zweiter).toMatchObject({ aufrufe: 0, neu: 0, uebersprungen: [1, 2, 3, 4, 5, 6, 7] });
    // erzwungen: wieder ausgewertet, aber gleiche Karten werden nicht doppelt angelegt
    const erzwungen = await kiKartenVorschlagen(d, { id: 'dok', titel: 'Testfolien', dateiname: 'test.pdf' }, { von: 2, bis: 3, erzwingen: true }, JETZT, api.fn);
    expect(erzwungen).toMatchObject({ aufrufe: 1, neu: 1, vorhanden: 0 });
    expect(await d.karten.count()).toBe(3);
  });

  it('Karten vorschlagen bricht bei erreichtem Budget ab und meldet es', async () => {
    const d = await kiDb({ deckelEuro: 0.001 });
    await d.dokumente.add({ id: 'dok', titel: 'T', dateiname: 't.pdf', seiten: 1, sha256: 'x', daten: new ArrayBuffer(0), importiertAm: JETZT.toISOString(), herkunft: 'eigen' });
    await speichereSeitentexte(d, 'dok', [['Inhalt', 'mehr', 'noch mehr']]);
    const api = mockApi('{"karten":[]}');
    const b = await kiKartenVorschlagen(d, { id: 'dok', titel: 'T', dateiname: 't.pdf' }, { von: 1, bis: 1 }, JETZT, api.fn);
    expect(b.fehler).toMatch(/könnte bis zu/);
    expect(api.aufrufe).toHaveLength(0);
    expect((await d.seitentexte.get('dok#1'))!.kiAusgewertet).toBeUndefined();
  });

  it('Tutor: Volltextsuche wählt die besten Folien, Belege [Qn] werden zu Verweisen', () => {
    const seitentexte = [
      { id: 'd#1', dokumentId: 'd', seite: 1, text: 'Ösophagus\nSpeiseröhre, etwa 25 cm lang', zeilen: ['Ösophagus', 'Speiseröhre, etwa 25 cm lang'] },
      { id: 'd#2', dokumentId: 'd', seite: 2, text: 'Magen\nPylorus ist der Magenpförtner', zeilen: ['Magen', 'Pylorus ist der Magenpförtner'] },
    ];
    const q = waehleTutorQuellen('Wie lang ist der Oesophagus?', seitentexte, new Map([['d', 'Folien']]));
    expect(q[0]).toMatchObject({ nr: 1, dokumentId: 'd', seite: 1, titel: 'Folien' });
    expect(zerlegeBelege('Etwa 25 cm [Q1]. Mehr [Q2]')).toEqual([{ text: 'Etwa 25 cm ' }, { quelle: 1 }, { text: '. Mehr ' }, { quelle: 2 }]);
  });

  it('Antwort bewerten liefert einen Bewertungsvorschlag', async () => {
    const d = await kiDb();
    const karte = { id: 'k', lernpfadId: 'l', stationId: 's', typ: 'basic' as const, vorne: 'Was ist der Pylorus?', hinten: 'Magenpförtner',
      quelle: { dokumentDateiname: 'x.pdf', seiten: [1] }, herkunft: 'hand' as const, status: 'geprueft' as const, geaendertAm: JETZT.toISOString() };
    const api = mockApi('{"ergebnis":"teilweise","begruendung":"Fast."}');
    const r = await bewerteAntwort(d, karte, 'Magenausgang', JETZT, api.fn);
    expect(r).toEqual({ ok: true, bewertung: { ergebnis: 'teilweise', begruendung: 'Fast.' } });
    expect(bewertungAusErgebnis('teilweise')).toBe(2);
    const kaputt = await bewerteAntwort(d, karte, 'x', JETZT, mockApi('weiß nicht').fn);
    expect(kaputt.ok).toBe(false);
    vi.restoreAllMocks();
  });
});

describe('KI-Prüfer und Fall vorschlagen (M19)', () => {
  const fall: Karte = {
    id: 'f', lernpfadId: 'l', stationId: 's', typ: 'fall', vorne: 'Erfundener Fall', leitfragen: ['Wie gehst du vor?', 'Wen informierst du?'],
    erwartung: [['Team-Time-out', 'Fehlendes Sieb melden'], ['Springer informieren']], quelle: { dokumentDateiname: '', seiten: [] },
    herkunft: 'hand', status: 'geprueft', geaendertAm: JETZT.toISOString(),
  };

  it('Rückfrage und Bewertung mit eigener max. Ausgabe (600/800); nur Text, gleiche Modellwahl wie „Antwort bewerten“', async () => {
    const d = await kiDb();
    const api = mockApi((b) => (b.max_tokens === 600 ? 'Was machst du, wenn das Sieb nicht zu beschaffen ist?' : '{"genannt":[1,7,1]}'));
    const f = await kiRueckfrage(d, fall, 0, 'Ich melde es.', JETZT, api.fn);
    expect(f).toEqual({ ok: true, frage: 'Was machst du, wenn das Sieb nicht zu beschaffen ist?' });
    const b = await kiPrueferBewertung(d, fall, 0, 'Ich melde es.', 'Rückfrage', 'Springer fragen', JETZT, api.fn);
    expect(b).toEqual({ ok: true, genannt: [1] }); // Nummern außerhalb des Erwartungshorizonts fallen weg
    expect(api.aufrufe.map((a) => a.body.max_tokens)).toEqual([MAX_AUSGABE.pruefer_frage, MAX_AUSGABE.pruefer_bewertung]);
    expect(MAX_AUSGABE).toMatchObject({ pruefer_frage: 600, pruefer_bewertung: 800, fall_vorschlagen: 2000 });
    expect(api.aufrufe.every((a) => a.body.system === PRUEFER_SYSTEM && a.body.model === STANDARD_KI.modell)).toBe(true);
    expect(String(api.aufrufe[0]!.body.messages && JSON.stringify(api.aufrufe[0]!.body.messages))).toContain('Fehlendes Sieb melden');
  });

  it('Monatsdeckel hält auch mit den neuen Funktionen', async () => {
    const d = await kiDb({ modell: 'claude-opus-5-5', deckelEuro: 0.05 });
    const api = mockApi('{"genannt":[0]}', { input_tokens: 2000, output_tokens: MAX_AUSGABE.pruefer_bewertung });
    let ok = 0;
    for (let i = 0; i < 50; i++) {
      const r = i % 2 ? await kiRueckfrage(d, fall, 0, 'x'.repeat(2000), JETZT, api.fn) : await kiPrueferBewertung(d, fall, 0, 'x'.repeat(2000), 'r', 'a', JETZT, api.fn);
      if (!r.ok) break;
      ok++;
    }
    expect(ok).toBeGreaterThan(0);
    expect(await ladeVerbrauch(d, JETZT)).toBeLessThanOrEqual(0.05);
  });

  it('Fall vorschlagen: Erwartungspunkte müssen aus dem Text stammen, Fälle landen in der Prüf-Warteschlange', async () => {
    const text = '=== Seite 2 ===\nVor dem Schnitt erfolgt das Team-Time-out.\nFehlende Instrumente werden sofort dem Springer gemeldet.\nDokumentation nach Hausstandard.';
    const quelle = new Set(text.toLowerCase().split(/[^a-z0-9äöüß]+/).filter((w) => w.length >= 4));
    expect(ausDemText('Fehlende Instrumente melden', quelle)).toBe(true);
    expect(ausDemText('Antibiotikaprophylaxe dreißig Minuten vorher', quelle)).toBe(false);
    const antwort = { faelle: [
      { situation: 'Erfundener Fall A', leitfragen: ['Was tust du?', 'Wen informierst du?'], erwartung: [['Team-Time-out', 'Antibiotikaprophylaxe dreißig Minuten'], ['Springer sofort melden']], seiten: [2] },
      { situation: 'Erfundener Fall B', leitfragen: ['Frage 1', 'Frage 2'], erwartung: [['frei erfundener Inhalt völlig'], ['Dokumentation Hausstandard']], seiten: [2] },
      { situation: 'Fall C', leitfragen: ['a', 'b'], erwartung: [['Team-Time-out'], ['Springer']], seiten: [9] },
    ] };
    const r = pruefeKiFaelle(antwort, text, [2]);
    expect(r.faelle).toHaveLength(1);
    expect(r.faelle[0]!.erwartung).toEqual([['Team-Time-out'], ['Springer sofort melden']]);
    expect(r.verworfen).toBe(2);

    const d = await kiDb();
    await d.dokumente.add({ id: 'dok', titel: 'OP-Ablauf', dateiname: 'op.pdf', seiten: 3, sha256: 'a'.repeat(64), daten: new ArrayBuffer(1), importiertAm: JETZT.toISOString(), herkunft: 'schule' });
    await speichereSeitentexte(d, 'dok', [['Titel'], text.split('\n').slice(1), ['Andere Seite']]);
    const api = mockApi(JSON.stringify(antwort));
    const b = await kiFaelleVorschlagen(d, { id: 'dok', titel: 'OP-Ablauf', dateiname: 'op.pdf' }, { von: 1, bis: 3 }, JETZT, api.fn);
    expect(b).toMatchObject({ neu: 1, verworfen: 2 });
    expect(api.aufrufe[0]!.body.max_tokens).toBe(2000);
    const k = (await d.karten.filter((x) => x.typ === 'fall').toArray())[0]!;
    expect(k).toMatchObject({ herkunft: 'ki', status: 'vorgeschlagen', quelle: { dokumentDateiname: 'op.pdf', seiten: [2] } });
    // erneut: nichts doppelt
    expect(await kiFaelleVorschlagen(d, { id: 'dok', titel: 'OP-Ablauf', dateiname: 'op.pdf' }, { von: 1, bis: 3 }, JETZT, api.fn)).toMatchObject({ neu: 0, vorhanden: 1 });
  });
});
