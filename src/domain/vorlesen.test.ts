import { describe, expect, it } from 'vitest';
import type { Karte } from '../db/typen';
import { vorleseText, waehleStimme } from './vorlesen';

const karte = (x: Partial<Karte>) => ({ id: 'k', lernpfadId: 'l', stationId: 's', typ: 'basic', vorne: '', quelle: { dokumentDateiname: '', seiten: [] }, herkunft: 'hand', status: 'geprueft', geaendertAm: '', ...x }) as Karte;

describe('Vorlesen', () => {
  it('liest Frage, nach dem Aufdecken auch die Antwort', () => {
    const b = karte({ vorne: 'Was ist  die Milz?', hinten: 'Ein Organ.' });
    expect(vorleseText(b, {}, false)).toBe('Was ist die Milz?');
    expect(vorleseText(b, {}, true)).toBe('Was ist die Milz? Antwort: Ein Organ.');
    const c = karte({ typ: 'cloze', vorne: 'Die {{c1::Leber}} liegt {{c2::rechts}}.' });
    expect(vorleseText(c, { luecke: 1 }, false)).toBe('Die Lücke liegt rechts.');
    expect(vorleseText(c, { luecke: 1 }, true)).toBe('Die Leber liegt rechts.');
    const mc = karte({ typ: 'mc', vorne: 'Welches?', optionen: ['A1', 'B1'], richtig: [1] });
    expect(vorleseText(mc, {}, true)).toBe('Welches? A: A1. B: B1. Richtig: B1.');
    const r = karte({ typ: 'reihenfolge', vorne: 'Ordne.', elemente: ['x', 'y'] });
    expect(vorleseText(r, {}, true)).toBe('Ordne. Reihenfolge: 1. x. 2. y.');
    const f = karte({ typ: 'fall', vorne: 'Fiktiver Fall.', leitfragen: ['F1', 'F2'], erwartung: [['a'], ['b', 'c']] });
    expect(vorleseText(f, { leitfrage: 2 }, true)).toBe('Fiktiver Fall. F2 Erwartet: b. c.');
  });

  it('wählt nur lokale deutsche Stimmen', () => {
    const s = (name: string, lang: string, localService: boolean, d = false) => ({ name, lang, localService, default: d });
    expect(waehleStimme([s('Google Deutsch', 'de-DE', false), s('Anna', 'de-DE', true)])?.name).toBe('Anna');
    expect(waehleStimme([s('Google Deutsch', 'de-DE', false), s('Samantha', 'en-US', true)])).toBeNull();
    expect(waehleStimme([s('Petra', 'de-AT', true), s('Markus', 'de-DE', true)])?.name).toBe('Markus');
    expect(waehleStimme([s('Petra', 'de_AT', true)])?.name).toBe('Petra');
  });
});
