import { describe, expect, it } from 'vitest';
import type { GlossarEintrag, Karte, Seitentext } from '../db/typen';
import { ausschnitt, baueIndex, suche } from './suche';

const karte = (id: string, vorne: string, hinten = '', status: Karte['status'] = 'geprueft'): Karte => ({
  id, typ: 'basic', vorne, hinten, lernpfadId: 'lp', stationId: 'st', quelle: { dokumentDateiname: '', seiten: [] },
  herkunft: 'hand', status, geaendertAm: '',
});
const folie = (seite: number, text: string): Seitentext => ({ id: `d1#${seite}`, dokumentId: 'd1', seite, text, zeilen: text.split('\n') });
const glossar: GlossarEintrag[] = [{ id: 'g1', deutsch: 'Speiseröhre', fachbegriff: 'Ösophagus', seiten: [21], geaendertAm: '' }];

const index = () => baueIndex({
  karten: [
    karte('k1', 'Wie lang ist der Ösophagus?', '25–30 cm'),
    karte('k2', 'Welche Aufgabe hat die Bauchspeicheldrüse (Pankreas)?', 'Verdauungsenzyme'),
    karte('k3', '{{c1::Magen}} speichert Nahrung', ''),
    karte('k4', 'Ösophagus verworfen', 'x', 'verworfen'),
  ].map((k, i) => (i === 2 ? { ...k, typ: 'cloze' as const } : k)),
  seitentexte: [folie(5, 'Der Ösophagus verbindet Pharynx und Magen.\nLänge 25 cm'), folie(6, 'Dünndarm und Dickdarm')],
  glossar,
  dokumentTitel: new Map([['d1', 'Verdauung']]),
});

describe('Volltextsuche (M10)', () => {
  it('„oesophagus“ findet „Ösophagus“ in Karten, Folien und Glossar', () => {
    const r = suche(index(), 'oesophagus');
    expect(r.karte.map((t) => t.id)).toEqual(['k1']); // verworfene Karte nicht
    expect(r.folie.map((t) => t.id)).toEqual(['d1#5']);
    expect(r.folie[0]!.titel).toBe('Verdauung, Folie 5');
    expect(r.glossar.map((t) => t.id)).toEqual(['g1']);
  });

  it('Umlaut-Schreibweisen und ß sind gleich', () => {
    expect(suche(index(), 'Ösophagus').karte).toHaveLength(1);
    expect(suche(index(), 'speiseroehre').glossar).toHaveLength(1);
  });

  it('Präfixsuche und ein Tippfehler', () => {
    expect(suche(index(), 'bauchspeich').karte.map((t) => t.id)).toEqual(['k2']);
    expect(suche(index(), 'pankreaz').karte.map((t) => t.id)).toEqual(['k2']);
    expect(suche(index(), 'pnkreaz').karte).toHaveLength(0); // zwei Fehler
  });

  it('Lückentext wird ohne Cloze-Syntax gefunden; mehrere Wörter = alle müssen vorkommen', () => {
    expect(suche(index(), 'magen speichert').karte.map((t) => t.id)).toEqual(['k3']);
    expect(suche(index(), 'magen').folie.map((t) => t.id)).toEqual(['d1#5']);
    expect(suche(index(), '').karte).toEqual([]);
  });

  it('Ausschnitt markiert die Treffer', () => {
    const teile = ausschnitt('Der Ösophagus verbindet Pharynx und Magen.', ['oesophagus']);
    expect(teile.filter((t) => t.treffer).map((t) => t.text)).toEqual(['Ösophagus']);
    expect(teile.map((t) => t.text).join('')).toBe('Der Ösophagus verbindet Pharynx und Magen.');
    const lang = ausschnitt(`${'Wort '.repeat(50)}Magen ${'Rest '.repeat(50)}`, ['magen'], 20);
    expect(lang[0]!.text.startsWith('… ')).toBe(true);
    expect(lang.some((t) => t.treffer && t.text === 'Magen')).toBe(true);
    expect(lang.map((t) => t.text).join('').length).toBeLessThan(80);
  });
});
