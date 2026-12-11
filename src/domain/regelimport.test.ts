import {
  abschnitteAus, bereinigeSeiten, erkenneAbschnitte, erkenneAbschnittStarts, findeDubletten, findeFusszeilen, fuegeFolgezeilenZusammen,
  genitivArtikel, istFachbegriff, istSeitenzahl, jaccard, organAusTitel, regelAufzaehlung, regelFragen, regelKlammer, regelPfeil,
  regelReihenfolge, regelSteckbrief, regelUnterpunkte, schlageKartenVor, stationsTitel, titelfolienTitel, woerter, zeilenKern,
} from './regelimport';
import { stueckeZuZeilen } from './textzeilen';
import { strukturFolien, testFolien } from '../test/hilfen';


describe('Textzeilen aus pdf.js-Stücken', () => {
  it('gruppiert nach Grundlinie, sortiert von oben nach unten und von links nach rechts', () => {
    expect(stueckeZuZeilen([
      { str: 'Länge:', x: 60, y: 440, hoehe: 16, breite: 50 },
      { str: '', x: 60, y: 440, hoehe: 0, breite: 0 },
      { str: 'Titel', x: 60, y: 500, hoehe: 28, breite: 80 },
      { str: '25 cm', x: 115, y: 441, hoehe: 16, breite: 40 },
      { str: '18', x: 560, y: 120, hoehe: 120, breite: 130 },
    ]).map((z) => z.text)).toEqual(['Titel', 'Länge: 25 cm', '18']);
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
    // „Beispiel-Unterlage - Folie n“ steht mit wechselnder Nummer auf 20 von 31 Seiten → Fußzeile (B1)
    expect(a.map((x) => [x.start, x.ende, x.titel])).toEqual([[1, 21, 'Ab Seite 1'], [22, 27, 'Speiseröhre'], [28, 31, 'Dickdarm']]);
  });

  it('übernimmt verschobene Grenzen', () => {
    const b = bereinigeSeiten(testFolien());
    expect(abschnitteAus(b, [21, 28]).map((x) => x.start)).toEqual([1, 21, 28]);
  });
});

