# Bauauftrag Phase 2: Aus dem Prototyp wird eine vollwertige Lern-App

Stand: 2026-12-09 · Auftraggeber: Kilian · Baut auf Phase 1 auf (`docs/BAUAUFTRAG_PHASE1.md`, `CLAUDE.md`).
Alle Entscheidungen aus Phase 1 in `CLAUDE.md` gelten weiter, außer dieser Auftrag ändert sie ausdrücklich.

## So startest du Claude Code

> Lies docs/BAUAUFTRAG_PHASE2.md und CLAUDE.md vollständig. Ergänze CLAUDE.md um die neuen Regeln, plane die Meilensteine M7 bis M15 und setze sie nacheinander um. Nach jedem Meilenstein: lint, Unit- und E2E-Tests grün, kurzer Bericht, Commit. Frag mich, wenn eine Anforderung unklar ist, statt zu raten.

---

## 1. Ziel

Phase 1 kann Karten aus einem fertigen Paket lernen. Phase 2 macht daraus eine App, die man auch ohne vorbereitetes Paket täglich nutzen will:

1. **Eigene Unterlagen werden zu Karten** (Regeln, von Hand, optional per KI).
2. **Gezielt auf Prüfungen hinarbeiten** (Prüfungskalender, Probeklausur, Schwächen).
3. **Wissen finden und verstehen** (Volltextsuche, Glossar, KI-Erklärungen).
4. **Fortschritt sehen** (Statistik, Kartenübersicht).
5. **Bilder lernen** (Bild-Verdecken für Instrumente und Anatomie).

## 2. Geänderte und neue Regeln

- **Netzwerk:** weiterhin keine Aufrufe zur Laufzeit, **mit einer Ausnahme:** Wenn der Nutzer die KI in den Einstellungen einschaltet und einen API-Schlüssel hinterlegt, darf die App `https://api.anthropic.com` aufrufen, und nur dann. Der bestehende E2E-Netzwerktest bleibt für den Zustand „KI aus“ unverändert grün; ein zweiter Test prüft, dass mit KI an ausschließlich diese Adresse angesprochen wird (gemockt, kein echter Schlüssel in Tests).
- **Kosten:** Monatsdeckel **5 €** (Standard, änderbar). Ist er erreicht, sind alle KI-Funktionen bis zum Monatsersten gesperrt, mit klarer Meldung.
- **Inhalte:** weiterhin keine Lerninhalte im Repository. Testdaten bleiben erfunden.
- **Alle Karten, egal welcher Herkunft** (`regel`, `hand`, `ki`), landen zuerst in der Prüf-Warteschlange, außer der Nutzer erstellt sie selbst von Hand (`hand` ist sofort `geprueft`).
- Neue Abhängigkeiten sind erlaubt, wenn sie klein sind und offline laufen; vorgeschlagen: `minisearch` (Volltextsuche). Kein Anthropic-SDK nötig, `fetch` reicht.

## 3. Funktionen

### 3.1 Regel-Import aus PDF (M7)

Ziel: Nach dem PDF-Import schlägt die App ohne KI Karten vor.

