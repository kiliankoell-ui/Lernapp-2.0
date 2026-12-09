import {
  abschnitteAus, bereinigeSeiten, erkenneAbschnittStarts, findeDubletten, genitivArtikel, istSeitenzahl, jaccard,
  regelAufzaehlung, regelFragen, regelKlammer, regelPfeil, regelReihenfolge, regelSteckbrief, schlageKartenVor, woerter,
} from './regelimport';
import { stueckeZuZeilen } from './textzeilen';
import { testFolien } from '../test/hilfen';


describe('Textzeilen aus pdf.js-Stücken', () => {
  it('gruppiert nach Grundlinie, sortiert von oben nach unten und von links nach rechts', () => {
    expect(stueckeZuZeilen([
      { str: 'Länge:', x: 60, y: 440, hoehe: 16, breite: 50 },
      { str: '', x: 60, y: 440, hoehe: 0, breite: 0 },
      { str: 'Titel', x: 60, y: 500, hoehe: 28, breite: 80 },
      { str: '25 cm', x: 115, y: 441, hoehe: 16, breite: 40 },
      { str: '18', x: 560, y: 120, hoehe: 120, breite: 130 },
    ])).toEqual(['Titel', 'Länge: 25 cm', '18']);
  });
});

describe('Bereinigung', () => {
  it('entfernt Fußzeilen (> 30 % der Seiten), Seitenzahlen, Quellen und URLs', () => {
    const b = bereinigeSeiten(testFolien());
    const alle = b.flatMap((s) => s.zeilen);
    expect(alle).not.toContain('Kurs ATA/OTA L 25');
    expect(alle).not.toContain('Kein echtes Schulmaterial.');
    expect(alle.some((z) => z.startsWith('Quelle:'))).toBe(false);
    expect(alle).not.toContain('https://example.org/quiz');
    expect(alle.some((z) => /^\d+$/.test(z))).toBe(false);
    expect(b[23]!.zeilen).toEqual(['Ösophagus', 'Länge: 25–30 cm', 'Durchmesser: 2 cm', 'Lage: hinter der Luftröhre']);
  });

  it('lässt bei kurzen Dokumenten wiederholte Zeilen stehen', () => {
    const b = bereinigeSeiten([{ seite: 1, zeilen: ['Magen', 'x'] }, { seite: 2, zeilen: ['Magen', 'y'] }]);
    expect(b[0]!.zeilen).toEqual(['Magen', 'x']);
  });

  it('erkennt Seitenzahlen', () => {
    for (const z of ['12', 'Seite 3', '4 / 20', 'Folie 7 von 30']) expect(istSeitenzahl(z)).toBe(true);
    for (const z of ['12 Rippen', 'Länge: 25 cm']) expect(istSeitenzahl(z)).toBe(false);
  });
});

describe('Abschnitte', () => {
  it('kurze Titelfolie nach inhaltsreicher Folie beginnt einen Abschnitt', () => {
    const b = bereinigeSeiten(testFolien());
    expect(erkenneAbschnittStarts(b)).toEqual([1, 22, 28]);
    const a = abschnitteAus(b, [1, 22, 28]);
    expect(a.map((x) => [x.start, x.ende, x.titel])).toEqual([[1, 21, 'Beispiel-Unterlage - Folie 1'], [22, 27, 'Speiseröhre'], [28, 31, 'Dickdarm']]);
  });

  it('übernimmt verschobene Grenzen', () => {
    const b = bereinigeSeiten(testFolien());
    expect(abschnitteAus(b, [21, 28]).map((x) => x.start)).toEqual([1, 21, 28]);
  });
});

describe('Dubletten', () => {
  it('gleicher Text oder Jaccard ≥ 0,85', () => {
    const d = findeDubletten([
      { seite: 1, zeilen: ['Magen', 'Länge: 25 cm'] },
      { seite: 2, zeilen: ['magen', 'länge 25 cm!'] },
      { seite: 3, zeilen: ['eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf'] },
      { seite: 4, zeilen: ['eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn'] },
      { seite: 5, zeilen: ['eins zwei drei vier fünf'] },
    ]);
    expect([...d]).toEqual([[2, 1], [4, 3]]);
    expect(jaccard(woerter('a b c'), woerter('a b d'))).toBeCloseTo(0.5);
  });

  it('findet die Dublette im Test-PDF', () => {
    expect([...findeDubletten(bereinigeSeiten(testFolien()))]).toEqual([[26, 24]]);
  });
});