describe('Dubletten', () => {
  it('gleicher Text oder Jaccard ≥ 0,85', () => {
    const d = findeDubletten([
      { seite: 1, zeilen: ['Magen', 'Länge: 25 cm', 'Lage: links oben'] },
      { seite: 2, zeilen: ['magen', 'länge 25 cm!', 'lage links oben'] },
      { seite: 3, zeilen: ['eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf'] },
      { seite: 4, zeilen: ['eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn'] },
      { seite: 5, zeilen: ['eins zwei drei vier fünf'] },
    ]);
    // B13: die Seite mit mehr Text ist das Original (Containment), damit nichts verloren geht
    expect([...d]).toEqual([[2, 1], [3, 4]]);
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
    expect(k).toEqual([{ regel: 'aufzaehlung', typ: 'basic', vorne: 'Nenne: Hauptaufgaben des Dickdarms', hinten: 'Wasser resorbieren\nStuhl eindicken',
      muster: 'hauptaufgaben des dickdarms', quellzeilen: ['Hauptaufgaben des Dickdarms', '• Wasser resorbieren', '• Stuhl eindicken'] }]);
    expect(regelAufzaehlung(['Titel', '• nur einer'])).toHaveLength(0);
    expect(regelAufzaehlung(['Titel', ...Array.from({ length: 9 }, (_, i) => `• P${i}`)])).toHaveLength(0);
  });

  it('Reihenfolge bei passender Überschrift oder nummerierten Punkten (B11)', () => {
    expect(regelReihenfolge(['Engstellen der Speiseröhre (von oben nach unten)', '1. Ringknorpelenge', '2. Aortenenge', '3. Zwerchfellenge'])[0])
      .toMatchObject({ typ: 'reihenfolge', elemente: ['Ringknorpelenge', 'Aortenenge', 'Zwerchfellenge'] });
    expect(regelReihenfolge(['Lieblingsessen', '• Pizza', '• Nudeln'])).toHaveLength(0);
    expect(regelAufzaehlung(['Lieblingsessen', '• Pizza', '• Nudeln'])).toHaveLength(1);
    // Phase 3 (B11): nummerierte Punkte sind ein Reihenfolge-Signal
    expect(regelReihenfolge(['Lieblingsessen', '1. Pizza', '2. Nudeln'])).toHaveLength(1);
    expect(regelAufzaehlung(['Lieblingsessen', '1. Pizza', '2. Nudeln'])).toHaveLength(0);
  });

  it('Fragen auf Wiederholungsfolien', () => {
    expect(regelFragen(['Wiederholungsfragen', 'Was ist der Ösophagus?', 'Kein Satz'])).toEqual([
      { regel: 'frage', typ: 'basic', vorne: 'Was ist der Ösophagus?', hinten: '', hinweis: 'Antwort ergänzen', quellzeilen: ['Was ist der Ösophagus?'] },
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

// ---------- Phase 3: Regel-Import 2.0 (Befunde B1–B13 an erfundenen Struktur-Seiten) ----------

describe('Regel-Import 2.0 am Struktur-Testdokument', () => {
  const roh = strukturFolien();
  const e = schlageKartenVor(roh, { umgekehrt: true });
  const regel = (r: string) => e.vorschlaege.filter((v) => v.regel === r);
  const vorne = (r: string) => regel(r).map((v) => v.vorne);

  it('B1: Fußzeilen mit wechselnder Seitenzahl und als gemeinsamer Anfang verschwinden', () => {
    expect(zeilenKern('Kurs OTA 24 Modul GI L 7/22 12')).toBe('kurs ota 24 modul gi l');
    expect(zeilenKern('Kurs OTA 24 Modul GI L 7 13')).toBe('kurs ota 24 modul gi l');
    const f = findeFusszeilen(roh);
    expect([...f.kerne].sort()).toEqual(['kurs ota 24 modul gi l', 'kurs ota 24 modul gi teil ii']);
    const alle = e.seiten.flatMap((s) => s.zeilen).join('\n');
    expect(alle).not.toMatch(/Kurs OTA/);
    expect(e.abschnitte.some((a) => /kurs|modul/i.test(a.titel))).toBe(false);
    expect(e.vorschlaege.some((v) => /Kurs OTA/.test(`${v.vorne} ${v.hinten ?? ''}`))).toBe(false);
  });

  it('B2/B3: genau die vorgesehenen Abschnitte und zwei Foliensätze', () => {
    expect(e.foliensaetze.map((f) => [f.start, f.ende, f.titel])).toEqual([[1, 22, 'Verdauungstrakt – Teil I'], [23, 34, 'Verdauungstrakt – Teil II']]);
    expect(e.abschnitte.map((a) => [a.start, a.ende, a.titel, a.foliensatz])).toEqual([
      [1, 2, 'Verdauungstrakt – Teil I', 0], [3, 8, 'Mundhöhle', 0], [9, 22, 'Speiseröhre', 0],
      [23, 25, 'Speiseröhre', 1], [26, 34, 'Magen', 1],
    ]);
    expect(stationsTitel('Verdauungstrakt – Teil II')).toBe('Verdauungstrakt');
    expect(stationsTitel('Magen (Fortsetzung)')).toBe('Magen');
  });

  it('B2: keine Titel aus „Fragen?“, Agenda, Danke, Browser-Resten; großer Schriftgrad zählt', () => {
    for (const t of [['Fragen?'], ['Agenda'], ['Vielen Dank'], ['Ösophagus – Google Suche'], ['Lernziele']]) {
      expect(titelfolienTitel({ seite: 1, zeilen: t })).toBeNull();
    }
    expect(titelfolienTitel({ seite: 1, zeilen: ['Magen'] })).toBe('Magen');
    const klein = { seite: 2, zeilen: ['Magen'], layout: [{ x: 50, h: 18 }] };
    const gross = { seite: 3, zeilen: ['Darm'], layout: [{ x: 50, h: 40 }] };
    expect(titelfolienTitel(klein, 18)).toBeNull();
    expect(titelfolienTitel(gross, 18)).toBe('Darm');
    const inhalt = (n: number) => ({ seite: n, zeilen: ['Text a', 'Text b', 'Text c'], layout: [{ x: 50, h: 18 }, { x: 50, h: 18 }, { x: 50, h: 18 }] });
    expect(erkenneAbschnitte([inhalt(1), klein, inhalt(4), gross, inhalt(5)]).map((a) => a.start)).toEqual([1, 3]);
  });

  it('B4: Richtung über Fachbegriff-Erkennung, unklar → eine neutrale Karte', () => {
    expect(vorne('pfeil')).toEqual(expect.arrayContaining(['Fachbegriff für Rachen?', 'Was bedeutet Pharynx?', 'Fachbegriff für Kehlkopf?',
      'Fachbegriff für Magen?', 'Fachbegriff für Zäpfchen?', 'Schluckakt → ?']));
    expect(vorne('pfeil')).not.toContain('Fachbegriff für Pharynx?');
    expect(regel('pfeil').find((v) => v.vorne === 'Fachbegriff für Rachen?')!.hinten).toBe('Pharynx');
    expect(regel('pfeil').filter((v) => v.vorne.startsWith('Schluckakt'))).toHaveLength(1);
    for (const t of ['Pharynx', 'Ösophagus', 'Truncus coeliacus', 'A. gastrica sinistra', 'Lig. teres', 'Uvula', 'Gaster', 'Cavum oris']) expect(istFachbegriff(t)).toBe(true);
    for (const t of ['Rachen', 'Kehlkopf', 'Magen', 'Ergebnis', 'Region', 'Zwischenraum', 'Thema']) expect(istFachbegriff(t)).toBe(false);
    expect(istFachbegriff('Schluckakt', { fach: new Set(), deutsch: new Set() })).toBe(false);
    expect(istFachbegriff('Deglutitio', { fach: new Set(['deglutitio']), deutsch: new Set() })).toBe(true);
  });

  it('B5: Beziehungen statt Begriffspaare, ohne Glossar', () => {
    const bez = regel('pfeil').filter((v) => v.kennzeichen === 'Beziehung');
    expect(bez.map((v) => [v.vorne, v.hinten])).toEqual([
      ['Wohin/wozu führt Aorta?', 'Rami …'], ['Wohin/wozu führt Truncus coeliacus?', 'Leber, Magen und Milz']]);
    expect(bez.every((v) => !v.begriff)).toBe(true);
    expect(e.vorschlaege.some((v) => v.vorne.includes('Paar 1'))).toBe(false);
    expect(e.glossar.map((g) => [g.deutsch, g.fachbegriff])).toEqual([
      ['Wange', 'Bucca'], ['Gaumen', 'Palatum'], ['Zunge', 'Lingua'], ['Rachen', 'Pharynx'], ['Kehlkopf', 'Larynx'], ['Magen', 'Gaster'], ['Zäpfchen', 'Uvula']]);
  });

  it('B6: unterteilte Steckbriefe – Teil gehört zum Schlüssel, kein falscher Widerspruch', () => {
    expect(vorne('steckbrief')).toEqual(expect.arrayContaining([
      'Länge der Pars cervicalis des Ösophagus: {{c1::5 cm}}', 'Länge der Pars thoracalis des Ösophagus: {{c1::16 cm}}',
      'Pars thoracalis des Ösophagus (arteriell): {{c1::Aa. oesophageales}}', 'Pars thoracalis des Ösophagus (venös): {{c1::Vv. oesophageales}}',
      'Lage des Magens: {{c1::linker Oberbauch}}']));
    expect(vorne('steckbrief').some((v) => /Abschnitte|Steckbrief|Gefäße/.test(v))).toBe(false);
    // genau ein (echter) Widerspruch: gleicher Teil, gleiches Feld, anderer Wert auf anderer Seite
    expect(e.konflikte.map((k) => [k.thema, k.aussagen.map((a) => a.seite).sort((x, y) => x - y)])).toEqual([['Länge des Ösophagus', [10, 14]]]);
  });

  it('B6: gleicher Schlüssel mit mehreren Werten auf einer Seite ist kein Widerspruch', () => {
    const r = schlageKartenVor([
      { seite: 1, zeilen: ['Magen', 'Länge: 25 cm', 'Breite: 10 cm', 'Länge: 5 cm'] },
      { seite: 2, zeilen: ['Magen', 'Länge: 30 cm', 'Breite: 10 cm'] },
    ], { umgekehrt: false });
    expect(r.konflikte).toEqual([]);
  });

  it('B7: Organname ohne Zusätze, Artikel aus Liste', () => {
    expect(organAusTitel('Ösophagus - Steckbrief')).toBe('Ösophagus');
    expect(organAusTitel('Pharynx (Rachen)')).toBe('Pharynx');
    expect(organAusTitel('Magen: Überblick')).toBe('Magen');
    expect(organAusTitel('Steckbrief Leber')).toBe('Leber');
    expect(organAusTitel('Ösophagus – Abschnitte')).toBe('Ösophagus');
    expect(genitivArtikel('Speiseröhre')).toBe('der');
    expect(genitivArtikel('Pankreas')).toBe('des');
    expect(genitivArtikel('Appendix')).toBe('der');
    expect(genitivArtikel('Pars cervicalis')).toBe('der');
  });

  it('B8: umbrochene Folgezeilen werden angehängt (klein beginnend oder eingerückt)', () => {
    expect(regel('aufzaehlung').find((v) => v.vorne === 'Nenne: Venöser Abfluss')!.hinten!.split('\n')[0])
      .toBe('Der untere Teil fließt in die V. gastrica sinistra ab und weiter zur Pfortader');
    expect(vorne('steckbrief')).toContain('Lage des Ösophagus: {{c1::hinter der Luftröhre und vor der Wirbelsäule}}');
    const s = fuegeFolgezeilenZusammen({ seite: 1, zeilen: ['Titel', '• Erster Punkt geht', 'Weiter hier', '• Zweiter', 'Neue Zeile'],
      layout: [{ x: 40, h: 20 }, { x: 50, h: 16 }, { x: 62, h: 16 }, { x: 50, h: 16 }, { x: 50, h: 16 }] });
    expect(s.zeilen).toEqual(['Titel', '• Erster Punkt geht Weiter hier', '• Zweiter', 'Neue Zeile']);
    expect(s.layout).toHaveLength(4);
  });

  it('B9: Überschrift ist kein umbrochener Satzrest; keine Karten aus Agenda, Überblick, Lernzielen', () => {
    expect(vorne('aufzaehlung')).toContain('Nenne: Aufbau der Mundhöhle');
    expect(vorne('aufzaehlung').some((v) => /Buccae|Agenda|Überblick|Lernziele/.test(v))).toBe(false);
    // Ein Punkt, der ein ganzer Satz ist (> 16 Wörter), macht keine „Nenne“-Karte mehr (2026-12-11).
    expect(vorne('aufzaehlung')).not.toContain('Nenne: Magensaft');
  });

  it('B10: zweispaltige Folien werden Spalte für Spalte gelesen', async () => {
    const { stueckeZuZeilen } = await import('./textzeilen');
    const st = (str: string, x: number, y: number) => ({ str, x, y, hoehe: 14, breite: str.length * 7 });
    const z = stueckeZuZeilen([
      st('Abschnitte', 60, 520),
      st('• Kolon', 60, 480), st('• Jejunum', 420, 480),
      st('• Caecum', 60, 450), st('• Ileum', 420, 450),
      st('• Sigmoid', 60, 420), st('• Duodenum', 420, 420),
    ], 720).map((x) => x.text);
    expect(z).toEqual(['Abschnitte', '• Kolon', '• Caecum', '• Sigmoid', '• Jejunum', '• Ileum', '• Duodenum']);
    // ohne wiederholte Lücke bleibt die Zeile ganz
    expect(stueckeZuZeilen([st('Links', 60, 300), st('ganz rechts', 600, 300)], 720).map((x) => x.text)).toEqual(['Links ganz rechts']);
  });

  it('B11: mehr Reihenfolgen und Fragen', () => {
    expect(regel('reihenfolge').map((v) => v.elemente)).toEqual(expect.arrayContaining([
      ['Ringknorpelenge', 'Aortenenge', 'Zwerchfellenge'],
      ['Pars superior', 'Pars descendens', 'Pars horizontalis', 'Pars ascendens'],
      ['Mukosa', 'Submukosa', 'Muskularis', 'Serosa']]));
    expect(vorne('frage').sort()).toEqual(['Welche Schicht fehlt der Speiseröhre?', 'Wie lang ist die Speiseröhre?']);
  });

  it('B12: Beschriftungsfolien werden Bild-Verdecken-Kandidaten', () => {
    expect(e.bildKandidaten).toEqual([{ seite: 15, text: 'Bitte beschriften Sie die Abbildung' }]);
    expect(e.vorschlaege.some((v) => v.seiten.includes(15))).toBe(false);
  });

  it('B13: fast gleiche Folie aus anderem Foliensatz ist Dublette, die Quelle nennt beide Seiten', () => {
    expect(e.dubletten).toEqual([{ seite: 10, original: 25 }]);
    expect(regel('steckbrief').find((v) => v.vorne.startsWith('Wand des Ösophagus'))!.seiten).toEqual([10, 25]);
  });

  it('„Warum?“: jede Karte nennt Regel und Quellzeilen, Muster für das Feedback', () => {
    for (const v of e.vorschlaege) {
      expect(v.quellzeilen.length).toBeGreaterThan(0);
      expect(typeof v.muster).toBe('string');
    }
    expect(regel('aufzaehlung').find((v) => v.vorne === 'Nenne: Aufgaben des Magens')!.muster).toBe('aufgaben des magens');
  });
});

// Lernzettel (Notizen-Export, Phase 3 Nachtrag): erfundene Zeilen im selben Aufbau wie echte Lernzettel.
describe('Lernzettel-Aufbau', () => {
  it('Dokumenttitel liefert nur das Thema', () => {
    expect(organAusTitel('Lernzettel A/P Blut')).toBe('Blut');
    expect(organAusTitel('Anatomie und Physiologie Auge')).toBe('Auge');
    expect(organAusTitel('Lernzettel A/P Fuß / Pes')).toBe('Fuß');
  });
  it('Steckbrief: unsicherer Genitiv → Kontext in Klammern, Aufzählungspunkte sind keine Teil-Überschrift', () => {
    expect(regelSteckbrief(['Lernzettel A/P Zellen', 'Granula:', '● Typ A: rote Körnchen', '● Typ B: blaue Körnchen']).map((k) => k.vorne))
      .toEqual(['Typ A (Granula, Zellen): {{c1::rote Körnchen}}', 'Typ B (Granula, Zellen): {{c1::blaue Körnchen}}']);
    expect(regelSteckbrief(['Testzellen', '● Bildung im Testgewebe', 'Reaktion: schnell', 'Dauer: kurz'])[0]!.vorne)
      .toBe('Reaktion (Testzellen): {{c1::schnell}}');
    expect(regelSteckbrief(['Testzellen', '● Wert = 5 Einheiten', 'Reaktion: schnell', 'Dauer: kurz'])[0]!.vorne)
      .toBe('Reaktion (Testzellen): {{c1::schnell}}');
    // Teil-Überschrift, die das Thema schon enthält, wiederholt es nicht
    expect(regelSteckbrief(['Lernzettel A/P Blut', 'Aufgaben des Blutes:', '● Schutz: Abwehr', '● Wärme: Verteilung'])[0]!.vorne)
      .toBe('Schutz (Aufgaben des Blutes): {{c1::Abwehr}}');
  });
  it('Klammer: Zusätze, Funktionsangaben und Sätze sind keine Begriffspaare', () => {
    expect(regelKlammer(['• Pflicht immer (auch nachts)'], false)).toHaveLength(0);
    expect(regelKlammer(['• Botenstoff A (Wachstum)', '• Botenstoff B (Schlaf)'], false)).toHaveLength(0);
    expect(regelKlammer(['• Liegt im Kanal (Canalis testis)'], false)).toHaveLength(0);
    expect(regelKlammer(['• Mittlere Testhaut (Tunica media)'], false).map((k) => k.hinten)).toEqual(['Tunica media']);
  });
});

describe('Lernzettel-Aufbau (Fortsetzung)', () => {
  it('mehrere Felder in einer Zeile werden getrennt; kleingeschriebene Zeilen sind keine Teil-Überschrift', () => {
    const k = regelSteckbrief(['Testsystem', 'Teil A: oben. Teil B: unten. Teil C: Mitte', 'Dauer: kurz']);
    expect(k.map((x) => x.steckbrief!.feld)).toEqual(['Teil A', 'Teil B', 'Teil C', 'Dauer']);
    expect(k[0]!.vorne).toBe('Teil A (Testsystem): {{c1::oben}}');
    expect(regelSteckbrief(['Testsystem', 'gebildet von', 'Typ A: rund', 'Typ B: eckig'])[0]!.vorne).toBe('Typ A (Testsystem): {{c1::rund}}');
  });
  it('eine andere Überschrift beendet den Teil', () => {
    const k = regelSteckbrief(['Ösophagus', 'Pars alpha', 'Länge: 3 cm', 'Breite: 1 cm', 'Besonderheiten:', '• rund', '• glatt', 'Farbe: rot']);
    expect(k.map((x) => x.steckbrief!.teil)).toEqual(['Pars alpha', 'Pars alpha', undefined]);
    expect(k[2]!.vorne).toBe('Farbe des Ösophagus: {{c1::rot}}');
    // Folgende Felder ohne Zwischenüberschrift behalten den Teil
    expect(regelSteckbrief(['Ösophagus', 'Pars alpha', 'Länge: 3 cm', '• Hinweis ohne Feld', 'Breite: 1 cm']).map((x) => x.steckbrief!.teil))
      .toEqual(['Pars alpha', 'Pars alpha']);
  });
});

describe('Seiten mit Abbildung', () => {
  it('Seite ohne Text (nur Fußzeile) im Abschnitt → Bild-Verdecken-Kandidat; Titelfolie und Regel-Treffer nicht', () => {
    const s = (seite: number, zeilen: string[]) => ({ seite, zeilen });
    const fuss = (n: number) => `Testkurs Modul X ${n}`;
    const seiten = [
      s(1, ['Testorgan', 'Aufbau:', '• Teil eins', '• Teil zwei', '• Teil drei', fuss(1)]),
      s(2, [fuss(2)]),
      s(3, ['• Testwort (Testus)', '• Zweitwort (Secundum)', fuss(3)]),
      s(4, ['Abb. 3: Testorgan von vorne', fuss(4)]),
    ];
    const e = schlageKartenVor(seiten, { umgekehrt: false });
    expect(e.bildKandidaten.map((b) => [b.seite, !!b.ohneText])).toEqual([[2, true], [4, true]]);
  });

  it('Überschrift + großes Bild → Kandidat „mit Abbildung“; Hintergrund, Vorlagen-Schmuck und Textseiten nicht', () => {
    const s = (seite: number, zeilen: string[], bild?: number) => ({ seite, zeilen, bild });
    const seiten = [
      s(1, ['Testorgan', 'Aufbau:', '• Teil eins', '• Teil zwei', '• Teil drei'], 0.05),
      s(2, ['Testorgan im Querschnitt'], 0.45),
      s(3, ['Lage des Testorgans'], 0.95), // Folienhintergrund
      s(4, ['Testgefäße von dorsal'], 0.3),
      s(5, ['Testnerv in der Übersicht'], 0.3),
      s(6, ['Testmuskel und Umgebung'], 0.3), // 0,3 auf 3 von 7 Seiten → Vorlage
      s(7, ['Längerer Fließtext ' + 'mit vielen Wörtern '.repeat(12)], 0.5),
    ];
    const e = schlageKartenVor(seiten, { umgekehrt: false });
    const mitBild = e.bildKandidaten.filter((b) => b.mitBild);
    expect(mitBild.map((b) => b.seite)).toEqual([2]);
    expect(mitBild[0]?.text).toBe('Testorgan im Querschnitt (mit Abbildung)');
  });

  it('ohne gemessene Bilder (ältere Seitentexte) bleibt alles wie bisher', () => {
    const e = schlageKartenVor([{ seite: 1, zeilen: ['Testorgan im Querschnitt'] }, { seite: 2, zeilen: ['Noch eine Überschrift'] }], { umgekehrt: false });
    expect(e.bildKandidaten.filter((b) => b.mitBild)).toEqual([]);
  });
});

describe('Aufzählung mit Kontext', () => {
  it('allgemeine Überschrift bekommt das Thema, Dokumenttitel wird zum Thema', () => {
    const vorne = (z: string[]) => regelAufzaehlung(z).map((k) => k.vorne);
    expect(vorne(['Testorgan', 'Lage:', '• oben', '• hinten'])).toEqual(['Nenne: Lage (Testorgan)']);
    expect(vorne(['Lernzettel A/P Testorgan', 'Teilbereich X', 'Funktion:', '• Schutz', '• Transport'])).toEqual(['Nenne: Funktion (Teilbereich X)']);
    expect(vorne(['Lernzettel A/P Testorgan', '• eins', '• zwei'])).toEqual(['Nenne: Testorgan']);
    expect(vorne(['Lernzettel A/P Testorgan', 'Einleitung', '• eins', '• zwei'])).toEqual(['Nenne: Einleitung']);
    expect(vorne(['Aufgaben des Testorgans', '• eins', '• zwei'])).toEqual(['Nenne: Aufgaben des Testorgans']);
  });
  it('Satz als Überschrift ohne „Nenne:“, Zwischenüberschrift ist kein Punkt', () => {
    expect(regelAufzaehlung(['Das erledigt vor allem der vordere Teil mit seinen beiden kleinen Klappen:', '• eins', '• zwei']).map((k) => k.vorne))
      .toEqual(['Das erledigt vor allem der vordere Teil mit seinen beiden kleinen Klappen:']);
    const k = regelAufzaehlung(['Aufbau des Testorgans', '• Hülle aus Gewebe', '• Kern aus Masse', '• Bestandteile:']);
    expect(k.map((x) => x.hinten)).toEqual(['Hülle aus Gewebe\nKern aus Masse']);
    expect(regelAufzaehlung(['Testorgan', '• eins', '• Bestandteile:'])).toEqual([]);
  });
  it('Fragewort-Felder, Wert in Klammern, Modulnummer im Titel', () => {
    const k = regelSteckbrief(['M9 Testkrankheiten', 'Krankheit X', '• Was: Entzündung der Testwand', '• Warum: unbekannte Ursache', '• Lage: (hinter der Testwand)']);
    expect(k.map((x) => x.vorne)).toEqual([
      'Was ist das (Krankheit X, Testkrankheiten): {{c1::Entzündung der Testwand}}',
      'Ursache (Krankheit X, Testkrankheiten): {{c1::unbekannte Ursache}}',
      'Lage (Krankheit X, Testkrankheiten): {{c1::hinter der Testwand}}',
    ]);
    expect(regelAufzaehlung(['M9 Testorgan', '• eins', '• zwei']).map((x) => x.vorne)).toEqual(['Nenne: Testorgan']);
  });
  it('einzelne Schicht ist keine Reihenfolge, Klammerliste macht keinen Satz', () => {
    expect(regelReihenfolge(['Testschicht', '• enthält Zellen', '• schützt'])).toEqual([]);
    expect(regelReihenfolge(['Schichten der Testwand', '• innen', '• mitte', '• außen'])).toHaveLength(1);
    expect(regelAufzaehlung(['Testdarm (Teil eins, Teil zwei, Teil drei, Teil vier, Teil fünf)', '• eins', '• zwei']).map((x) => x.vorne))
      .toEqual(['Nenne: Testdarm (Teil eins, Teil zwei, Teil drei, Teil vier, Teil fünf)']);
  });
  it('„X sind: …“ ist kein Steckbrief-Feld', () => {
    const k = regelSteckbrief(['Testorgan', '• Länge: 10 cm', '• Wichtige Teile sind: A, B und C', '• Gewicht: 30 g']);
    expect(k.map((x) => x.steckbrief?.feld)).toEqual(['Länge', 'Gewicht']);
  });
});

// 2026-12-11 (Kilian: „Karten aus PDFs sehr schlecht“): Unterpunkte aus dem Einzug (Lernzettel aus iOS-Notizen:
// Punkt bei x 24, Umbruch bei x 41, Unterpunkt bei x 58 ohne eigenes Zeichen). Erfundene Inhalte.
describe('Unterpunkte und Erklärungen', () => {
  const seite = (zeilen: [number, string][]) => fuegeFolgezeilenZusammen({ seite: 1, zeilen: zeilen.map((z) => z[1]), layout: zeilen.map((z) => ({ x: z[0], h: 12 })) });
  const lz = seite([
    [24, 'Testdrüse (Glandula testis)'],
    [24, '● Schützt das Testorgan vor Kälte und'],
    [41, 'Trockenheit'],
    [24, '● Bildet mithilfe von:'],
    [58, 'Alphazellen (zähes Sekret)'],
    [58, 'Betazellen'],
    [24, '● Kapsel (Capsula): fest, weiß'],
    [58, 'Schutz vor Druck'],
    [24, '● Engstelle = Isthmus, Weitung = Ampulle'],
    [24, '● Feinbau'],
    [58, 'nur unter dem Mikroskop sichtbar'],
  ]);

  it('trennt Unterpunkte vom Umbruch', () => {
    expect(lz.zeilen).toEqual(['Testdrüse (Glandula testis)', '● Schützt das Testorgan vor Kälte und Trockenheit', '● Bildet mithilfe von:',
      '⤷ Alphazellen (zähes Sekret)', '⤷ Betazellen', '● Kapsel (Capsula): fest, weiß', '⤷ Schutz vor Druck',
      '● Engstelle = Isthmus, Weitung = Ampulle', '● Feinbau', '⤷ nur unter dem Mikroskop sichtbar']);
  });

  it('macht aus Unterpunkten, „A: B“ und „A = B“ eigene kleine Karten', () => {
    const k = regelUnterpunkte(lz.zeilen);
    const text = k.map((x) => `${x.regel}|${x.vorne}|${x.hinten ?? ''}`);
    expect(text).toContain('unterpunkte|Testdrüse (Glandula testis) – Bildet mithilfe von …|Alphazellen (zähes Sekret)\nBetazellen');
    expect(text).toContain('definition|Kapsel (Capsula) (Testdrüse (Glandula testis)): {{c1::fest, weiß, Schutz vor Druck}}|');
    expect(text).toContain('definition|Testdrüse (Glandula testis): Engstelle = {{c1::Isthmus}}|');
    expect(text).toContain('definition|Testdrüse (Glandula testis): Weitung = {{c1::Ampulle}}|');
    expect(text).toContain('unterpunkte|Testdrüse (Glandula testis) – Feinbau?|nur unter dem Mikroskop sichtbar');
  });

  it('„Nenne“ nur mit vollständigen kurzen Punkten', () => {
    const k = regelAufzaehlung(lz.zeilen);
    expect(k).toHaveLength(1);
    // „Bildet mithilfe von:“ ist nur ein Satzanfang, „A = B“ hat eigene Karten, das Feld zählt mit seinem Namen
    expect(k[0]!.hinten).toBe('Schützt das Testorgan vor Kälte und Trockenheit\nKapsel (Capsula)\nFeinbau');
    // ein ganzer Satz als Punkt → keine „Nenne“-Karte
    expect(regelAufzaehlung(['Thema', '• kurz', `• ${'Wort '.repeat(20)}`])).toHaveLength(0);
  });

  it('nummerierte „A = B“-Liste ist keine Reihenfolge, sondern einzelne Lückentexte', () => {
    const z = ['Testmuskeln', '1. M. alpha = nach oben', '2. M. beta = nach unten', '3. M. gamma = nach außen'];
    expect(regelReihenfolge(z)).toHaveLength(0);
    expect(regelUnterpunkte(z).map((x) => x.vorne)).toEqual(['Testmuskeln: M. alpha = {{c1::nach oben}}', 'Testmuskeln: M. beta = {{c1::nach unten}}', 'Testmuskeln: M. gamma = {{c1::nach außen}}']);
  });

  it('Unterpunkte unter einer Überschrift-Zeile sind keine Reihenfolge', () => {
    const s = seite([[24, 'Testschichten'], [24, 'Innenschicht:'], [58, 'Tunica testis'], [58, 'Glatte Testzellen']]);
    expect(regelReihenfolge(s.zeilen)).toHaveLength(0);
    expect(regelUnterpunkte(s.zeilen).map((x) => x.vorne)).toEqual(['Testschichten – Innenschicht …']);
  });
});
