import type { Karte, Lernpfad } from '../db/typen';
import { bewerte, type Card } from './fsrs';
import { lernpfadFortschritt } from './fortschritt';

const lp: Lernpfad = { id: 'lp', titel: 'LP', schwerpunkte: [], stationen: [
  { id: 's1', titel: 'Eins', reihenfolge: 1 }, { id: 's2', titel: 'Zwei', reihenfolge: 2 }] };
const karte = (id: string, stationId: string, extra: Partial<Karte> = {}): Karte => ({
  id, lernpfadId: 'lp', stationId, typ: 'basic', vorne: 'v', hinten: 'h', quelle: { dokumentDateiname: 'a.pdf', seiten: [1] },
  herkunft: 'kartenpaket', status: 'geprueft', geaendertAm: '', ...extra,
});

/** Karte, die nach mehreren „Gut“ sicher im Review-Zustand ist. */
function gelernteKarte(start: Date): Card {
  let c = bewerte(undefined, 3, start);
  for (let i = 0; i < 4; i++) c = bewerte(c, 3, c.due);
  return c;
}

describe('Lernpfad-Fortschritt', () => {
  it('zählt sichere Karten, ignoriert verworfene, geschafft ab 80 %', () => {
    const start = new Date('2026-11-01T10:00:00Z');
    const sicher = gelernteKarte(start);
    const jetzt = new Date(sicher.last_review!.getTime() + 60_000);
    const karten = [
      karte('a', 's1'), karte('b', 's1'), karte('c', 's1'), karte('d', 's1'), karte('e', 's1'),
      karte('x', 's1', { status: 'verworfen' }),
      karte('f', 's2'),
    ];
    const z = new Map<string, Card>([['a', sicher], ['b', sicher], ['c', sicher], ['d', sicher]]);
    const f = lernpfadFortschritt(lp, karten, z, jetzt);
    expect(f[0]).toMatchObject({ karten: 5, sicher: 4, anteil: 0.8, geschafft: true });
    expect(f[1]).toMatchObject({ karten: 1, sicher: 0, geschafft: false });
  });

  it('Lückentext ist erst sicher, wenn alle Lücken sicher sind', () => {
    const sicher = gelernteKarte(new Date('2026-11-01T10:00:00Z'));
    const jetzt = new Date(sicher.last_review!.getTime() + 60_000);
    const k = karte('c', 's1', { typ: 'cloze', vorne: '{{c1::a}} {{c2::b}}' });
    expect(lernpfadFortschritt(lp, [k], new Map([['c#c1', sicher]]), jetzt)[0]!.sicher).toBe(0);
    expect(lernpfadFortschritt(lp, [k], new Map([['c#c1', sicher], ['c#c2', sicher]]), jetzt)[0]!.sicher).toBe(1);
  });
});