- Text je Seite mit pdf.js auslesen und in einer neuen Tabelle `seitentexte` speichern (`dokumentId`, `seite`, `text`, `zeilen[]`).
- **Bereinigen:** Zeilen, die auf mehr als 30 % der Seiten gleich vorkommen (Fußzeilen wie „Kurs ATA/OTA L 25“), und reine Seitenzahlen entfernen. Zeilen, die mit „Quelle:“ beginnen oder nur eine URL sind, entfernen.
- **Foliensätze erkennen:** eine Seite mit höchstens 2 Zeilen Text nach einer inhaltsreichen Seite, deren Text als Titel taugt, beginnt einen neuen Abschnitt. Ergebnis als Vorschlag anzeigen, Nutzer kann Grenzen verschieben.
- **Dubletten:** Seiten mit gleichem normalisiertem Text (Kleinschreibung, Leerzeichen, Satzzeichen weg) oder Jaccard-Ähnlichkeit der Wortmengen ≥ 0,85 gelten als Dublette; Karten werden nur aus der ersten erzeugt, die Quelle nennt alle Seiten.
- **Regeln** (jede als eigene, getestete Funktion):
  | Muster | Beispiel | Karte |
  | --- | --- | --- |
  | `A → B` oder `A -> B` | „Magen → Gaster“ | basic: „Fachbegriff für Magen?“ → „Gaster“ (und umgekehrt als zweite Karte, abschaltbar) |
  | `Wort (Fachbegriff)` in Aufzählung | „Speiseröhre (Ösophagus)“ | basic wie oben |
  | Steckbrief `Feld: Wert` unter einer Organ-Überschrift | „Länge: 25–30 cm“ | cloze: „Länge des Ösophagus: {{c1::25–30 cm}}“ |
  | Überschrift + 2 bis 8 Aufzählungspunkte | „Hauptaufgaben des Dickdarms“ | basic: „Nenne: Hauptaufgaben des Dickdarms“ → Liste |
  | Nummerierte oder „von oben nach unten“-Liste | „Ringknorpelenge / Aortenenge / Zwerchfellenge“ | reihenfolge (nur wenn die Überschrift Reihenfolge nahelegt: Abschnitte, Engstellen, Schichten, Ablauf) |
  | Zeile endet mit „?“ auf einer Folie „Wiederholungsfragen“ | „Was ist der Ösophagus?“ | basic mit leerer Rückseite und Hinweis „Antwort ergänzen“ |
- **Widersprüche finden:** Gleiches Organ und gleiches Steckbrief-Feld mit unterschiedlichem Wert auf verschiedenen Seiten → `Konflikt` anlegen und mit den Karten verknüpfen.
- **Glossar:** Alle Begriffspaare aus den ersten beiden Regeln wandern zusätzlich in eine Tabelle `glossar` (`deutsch`, `fachbegriff`, `seiten`).
- Bildschirm „Karten vorschlagen“ im Dokument: Seitenbereich wählen, Vorschau der Vorschläge nach Regel gruppiert, Station zuordnen (neue Station anlegbar), alles oder einzeln in die Prüf-Warteschlange.
- Testdaten: erfundenes Beispiel-PDF in `testdaten/` um Folien mit allen Mustern, einer Fußzeile, einer Dublette und einem Widerspruch erweitern.

### 3.2 Eigene Karten von Hand (M8)

- Knopf „Neue Karte“ überall dort, wo eine Folie sichtbar ist, und im Kartenbrowser.
- Editor für alle Kartentypen inklusive Vorschau. Auf großen Bildschirmen Folie daneben.
- **Text von der Folie übernehmen:** pdf.js-Textebene einblenden; markierter Text landet per Knopf in Vorder- oder Rückseite.
- **Lückentext per Antippen:** im Cloze-Editor ein Wort antippen → wird zur nächsten Lücke `{{cN::…}}`.
- **Kartenbrowser:** Liste aller Karten mit Filtern (Station, Typ, Status, Herkunft, „hat Konflikt“), Suche im Kartentext, Sammelaktionen (Station ändern, verwerfen, zurück in Warteschlange).
- **Rückgängig:** letzte Bewertung in der Lernsitzung zurücknehmen (Lernereignis wird nicht gelöscht, sondern durch ein Ereignis `storniert: <id>` neutralisiert, damit der Abgleich konfliktfrei bleibt; FSRS-Neuberechnung ignoriert stornierte Ereignisse).

### 3.3 Bild-Verdecken (M9)

- Quelle: Ausschnitt einer PDF-Seite (Rahmen ziehen) oder Foto/Bild vom Gerät.
- Bild als `ArrayBuffer` (JPEG/WebP, max. 1600 px lange Kante) in Tabelle `bilder`.
- Mit Finger oder Stift Rechtecke über Beschriftungen ziehen, verschieben, löschen; optional Text je Rechteck.
- Neuer Kartentyp `bildverdecken`: jedes Rechteck ist eine eigene Abfrage (`karteId#o1`, `#o2` … wie bei Cloze). Modus je Karte: „eins verdecken, Rest sichtbar“ oder „alle verdecken, eins abfragen“.
- In Kartenpaket-Schema und Lernstand-Export aufnehmen (Bilder im ZIP unter `bilder/<id>.webp`).

### 3.4 Volltextsuche und Glossar (M10)

