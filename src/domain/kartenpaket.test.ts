import type { LernDb } from '../db/db';
import { beispielPaket, beispielPaketText, frischeDb } from '../test/hilfen';
import { importiereKartenpaket, pruefeKartenpaket } from './kartenpaket';

const JETZT = new Date('2026-12-08T10:00:00Z');

describe('Kartenpaket prüfen', () => {
  it('akzeptiert das Beispielpaket', () => {
    const r = pruefeKartenpaket(beispielPaketText());
    expect(r.ok).toBe(true);
  });

  it('weist kaputtes JSON verständlich ab', () => {
    const r = pruefeKartenpaket('{"format": "ota-lernapp-kartenpaket", "karten": [');
    expect(r).toEqual({ ok: false, fehler: [expect.stringContaining('keine gültige JSON-Datei')] });
  });

  it('weist fremde Dateien ab', () => {
    const r = pruefeKartenpaket('{"hallo": 1}');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler[0]).toContain('kein Kartenpaket');
  });

  it('nennt Karte und Feld bei Fehlern', () => {
    const p = beispielPaket();
    p.karten[2].typ = 'quiz';
    delete p.karten[0].hinten;
    const r = pruefeKartenpaket(JSON.stringify(p));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const alles = r.fehler.join('\n');
    expect(alles).toContain('Karte „k03“ (Nr. 3).typ hat einen unbekannten Kartentyp');
    expect(alles).toContain('Karte „k01“ (Nr. 1).hinten fehlt');
  });

  it('prüft Querverweise (Station, richtige Option)', () => {
    const p = beispielPaket();
    p.karten[4].station = 'leber';
    p.karten[5].richtig = [7];
    const r = pruefeKartenpaket(JSON.stringify(p));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const alles = r.fehler.join('\n');
    expect(alles).toContain('Karte „k05“ (Nr. 5).station: Station „leber“ gibt es im Lernpfad nicht');
    expect(alles).toContain('Option, die es nicht gibt');
  });

  it('erkennt Lückentext ohne Lücke und unbekannte Widersprüche', () => {
    const p = beispielPaket();
    p.karten[2].vorne = 'Ohne Lücke';
    p.karten[1].konflikte = ['gibtsnicht'];
    const r = pruefeKartenpaket(JSON.stringify(p));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler.join()).toContain('Lückentext ohne Lücke');
      expect(r.fehler.join()).toContain('Widerspruch „gibtsnicht“');
    }
  });
});

describe('Kartenpaket importieren', () => {
  let d: LernDb;
  beforeEach(async () => { d = await frischeDb(); });
  afterEach(async () => { await d.delete(); });

  it('legt Karten als vorgeschlagen mit Herkunft kartenpaket an', async () => {
    const r = await importiereKartenpaket(beispielPaketText(), d, JETZT);
    expect(r).toMatchObject({ ok: true, neu: 12, aktualisiert: 0, uebersprungen: 0 });
    const karten = await d.karten.toArray();
    expect(karten).toHaveLength(12);
    expect(karten.every((k) => k.herkunft === 'kartenpaket' && k.status === 'vorgeschlagen')).toBe(true);
    const k05 = await d.karten.get('beispiel-gi/k05');
    expect(k05?.quelle).toEqual({ dokumentDateiname: 'beispiel-unterlage.pdf', seiten: [18] });
    expect((await d.karten.get('beispiel-gi/k02'))?.konfliktIds).toEqual(['beispiel-gi/laenge-speiseroehre']);
    const lp = await d.lernpfade.get('beispiel-gi-pfad');
    expect(lp?.stationen.map((s) => s.id)).toEqual(['mund', 'magen', 'darm']);
    expect(await d.konflikte.count()).toBe(1);
    expect((await d.pakete.get('beispiel-gi'))?.dokumentDateiname).toBe('beispiel-unterlage.pdf');
  });

  it('Re-Import: unverändert übersprungen, geändert aktualisiert, bearbeitet geschützt', async () => {
    await importiereKartenpaket(beispielPaketText(), d, JETZT);
    await d.karten.update('beispiel-gi/k01', { status: 'geprueft' });
    await d.karten.update('beispiel-gi/k09', { hinten: 'eigene Antwort', bearbeitet: true });

    const p = beispielPaket();
    p.karten[0].hinten = 'Ösophagus (Speiseröhre)';         // k01 geändert, nicht bearbeitet
    p.karten[8].hinten = 'neu aus dem Paket';                // k09 vom Nutzer bearbeitet
    p.karten.push({ id: 'k13', station: 'darm', typ: 'basic', vorne: 'Neu?', hinten: 'Ja', quelle: { seiten: [19] } });

    const r = await importiereKartenpaket(JSON.stringify(p), d, new Date('2026-12-09T10:00:00Z'));
    expect(r).toMatchObject({ ok: true, neu: 1, aktualisiert: 1, uebersprungen: 11 });
    const k01 = await d.karten.get('beispiel-gi/k01');
    expect(k01).toMatchObject({ hinten: 'Ösophagus (Speiseröhre)', status: 'vorgeschlagen' });
    expect((await d.karten.get('beispiel-gi/k09'))?.hinten).toBe('eigene Antwort');
  });

  it('zweimal derselbe Import ändert nichts', async () => {
    await importiereKartenpaket(beispielPaketText(), d, JETZT);
    const vorher = await d.karten.toArray();
    const r = await importiereKartenpaket(beispielPaketText(), d, new Date('2026-12-10T10:00:00Z'));
    expect(r).toMatchObject({ neu: 0, aktualisiert: 0, uebersprungen: 12 });
    expect(await d.karten.toArray()).toEqual(vorher);
  });

  it('schreibt bei Fehlern nichts', async () => {
    const r = await importiereKartenpaket('kaputt', d, JETZT);
    expect(r.ok).toBe(false);
    expect(await d.karten.count()).toBe(0);
  });
});
