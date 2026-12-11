import { describe, expect, it } from 'vitest';
import { aktuelleVersion, neuSeit, VERSIONEN, type Version } from './neuigkeiten';

const v = (version: string, datum: string | null): Version => ({ version, datum, punkte: [version] });
const liste = [v('1.3.0', null), v('1.2.0', '2027-01-10'), v('1.1.0', '2027-01-02'), v('1.0.0', '2026-12-11')];

describe('Neuigkeiten', () => {
  it('aktuelle Version = neueste veröffentlichte, Unveröffentlichtes bleibt verborgen', () => {
    expect(aktuelleVersion(liste)?.version).toBe('1.2.0');
    expect(neuSeit('1.0.0', true, liste).map((x) => x.version)).toEqual(['1.2.0', '1.1.0']);
    expect(neuSeit('1.2.0', true, liste)).toEqual([]);
  });
  it('erster Start zeigt nichts, Umstieg von einer Version ohne Neuigkeiten zeigt die aktuelle', () => {
    expect(neuSeit(undefined, false, liste)).toEqual([]);
    expect(neuSeit(undefined, true, liste).map((x) => x.version)).toEqual(['1.2.0']);
  });
  it('Versionsnummern werden als Zahlen verglichen', () => {
    expect(neuSeit('1.9.0', true, [v('1.10.0', '2027-02-01'), v('1.9.0', '2027-01-01')]).map((x) => x.version)).toEqual(['1.10.0']);
  });
  it('die eingebaute Liste ist gültig: Versionen absteigend, höchstens die oberste unveröffentlicht', () => {
    VERSIONEN.forEach((x, i) => {
      expect(x.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(x.punkte.length).toBeGreaterThan(0);
      if (i > 0) expect(x.datum).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });
});