- Suchfeld oben auf jedem Bildschirm (Lupe), Ergebnisse gruppiert: Karten, Folien (mit Textausschnitt und Treffermarkierung), Glossar.
- Index mit `minisearch`, deutsch-tauglich (Kleinschreibung, Umlaute gleichsetzen: ä=ae, ß=ss; Präfixsuche; Tippfehler-Toleranz 1).
- Tippen auf einen Folientreffer öffnet die Folie an der Stelle.
- Glossar-Bildschirm: alphabetisch, beidseitig suchbar, Knopf „als Karte“.

### 3.5 Prüfungskalender (M11)

- Tabelle `pruefungen`: `id`, `titel`, `art` (`schulklausur` | `zwischenpruefung` | `staatlich_schriftlich` | `staatlich_muendlich` | `staatlich_praktisch` | `sonstige`), `datum`, `uhrzeit?`, `ort?`, `notiz?`, `stationIds[]`, `ergebnis?` (Note oder Text), `geaendertAm`.
- Bildschirm „Prüfungen“: Liste nach Datum, Anlegen/Bearbeiten, Stoff zuordnen (Lernpfade oder einzelne Stationen).
- **Heute-Bildschirm:** nächste Prüfung mit Countdown in Tagen und „Stoff bereit: x %“ (Anteil sicherer Karten der zugeordneten Stationen).
- **Lernplan:** Neue Karten der zugeordneten Stationen werden bevorzugt eingeführt. Die App berechnet, wie viele neue Karten pro Tag nötig sind, damit alle bis 2 Tage vor dem Termin eingeführt sind, und zeigt das als Empfehlung („Empfohlen: 12 neue pro Tag“); Knopf „übernehmen“ setzt das Tageskontingent bis zum Termin. Mehrere Termine: der nächste gewinnt.
- Export als `.ics` (einzeln und alle), damit die Termine im iPhone- oder Outlook-Kalender stehen.
- Nach dem Termin: Aufforderung, das Ergebnis einzutragen.
- In Lernstand-Export/-Import aufnehmen (jüngeres `geaendertAm` gewinnt).

### 3.6 Probeklausur (schriftlicher Prüfungsmodus) (M12)

- Start aus dem Prüfungskalender (Stoff des Termins) oder frei (Stationen wählen).
- Einstellungen: Anzahl Fragen (Standard 30), Zeitlimit (Standard 120 Minuten bei staatlich schriftlich, sonst 45; änderbar), Kartentypen.
- Fragen aus angenommenen Karten, gewichtet: 50 % unsichere Karten, 30 % neue, 20 % sichere.
- Ablauf wie in der Prüfung: keine Quelle, keine Hilfen, Fragen überspringen und markieren, Übersicht aller Fragen, Abgabe.
- Bewertung: mc, cloze, reihenfolge, zuordnung automatisch; basic als Selbstbewertung nach Abgabe (Musterantwort zeigen, „richtig / teilweise / falsch“).
- **Auswertung:** Punkte, Prozent, Note nach IHK-Schlüssel (100–92 = 1, unter 92–81 = 2, unter 81–67 = 3, unter 67–50 = 4, unter 50–30 = 5, unter 30 = 6; Schlüssel in Einstellungen änderbar, da Schulen abweichen), Ergebnis je Station als Balken, Liste der falschen Fragen.
- Falsch beantwortete Karten werden **nicht** als FSRS-Bewertung gezählt, sondern bekommen das Flag `schwaeche` und landen im automatischen Lernpfad **„Meine Schwächen“**, bis sie zweimal in Folge mit Gut oder Leicht bewertet wurden.
- Ergebnisse in Tabelle `probeklausuren` speichern; Verlauf je Termin sichtbar.

### 3.7 Statistik (M13)

- Lernzeit pro Tag der letzten 30 Tage (Balken), Tagesziel als Linie.
- Prognose: fällige Abfragen der nächsten 14 Tage (Balken).
- Trefferquote (Gut/Leicht-Anteil bei Wiederholungen) je Station.
- Kartenbestand: neu / in Lernschritten / Wiederholung / sicher, je Lernpfad.
- Probeklausur-Verlauf (Prozent je Versuch).
- Eigene schlichte SVG-Diagramme, keine Chart-Bibliothek; dunkelmodustauglich, mit Achsenbeschriftung.

### 3.8 KI-Funktionen (optional) (M14)

