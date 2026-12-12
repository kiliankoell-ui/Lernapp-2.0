import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pruefeKartenpaket } from './kartenpaket';

// Eingebaute Wissenspakete (wissen/*.kartenpaket.json): gültig, vollständig, nur sichere Quellen-Links.
const lade = (datei: string) => readFileSync(`${process.cwd()}/wissen/${datei}`, 'utf8');

describe('Wissenspakete', () => {
  for (const [datei, stufe] of [['basis.kartenpaket.json', 'basis'], ['op-praxis.kartenpaket.json', 'basis'], ['gesundheit.kartenpaket.json', 'basis'], ['vertiefung.kartenpaket.json', 'vertiefung']] as const) {
    it(`${datei} ist ein gültiges Kartenpaket mit Quellen`, () => {
      const r = pruefeKartenpaket(lade(datei));
      if (!r.ok) throw new Error(r.fehler.join('\n'));
      const p = r.paket;
      expect(p.karten.length).toBeGreaterThanOrEqual(20);
      for (const k of p.karten) {
        expect(k.stufe, k.id).toBe(stufe);
        expect(k.quellen?.length ?? 0, `${k.id} ohne Quelle`).toBeGreaterThan(0);
        for (const q of k.quellen ?? []) expect(q.url, k.id).toMatch(/^https:\/\//);
        expect(k.quelle.seiten).toEqual([]); // nichts aus Schulunterlagen
      }
    });
  }

  it('Karten-IDs sind über alle Pakete eindeutig und Stationen gehören zum Lernpfad', () => {
    for (const datei of ['basis.kartenpaket.json', 'op-praxis.kartenpaket.json', 'gesundheit.kartenpaket.json', 'vertiefung.kartenpaket.json']) {
      const r = pruefeKartenpaket(lade(datei));
      if (!r.ok) throw new Error('ungültig');
      const ids = r.paket.karten.map((k) => k.id);
      expect(new Set(ids).size, datei).toBe(ids.length);
      const stationen = new Set(r.paket.lernpfad.stationen.map((s) => s.id));
      for (const k of r.paket.karten) expect(stationen.has(k.station), k.id).toBe(true);
    }
  });

  it('Grundlagen decken alle 8 Kompetenzschwerpunkte ab', () => {
    const r = pruefeKartenpaket(lade('basis.kartenpaket.json'));
    if (!r.ok) throw new Error('ungültig');
    for (let sp = 1; sp <= 8; sp++) {
      const st = r.paket.lernpfad.stationen.find((s) => s.schwerpunkte?.includes(sp));
      expect(st, `SP ${sp}`).toBeDefined();
      expect(r.paket.karten.filter((k) => k.station === st!.id).length, `SP ${sp}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('Karten-IDs sind auch nach dem Import über alle Pakete eindeutig, Gesundheit hat Fälle mit Reflexion', () => {
    const alle = ['basis', 'op-praxis', 'gesundheit', 'vertiefung'].flatMap((n) => {
      const r = pruefeKartenpaket(lade(`${n}.kartenpaket.json`));
      if (!r.ok) throw new Error('ungültig');
      return r.paket.karten.map((k) => `${r.paket.paket.id}/${k.id}`);
    });
    expect(new Set(alle).size).toBe(alle.length);
    const g = pruefeKartenpaket(lade('gesundheit.kartenpaket.json'));
    if (!g.ok) throw new Error('ungültig');
    const faelle = g.paket.karten.filter((k) => k.typ === 'fall');
    expect(faelle.length).toBeGreaterThanOrEqual(3);
    expect(faelle.some((k) => k.typ === 'fall' && k.fallArt === 'reflexion')).toBe(true);
  });
});
