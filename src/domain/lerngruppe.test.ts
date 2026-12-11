import { describe, expect, it } from 'vitest';
import { dateiname, eigenerBeitrag, gruppenDatei, neueGruppe, pruefeGruppenDatei, raeumeAuf, uebernimm, wochenStand, type Beitrag } from './lerngruppe';

const jetzt = new Date(2026, 11, 10, 12); // Do, Woche ab Mo 7.12.
const ev = (zeit: Date, extra: { storniert?: string; id?: string } = {}) => ({ id: extra.id ?? `${zeit.getTime()}`, zeitpunkt: zeit.toISOString(), dauerMs: 60_000, ...extra });
const beitrag = (name: string, bewertungen: number, woche = '2026-12-07', stand = '2026-12-09T10:00:00.000Z'): Beitrag => ({ name, woche, bewertungen, minuten: bewertungen, stand });

describe('Lerngruppe', () => {
  it('eigener Beitrag zählt wirksame Bewertungen der laufenden Woche', () => {
    const e = [ev(new Date(2026, 11, 6, 12)), ev(new Date(2026, 11, 7, 12)), ev(new Date(2026, 11, 8, 3)), ev(new Date(2026, 11, 9, 12), { id: 'x' }), ev(new Date(2026, 11, 9, 13), { storniert: 'x' })];
    // 8.12. 03:00 gehört zum Lerntag 7.12.; Stornopaar zählt als Bewertung nicht, die Zeit schon
    expect(eigenerBeitrag(e, 'Kilian', jetzt)).toMatchObject({ name: 'Kilian', woche: '2026-12-07', bewertungen: 2, minuten: 4 });
  });

  it('Datei hin und zurück, Beitritt, Aktualisierung, ältere und eigene Stände', () => {
    const g = neueGruppe('OTA Kurs 24', 500, 'Kilian', 'g1');
    const d = gruppenDatei(g, beitrag('Kilian', 40));
    const r = pruefeGruppenDatei(JSON.stringify(d));
    expect(r.ok).toBe(true);
    expect(pruefeGruppenDatei('{"format":"ota-lernapp-kartenpaket"}')).toMatchObject({ ok: false, fehler: 'Das ist keine Lerngruppen-Datei.' });
    expect(pruefeGruppenDatei('kaputt')).toMatchObject({ ok: false });

    const beitritt = uebernimm(null, d, 'Lena');
    expect(beitritt.art).toBe('beigetreten');
    const lena = beitritt.gruppe!;
    expect(lena).toMatchObject({ id: 'g1', name: 'OTA Kurs 24', ziel: 500, ich: 'Lena' });
    expect(lena.beitraege).toHaveLength(1);

    const neuer = uebernimm(lena, gruppenDatei(g, beitrag('kilian', 60, '2026-12-07', '2026-12-10T10:00:00.000Z')), 'Lena');
    expect(neuer.art).toBe('aktualisiert');
    expect(neuer.gruppe!.beitraege).toEqual([beitrag('kilian', 60, '2026-12-07', '2026-12-10T10:00:00.000Z')]);
    expect(uebernimm(neuer.gruppe, d, 'Lena').art).toBe('aelter');
    expect(uebernimm(neuer.gruppe, gruppenDatei(g, beitrag('LENA', 5)), 'Lena').art).toBe('eigener');
    expect(uebernimm(neuer.gruppe, gruppenDatei(neueGruppe('Andere', 100, 'X', 'g2'), beitrag('Max', 5)), 'Lena').art).toBe('andere-gruppe');
  });

  it('Beitritt ohne oder mit gleichem Namen wählt einen eigenen', () => {
    const d = gruppenDatei(neueGruppe('Kurs', 100, 'iPhone', 'g1'), beitrag('iPhone', 7));
    expect(uebernimm(null, d, '')).toMatchObject({ art: 'beigetreten', gruppe: { ich: 'Ich' } });
    const gleich = uebernimm(null, d, 'iphone');
    expect(gleich).toMatchObject({ art: 'beigetreten', gruppe: { ich: 'iphone 2' } });
    expect(gleich.gruppe!.beitraege).toHaveLength(1);
  });

  it('Wochenstand: Summe zum Ziel, nur laufende Woche, alphabetisch ohne Zahlen', () => {
    const g = { ...neueGruppe('Kurs', 100, 'Lena', 'g1'), beitraege: [beitrag('Max', 30), beitrag('Anna', 50), beitrag('Tom', 99, '2026-11-30')] };
    const s = wochenStand(g, beitrag('Lena', 40), jetzt);
    expect(s).toMatchObject({ woche: '2026-12-07', summe: 120, ziel: 100, anteil: 1, eigene: 40 });
    expect(s.mitglieder).toEqual([{ name: 'Anna', ich: false }, { name: 'Lena', ich: true }, { name: 'Max', ich: false }]);
    expect(raeumeAuf({ ...g, beitraege: [...g.beitraege, beitrag('Alt', 1, '2026-11-23')] }, jetzt).beitraege.map((b) => b.name)).toEqual(['Max', 'Anna', 'Tom']);
  });

  it('Dateiname ohne Sonderzeichen', () => {
    expect(dateiname({ name: 'OTA Kurs 24 – Süd' }, 'Jörg')).toBe('lerngruppe-ota-kurs-24-sued-joerg.json');
  });
});