Grundsatz: Alles funktioniert ohne KI. Die KI ist ein Zusatz, standardmäßig aus.

- **Einstellungen → KI:** Schalter, API-Schlüssel (Anthropic), Modellwahl (Standard: das kleinste aktuelle Claude-Modell laut Anthropic-Dokumentation zum Bauzeitpunkt; zweites Modell für den Tutor wählbar), Monatsdeckel in Euro, Preistabelle je Modell (Euro pro 1 Mio. Eingabe- und Ausgabe-Token; Standardwerte beim Bauen von der offiziellen Preisseite übernehmen, Umrechnung $→€ als Einstellung), Verbrauch dieses Monats mit Balken, Knopf „Verbindung testen“.
- Der Schlüssel liegt nur auf diesem Gerät in IndexedDB, wird **nie** exportiert und nie in den Lernstand geschrieben. Hinweis in der Oberfläche: „Der Schlüssel ist auf diesem Gerät gespeichert. Setze beim Anbieter zusätzlich ein Ausgabenlimit.“
- Direktaufruf aus dem Browser per `fetch` an die Messages-API mit den nötigen Kopfzeilen (u. a. `anthropic-dangerous-direct-browser-access: true`).
- **Kostenkontrolle:** Vor jedem Aufruf grobe Kostenschätzung (Zeichen/4 als Token-Schätzung) gegen das Restbudget prüfen; nach jedem Aufruf die tatsächliche `usage` aus der Antwort mit der Preistabelle verrechnen und in Tabelle `kiverbrauch` speichern (`zeitpunkt`, `modell`, `inputTokens`, `outputTokens`, `euro`, `zweck`). Aufruf verweigern, wenn Schätzung das Restbudget übersteigt. Maximale Ausgabelänge je Zweck begrenzen.
- **Funktion „Karten vorschlagen (KI)“:** für einen gewählten Seitenbereich; sendet nur den bereinigten Seitentext (keine Bilder), Abschnitt für Abschnitt (max. 5 Seiten je Aufruf). Antwort als JSON nach einem festen Schema (Kartentypen wie im Kartenpaket, Pflichtfeld `seiten`); Antwort mit zod prüfen, ungültige Karten verwerfen. Systemanweisung: nur Aussagen aus dem gelieferten Text, keine erfundenen Zahlen, deutsche Fachsprache, Prüfungsniveau OTA. Jede Seite wird nur einmal ausgewertet (Merker je Seite), außer der Nutzer erzwingt es.
- **Funktion „Erklär mir das“:** an jeder Karte; sendet Karte und Text der Quellfolien; Antwort einfach erklärt, mit Beispiel aus dem OP-Alltag, Kennzeichnung, wenn etwas über die Folie hinausgeht.
- **Funktion „Frag die Unterlagen“ (Tutor-Chat):** Frage → Volltextsuche wählt die 5 besten Seiten → diese als Kontext an die KI → Antwort mit Seitenangaben, die als Links zur Folie funktionieren. Verlauf je Sitzung, nicht dauerhaft gespeichert.
- **Funktion „Antwort bewerten“:** bei basic-Karten in Probeklausur und Lernen optional: eigene Antwort eintippen oder diktieren (Tastatur-Diktat des Geräts reicht), KI vergleicht mit Musterantwort und Quelle und schlägt eine Bewertung vor.
- Alle KI-Karten: `herkunft: 'ki'`, Status `vorgeschlagen`.
- Tests: KI-Aufrufe vollständig gemockt; Unit-Tests für Kostenrechnung, Budgetsperre, Schema-Prüfung der Antworten, Monatswechsel.

### 3.9 Feinschliff (M15)

- **Erste Schritte:** beim ersten Start eine kurze Anleitung (3 Bildschirme: PDF oder Paket importieren, Karten prüfen, täglich lernen), später über Einstellungen erneut aufrufbar.
- **Erinnerung:** Hinweis auf dem Heute-Bildschirm, wenn das Tagesziel noch offen ist; auf dem Surface optional Benachrichtigung (nur wenn der Browser es ohne Server kann; sonst weglassen).
- **Lernsitzung:** Fortschrittsbalken der Sitzung, Abschlussbildschirm mit Zusammenfassung (Anzahl, Zeit, Trefferquote).
- **Barrierefreiheit:** alle Knöpfe mit Beschriftung für Screenreader, Fokusrahmen sichtbar, Schriftgröße in Einstellungen (normal / groß / sehr groß).
- **Leistung:** Kartenbrowser und Suche flüssig bei 5.000 Karten und 2.000 Folien (Test mit erzeugten Daten).

