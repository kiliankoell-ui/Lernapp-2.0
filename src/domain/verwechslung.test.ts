import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LernDb } from '../db/db';
import type { GlossarEintrag, Karte } from '../db/typen';
import { aehnlich, begriffeAus, fehlerJeKarte, findeVerwechslungen, legeVerwechslungsKartenAn, levenshtein, VERWECHSLUNG_LERNPFAD } from './verwechslung';

const g = (id: string, deutsch: string, fachbegriff: string, karteIds?: string[]): GlossarEintrag => ({ id, deutsch, fachbegriff, seiten: [], geaendertAm: '', karteIds });
const k = (id: string, vorne: string, hinten: string, extra: Partial<Karte> = {}): Karte =>
  ({ id, lernpfadId: 'lp', stationId: 's', typ: 'basic', vorne, hinten, quelle: { dokumentDateiname: '', seiten: [] }, herkunft: 'hand', status: 'geprueft', geaendertAm: '', ...extra });

describe('Verwechslungs-Paare', () => {
  it('Levenshtein und Ähnlichkeit', () => {
    expect(levenshtein('ileum', 'ilium')).toBe(1);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(aehnlich('Ileum', 'Ilium')).toBe('ähnlich geschrieben');
    expect(aehnlich('Perineum', 'Peritoneum')).toBe('ähnlich geschrieben');
    expect(aehnlich('Hypothyreose', 'Hyperthyreose')).toBe('ähnlich geschrieben');
    expect(aehnlich('A. gastrica sinistra', 'A. gastrica dextra')).toBe('ein Wort anders');
    expect(aehnlich('Ductus cysticus', 'Ductus choledochus')).toBe('ein Wort anders');
    expect(aehnlich('Magen', 'Leber')).toBeNull();
    expect(aehnlich('Ösophagus', 'Oesophagus')).toBeNull(); // gleiche Schreibweise
    expect(aehnlich('Arm', 'Ohr')).toBeNull(); // zu kurz
    expect(aehnlich('Ductus cysticus', 'Ductus')).toBeNull();
  });

  it('findet Paare aus Glossar und kurzen Antworten, Fehler zuerst', () => {
    const glossar = [g('1', 'Krummdarm', 'Ileum', ['k1']), g('2', 'Darmbein', 'Ilium', ['k2']), g('3', 'Magen', 'Gaster')];
    const karten = [
      k('k1', 'Fachbegriff für Krummdarm?', 'Ileum'), k('k2', 'Fachbegriff für Darmbein?', 'Ilium'),
      k('k3', 'Damm (Fachbegriff)?', 'Perineum'), k('k4', 'Bauchfell (Fachbegriff)?', 'Peritoneum'),
      k('k5', 'Erkläre den Aufbau.', 'Die Wand hat vier Schichten.'), // Satz → kein Begriff
      k('k6', 'Bauchfell?', 'Peritoneum', { status: 'verworfen' }),
    ];
    const begriffe = begriffeAus(glossar, karten);
    expect(begriffe.map((b) => b.schluessel)).toEqual(['g:1', 'g:2', 'g:3', 'k:k3', 'k:k4']);
    const fehler = fehlerJeKarte([{ id: 'e1', karteId: 'k3', bewertung: 1 }, { id: 'e2', karteId: 'k1', bewertung: 3 }]);
    const paare = findeVerwechslungen(begriffe, fehler);
    expect(paare.map((p) => [p.a.antwort, p.b.antwort, p.fehler])).toEqual([['Perineum', 'Peritoneum', 1], ['Ileum', 'Ilium', 0]]);
    // stabile ID unabhängig von der Reihenfolge
    expect(findeVerwechslungen([...begriffe].reverse()).map((p) => p.id).sort()).toEqual(paare.map((p) => p.id).sort());
  });

  it('legt Gegenüberstellungs-Karten in „Prüfen“ an, erneut nichts doppelt', async () => {
    const d = new LernDb(`verwechslung-${Math.random()}`);
    const paare = findeVerwechslungen(begriffeAus([g('1', 'Krummdarm', 'Ileum'), g('2', 'Darmbein', 'Ilium')], []));
    expect(await legeVerwechslungsKartenAn(d, paare, new Date(2026, 11, 10))).toEqual({ neu: 1, vorhanden: 0 });
    expect(await legeVerwechslungsKartenAn(d, paare, new Date(2026, 11, 10))).toEqual({ neu: 0, vorhanden: 1 });
    const karte = (await d.karten.toArray())[0]!;
    expect(karte).toMatchObject({ typ: 'zuordnung', status: 'vorgeschlagen', lernpfadId: VERWECHSLUNG_LERNPFAD.id, vorne: 'Nicht verwechseln: Ileum oder Ilium?' });
    expect(karte.paare).toEqual([{ element: 'Krummdarm', gruppe: 'Ileum' }, { element: 'Darmbein', gruppe: 'Ilium' }]);
    expect((await d.lernpfade.get(VERWECHSLUNG_LERNPFAD.id))?.stationen).toHaveLength(1);
    // die eigene Karte liefert keine neuen Begriffe
    expect(begriffeAus([], await d.karten.toArray())).toEqual([]);
  });
});