describe('Regeln', () => {
  it('Pfeil: A → B und A -> B, auf Wunsch auch umgekehrt', () => {
    expect(regelPfeil(['Magen → Gaster', '• Leber -> Hepar'], true).map((k) => [k.vorne, k.hinten])).toEqual([
      ['Fachbegriff für Magen?', 'Gaster'], ['Was bedeutet Gaster?', 'Magen'],
      ['Fachbegriff für Leber?', 'Hepar'], ['Was bedeutet Hepar?', 'Leber'],
    ]);
    expect(regelPfeil(['Magen → Gaster'], false)).toHaveLength(1);
    expect(regelPfeil(['Ablauf: Kauen → Schlucken → Verdauen hat viele Schritte und noch mehr Text dazu'], false)).toHaveLength(0);
  });

  it('Klammer: nur in Aufzählungen, keine Zahlen oder Abkürzungen', () => {
    expect(regelKlammer(['• Speiseröhre (Ösophagus)'], false).map((k) => k.hinten)).toEqual(['Ösophagus']);
    expect(regelKlammer(['Magen (Gaster)', 'Leber (Hepar)'], false)).toHaveLength(2);
    expect(regelKlammer(['Der Magen liegt links (Gaster)'], false)).toHaveLength(0);
    expect(regelKlammer(['• Länge (ca. 25 cm)', '• Beispiel (z. B. Magen)'], false)).toHaveLength(0);
  });

  it('Steckbrief: Feld: Wert unter Organ-Überschrift als Lückentext', () => {
    const k = regelSteckbrief(['Ösophagus', 'Länge: 25–30 cm', 'Durchmesser: 2 cm']);
    expect(k.map((x) => x.vorne)).toEqual(['Länge des Ösophagus: {{c1::25–30 cm}}', 'Durchmesser des Ösophagus: {{c1::2 cm}}']);
    expect(regelSteckbrief(['Speiseröhre', 'Länge: 25 cm', 'Lage: hinten'])[0]!.vorne).toBe('Länge der Speiseröhre: {{c1::25 cm}}');
    expect(regelSteckbrief(['Ösophagus', 'Länge: 25 cm'])).toHaveLength(0);
    expect(genitivArtikel('Leber')).toBe('der');
    expect(genitivArtikel('Magen')).toBe('des');
  });

  it('Aufzählung: Überschrift + 2 bis 8 Punkte', () => {
    const k = regelAufzaehlung(['Hauptaufgaben des Dickdarms', '• Wasser resorbieren', '• Stuhl eindicken']);
    expect(k).toEqual([{ regel: 'aufzaehlung', typ: 'basic', vorne: 'Nenne: Hauptaufgaben des Dickdarms', hinten: 'Wasser resorbieren\nStuhl eindicken' }]);
    expect(regelAufzaehlung(['Titel', '• nur einer'])).toHaveLength(0);
    expect(regelAufzaehlung(['Titel', ...Array.from({ length: 9 }, (_, i) => `• P${i}`)])).toHaveLength(0);
  });

  it('Reihenfolge nur bei passender Überschrift', () => {
    expect(regelReihenfolge(['Engstellen der Speiseröhre (von oben nach unten)', '1. Ringknorpelenge', '2. Aortenenge', '3. Zwerchfellenge'])[0])
      .toMatchObject({ typ: 'reihenfolge', elemente: ['Ringknorpelenge', 'Aortenenge', 'Zwerchfellenge'] });
    expect(regelReihenfolge(['Lieblingsessen', '1. Pizza', '2. Nudeln'])).toHaveLength(0);
    expect(regelAufzaehlung(['Lieblingsessen', '1. Pizza', '2. Nudeln'])).toHaveLength(1);
  });

  it('Fragen auf Wiederholungsfolien', () => {
    expect(regelFragen(['Wiederholungsfragen', 'Was ist der Ösophagus?', 'Kein Satz'])).toEqual([
      { regel: 'frage', typ: 'basic', vorne: 'Was ist der Ösophagus?', hinten: '', hinweis: 'Antwort ergänzen' },
    ]);
    expect(regelFragen(['Magen', 'Was ist der Magen?'])).toHaveLength(0);
  });
});

