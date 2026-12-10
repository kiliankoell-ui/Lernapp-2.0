import { describe, expect, it } from 'vitest';
import { beispielPaket, frischeDb } from '../test/hilfen';
import { begriffAusKarte, loescheGlossarEintrag, speichereGlossarEintrag } from './glossar';
import { importiereKartenpaket } from './kartenpaket';
import { exportiereLernstand, importiereLernstand } from './lernstand';
import { entfernePaket } from './paketentfernen';
import { annehmen, verwerfen } from './pruefen';

const T1 = new Date('2026-12-10T08:00:00Z');
const T2 = new Date('2026-12-10T09:00:00Z');
const K01 = 'beispiel-gi/k01'; // „Wie heißt der Fachbegriff für Speiseröhre?“ → Ösophagus (erfunden)

async function mitPaket() {
  const d = await frischeDb();
  await importiereKartenpaket(JSON.stringify(beispielPaket()), d, T1);
  return d;
}
const sichtbare = async (d: Awaited<ReturnType<typeof frischeDb>>) => (await d.glossar.toArray()).filter((g) => !g.geloescht);

describe('Begriffspaar aus Karte', () => {
  it('erkennt „Fachbegriff für X?“ und „Was bedeutet Y?“, keine Sätze', () => {
    expect(begriffAusKarte({ typ: 'basic', vorne: 'Wie heißt der Fachbegriff für Speiseröhre?', hinten: 'Ösophagus' }))
      .toEqual({ deutsch: 'Speiseröhre', fachbegriff: 'Ösophagus' });
    expect(begriffAusKarte({ typ: 'basic', vorne: 'Fachbegriff für Magen?', hinten: 'Gaster' })).toEqual({ deutsch: 'Magen', fachbegriff: 'Gaster' });
    expect(begriffAusKarte({ typ: 'basic', vorne: 'Was bedeutet Hepar?', hinten: 'Leber' })).toEqual({ deutsch: 'Leber', fachbegriff: 'Hepar' });
    expect(begriffAusKarte({ typ: 'basic', vorne: 'Wie lang ist die Speiseröhre?', hinten: 'ca. 25 cm' })).toBeNull();
    expect(begriffAusKarte({ typ: 'basic', vorne: 'Was bedeutet Hepar?', hinten: 'Die Leber ist das größte Organ im Bauch.' })).toBeNull();
    expect(begriffAusKarte({ typ: 'cloze', vorne: 'Fachbegriff für {{c1::Magen}}', hinten: '' })).toBeNull();
  });
});

describe('Glossar folgt den Karten', () => {
  it('Annehmen legt den Eintrag an, Verwerfen nimmt ihn wieder weg', async () => {
    const d = await mitPaket();
    expect(await d.glossar.count()).toBe(0); // vorgeschlagen zählt noch nicht
    await annehmen(d, [K01, 'beispiel-gi/k02'], T1);
    const [g] = await sichtbare(d);
    expect(g).toMatchObject({ deutsch: 'Speiseröhre', fachbegriff: 'Ösophagus', karteIds: [K01] });
    expect(await d.glossar.count()).toBe(1);
    await verwerfen(d, [K01], T2);
    expect(await d.glossar.count()).toBe(0);
  });

  it('bearbeitete Einträge bleiben beim Verwerfen; gelöschte kommen nicht zurück', async () => {
    const d = await mitPaket();
    await annehmen(d, [K01], T1);
    const [g] = await sichtbare(d);
    expect(await speichereGlossarEintrag(d, { id: g!.id, deutsch: 'Speiseröhre', fachbegriff: 'Oesophagus' }, T2)).toEqual([]);
    await verwerfen(d, [K01], T2);
    expect((await sichtbare(d)).map((x) => x.fachbegriff)).toEqual(['Oesophagus']);

    await loescheGlossarEintrag(d, g!.id, T2);
    expect(await sichtbare(d)).toHaveLength(0);
    await annehmen(d, [K01], T2); // erneut annehmen holt den gelöschten Eintrag nicht zurück
    expect(await sichtbare(d)).toHaveLength(0);
  });

  it('von Hand: anlegen, Doppel verhindern, Pflichtfelder', async () => {
    const d = await frischeDb();
    expect(await speichereGlossarEintrag(d, { deutsch: 'Leber', fachbegriff: 'Hepar' }, T1)).toEqual([]);
    expect(await speichereGlossarEintrag(d, { deutsch: 'leber', fachbegriff: 'hepar' }, T1)).toEqual(['Dieses Begriffspaar steht schon im Glossar.']);
    expect(await speichereGlossarEintrag(d, { deutsch: ' ', fachbegriff: '' }, T1)).toHaveLength(2);
    expect((await sichtbare(d))[0]).toMatchObject({ deutsch: 'Leber', fachbegriff: 'Hepar', bearbeitet: true, seiten: [] });
  });

  it('Paket entfernen nimmt seine automatischen Einträge mit', async () => {
    const d = await mitPaket();
    await annehmen(d, [K01], T1);
    await speichereGlossarEintrag(d, { deutsch: 'Leber', fachbegriff: 'Hepar' }, T1);
    await entfernePaket(d, 'beispiel-gi');
    expect((await sichtbare(d)).map((g) => g.fachbegriff)).toEqual(['Hepar']);
  });

  it('Löschen übersteht den Lernstand-Abgleich', async () => {
    const a = await mitPaket();
    await annehmen(a, [K01], T1);
    const b = await frischeDb();
    await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false, jetzt: T1 })).bytes);
    expect(await sichtbare(b)).toHaveLength(1);
    const [g] = await sichtbare(b);
    await loescheGlossarEintrag(b, g!.id, T2);
    await importiereLernstand(a, (await exportiereLernstand(b, { mitPdfs: false, jetzt: T2 })).bytes);
    expect(await sichtbare(a)).toHaveLength(0);
    await importiereLernstand(b, (await exportiereLernstand(a, { mitPdfs: false, jetzt: T2 })).bytes);
    expect(await sichtbare(b)).toHaveLength(0);
  });
});
