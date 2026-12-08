import { abfragenFuerKarte, karteIdAusAbfrage, lueckeAusAbfrage } from './abfragen';
import { clozeKlartext, lueckenNummern, zerlegeCloze } from './cloze';

describe('Lückentext', () => {
  const t = 'Der Speichel enthält {{c1::Amylase}}, die {{c2::Stärke::Kohlenhydrat}} spaltet.';
  it('findet Lückennummern', () => expect(lueckenNummern(t)).toEqual([1, 2]));
  it('zerlegt für die aktive Lücke', () => {
    expect(zerlegeCloze(t, 2)).toEqual([
      { art: 'text', text: 'Der Speichel enthält ' },
      { art: 'text', text: 'Amylase' },
      { art: 'text', text: ', die ' },
      { art: 'luecke', antwort: 'Stärke', tipp: 'Kohlenhydrat', aktiv: true },
      { art: 'text', text: ' spaltet.' },
    ]);
  });
  it('liefert Klartext', () => expect(clozeKlartext(t)).toBe('Der Speichel enthält Amylase, die Stärke spaltet.'));
});

describe('Abfragen', () => {
  it('eine Abfrage je Lücke', () => {
    expect(abfragenFuerKarte({ id: 'p/k3', typ: 'cloze', vorne: '{{c1::a}} {{c2::b}} {{c1::c}}' }).map((a) => a.abfrageId))
      .toEqual(['p/k3#c1', 'p/k3#c2']);
  });
  it('sonst eine Abfrage je Karte', () => {
    expect(abfragenFuerKarte({ id: 'p/k1', typ: 'basic', vorne: 'x' })).toEqual([{ abfrageId: 'p/k1', karteId: 'p/k1' }]);
  });
  it('rechnet Abfrage-ID zurück', () => {
    expect(karteIdAusAbfrage('p/k3#c2')).toBe('p/k3');
    expect(karteIdAusAbfrage('p/k1')).toBe('p/k1');
    expect(lueckeAusAbfrage('p/k3#c12')).toBe(12);
  });
});