describe('Vorschläge aus dem Test-PDF', () => {
  const e = schlageKartenVor(testFolien(), { umgekehrt: true });
  const nachRegel = (r: string) => e.vorschlaege.filter((v) => v.regel === r);

  it('erzeugt die erwarteten Vorschläge je Regel', () => {
    expect(nachRegel('pfeil').map((v) => v.vorne)).toEqual([
      'Fachbegriff für Magen?', 'Was bedeutet Gaster?', 'Fachbegriff für Dünndarm?', 'Was bedeutet Enteron?',
      'Fachbegriff für Leber?', 'Was bedeutet Hepar?']);
    expect(nachRegel('klammer').map((v) => v.hinten)).toEqual(['Ösophagus', 'Speiseröhre', 'Pharynx', 'Rachen', 'Epiglottis', 'Kehldeckel']);
    expect(nachRegel('steckbrief').map((v) => [v.vorne, v.seiten])).toEqual([
      ['Länge des Ösophagus: {{c1::25–30 cm}}', [24, 26]],
      ['Durchmesser des Ösophagus: {{c1::2 cm}}', [24, 26, 27]],
      ['Lage des Ösophagus: {{c1::hinter der Luftröhre}}', [24, 26]],
      ['Länge des Ösophagus: {{c1::30 cm}}', [27]],
    ]);
    expect(nachRegel('aufzaehlung').map((v) => [v.vorne, v.seiten])).toEqual([['Nenne: Hauptaufgaben des Dickdarms', [29]]]);
    expect(nachRegel('reihenfolge').map((v) => [v.elemente, v.seiten])).toEqual([
      [['Ringknorpelenge', 'Aortenenge', 'Zwerchfellenge'], [25]],
      [['Mukosa', 'Submukosa', 'Muskularis', 'Serosa'], [31]],
    ]);
    expect(nachRegel('frage').map((v) => v.vorne)).toEqual(['Was ist der Ösophagus?', 'Welche Aufgaben hat der Dickdarm?']);
    expect(e.vorschlaege).toHaveLength(21);
  });

  it('Seitenangaben und Abschnitte stimmen', () => {
    expect(nachRegel('pfeil')[0]!.seiten).toEqual([21]);
    expect(nachRegel('klammer')[0]).toMatchObject({ seiten: [23], abschnitt: 'Speiseröhre' });
    expect(nachRegel('frage')[0]).toMatchObject({ seiten: [30], abschnitt: 'Dickdarm' });
  });

  it('erkennt den Widerspruch und verknüpft beide Karten', () => {
    expect(e.konflikte).toEqual([{ schluessel: expect.any(String), thema: 'Länge des Ösophagus',
      aussagen: [{ text: 'Länge: 25–30 cm', seite: 24 }, { text: 'Länge: 30 cm', seite: 27 }] }]);
    const verknuepft = e.vorschlaege.filter((v) => v.konflikt === e.konflikte[0]!.schluessel);
    expect(verknuepft.map((v) => v.vorne)).toEqual(['Länge des Ösophagus: {{c1::25–30 cm}}', 'Länge des Ösophagus: {{c1::30 cm}}']);
  });

  it('sammelt das Glossar aus den Begriffspaaren', () => {
    expect(e.glossar.map((g) => [g.deutsch, g.fachbegriff, g.seiten])).toEqual([
      ['Magen', 'Gaster', [21]], ['Dünndarm', 'Enteron', [21]], ['Leber', 'Hepar', [21]],
      ['Speiseröhre', 'Ösophagus', [23]], ['Rachen', 'Pharynx', [23]], ['Kehldeckel', 'Epiglottis', [23]],
    ]);
  });

  it('Seitenbereich und abgeschaltete Umkehrung', () => {
    const teil = schlageKartenVor(testFolien(), { umgekehrt: false, von: 21, bis: 23 });
    expect(teil.vorschlaege.map((v) => v.regel)).toEqual(['pfeil', 'pfeil', 'pfeil', 'klammer', 'klammer', 'klammer']);
    expect(teil.abschnittStarts).toEqual([21, 22]);
  });

  it('Schlüssel sind stabil (gleiche Eingabe → gleiche IDs)', () => {
    const nochmal = schlageKartenVor(testFolien(), { umgekehrt: true });
    expect(nochmal.vorschlaege.map((v) => v.schluessel)).toEqual(e.vorschlaege.map((v) => v.schluessel));
    expect(new Set(e.vorschlaege.map((v) => v.schluessel)).size).toBe(21);
  });
});