## 4. Datenmodell-Ergänzungen (Überblick)

Neue Tabellen: `seitentexte`, `glossar`, `bilder`, `pruefungen`, `probeklausuren`, `kiverbrauch`, `kieinstellungen` (nicht exportiert). Neue Felder: `Karte.schwaeche?: boolean`, `Karte.bildId?`, `Karte.verdeckungen?: { id: string; x: number; y: number; b: number; h: number; text?: string }[]` (relativ 0–1), `Karte.modus?: 'eins' | 'alle'`, `Lernereignis.storniert?: string`. Dexie-Schema-Version erhöhen mit Migration; bestehende Daten aus Phase 1 bleiben erhalten (Test).

## 5. Meilensteine

| Nr. | Inhalt | Fertig, wenn |
| --- | --- | --- |
| M7 | Seitentexte, Bereinigung, Dubletten, Regel-Import, Widersprüche, Glossar | Aus dem Test-PDF entstehen die erwarteten Vorschläge je Regel, Fußzeile und Dublette sind weg, Widerspruch erkannt |
| M8 | Karten-Editor, Text von Folie übernehmen, Lücke per Antippen, Kartenbrowser, Rückgängig | Karte aus markiertem Folientext erstellt, Bewertung zurückgenommen, Abgleich bleibt korrekt |
| M9 | Bild-Verdecken | Karte mit 3 Verdeckungen ergibt 3 Abfragen; läuft auf iPad mit Stift (E2E mit Touch-Emulation) |
| M10 | Volltextsuche, Glossar-Bildschirm | „oesophagus“ findet „Ösophagus“ in Karten und Folien |
| M11 | Prüfungskalender, Countdown, Lernplan-Empfehlung, .ics | Termin mit Stoff angelegt, Empfehlung stimmt mit Testrechnung, .ics importierbar |
| M12 | Probeklausur mit Auswertung und Schwächen-Pfad | Klausur läuft mit Zeitlimit durch, Note nach Schlüssel, falsche Karten im Schwächen-Pfad |
| M13 | Statistik | Diagramme zeigen Werte des Testdatensatzes korrekt |
| M14 | KI-Funktionen mit Budget | Gemockte Aufrufe erzeugen Karten in der Warteschlange; Budgetsperre greift bei 5 €; ohne KI keine Netzaufrufe |
| M15 | Feinschliff | Erste Schritte, Sitzungsabschluss, Schriftgröße, Leistungstest bestanden |

## 6. Abnahmekriterien

1. Alle Abnahmekriterien aus Phase 1 bleiben erfüllt (bestehende Tests grün).
2. Ein Lernstand aus Phase 1 lässt sich nach dem Update ohne Verlust weiterverwenden (Migrationstest).
3. Aus einem PDF ohne Kartenpaket entstehen per Regeln Kartenvorschläge mit korrekten Seitenangaben.
4. Mit ausgeschalteter KI verlässt keine Anfrage das Gerät (bestehender E2E-Test).
5. Mit eingeschalteter KI wird nie mehr ausgegeben als der Monatsdeckel (Unit-Test mit simulierten Antworten an der Budgetgrenze).
6. API-Schlüssel erscheint in keinem Export (Test durchsucht die Exportdatei).
7. Probeklausur, Prüfungskalender, Bild-Verdecken und Schwächen-Pfad werden beim Lernstand-Abgleich zwischen zwei Geräten korrekt zusammengeführt.
8. Alle Playwright-Tests in Chromium und WebKit; Bedienung am iPhone 14 weiterhin einhändig.

## 7. Ausblick Phase 3 (nicht bauen)

Mündliche Fallsimulation (Schwerpunkte 3, 4, 6) mit KI-Prüfern, Vorbereitung praktische Prüfung (Ablaufplan 90 Minuten mit Checkliste, Fallvorstellung mit Timer), Lernpfade für alle 8 Kompetenzschwerpunkte, Lerngruppe mit geteilten eigenen Karten.
