import type { LernDb } from '../db/db';
import { frischeDb, testFolien } from '../test/hilfen';
import { schlageKartenVor } from './regelimport';
import { regelKarteId, uebernehmeVorschlaege } from './regeluebernahme';
import { ladeSeitenInhalte, speichereSeitentexte } from './seitentexte';

const JETZT = new Date('2026-12-09T10:00:00Z');
const dok = { id: 'dok1', dateiname: 'beispiel-unterlage.pdf' };

describe('Regel-Vorschläge übernehmen', () => {
  let d: LernDb;
  beforeEach(async () => { d = await frischeDb(); });
  afterEach(async () => { await d.delete(); });

  it('speichert Seitentexte und liest sie geordnet wieder', async () => {
    await speichereSeitentexte(d, 'dok1', [['b'], ['a', 'c']]);
    expect(await ladeSeitenInhalte(d, 'dok1')).toEqual([{ seite: 1, zeilen: ['b'] }, { seite: 2, zeilen: ['a', 'c'] }]);
    expect((await d.seitentexte.get('dok1#2'))!.text).toBe('a\nc');
  });

  it('legt Karten in der Prüf-Warteschlange an, Stationen je Abschnitt, Widerspruch und Glossar', async () => {
    const e = schlageKartenVor(testFolien(), { umgekehrt: true });
    const b = await uebernehmeVorschlaege(d, dok, e.vorschlaege, e,
      { lernpfadId: 'regel/dok1', lernpfadTitel: 'Beispiel-Unterlage', station: { art: 'abschnitt' } }, JETZT);
    expect(b).toEqual({ neu: 21, vorhanden: 0, konflikte: 1, glossar: 6 });
    const karten = await d.karten.toArray();
    expect(karten.every((k) => k.herkunft === 'regel' && k.status === 'vorgeschlagen')).toBe(true);
    const lp = (await d.lernpfade.get('regel/dok1'))!;
    expect(lp.stationen.map((s) => s.titel)).toEqual(['Beispiel-Unterlage - Folie 1', 'Speiseröhre', 'Dickdarm']);
    const laenge = karten.find((k) => k.vorne.startsWith('Länge des Ösophagus: {{c1::25'))!;
    expect(laenge.quelle).toEqual({ dokumentDateiname: 'beispiel-unterlage.pdf', seiten: [24, 26] });
    expect(laenge.stationId).toBe(lp.stationen[1]!.id);
    const konflikt = (await d.konflikte.get(laenge.konfliktIds![0]!))!;
    expect(konflikt.aussagen.map((a) => a.seite)).toEqual([24, 27]);
    expect((await d.glossar.toArray()).map((g) => g.fachbegriff).sort()).toEqual(['Enteron', 'Epiglottis', 'Gaster', 'Hepar', 'Pharynx', 'Ösophagus']);
    const frage = karten.find((k) => k.vorne === 'Was ist der Ösophagus?')!;
    expect(frage.hinten).toBeUndefined();
    expect(frage.hinweis).toBe('Antwort ergänzen');
  });

  it('erneutes Übernehmen legt nichts doppelt an; feste Station möglich', async () => {
    const e = schlageKartenVor(testFolien(), { umgekehrt: false, von: 21, bis: 21 });
    const ziel = { lernpfadId: 'lp', lernpfadTitel: 'Mein Pfad', station: { art: 'neu' as const, titel: 'Vokabeln' } };
    await uebernehmeVorschlaege(d, dok, e.vorschlaege, e, ziel, JETZT);
    const b = await uebernehmeVorschlaege(d, dok, e.vorschlaege, e, ziel, JETZT);
    expect(b).toMatchObject({ neu: 0, vorhanden: 3 });
    expect(await d.karten.count()).toBe(3);
    expect((await d.lernpfade.get('lp'))!.stationen).toEqual([{ id: 'vokabeln', titel: 'Vokabeln', reihenfolge: 1 }]);
    expect(await d.karten.get(regelKarteId('dok1', e.vorschlaege[0]!.schluessel))).toBeDefined();
  });
});
