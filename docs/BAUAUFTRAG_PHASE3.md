# Bauauftrag Phase 3: Echte Unterlagen, echte Geräte, alle drei Prüfungsteile

Stand: 2026-12-09 · Auftraggeber: Kilian · Baut auf Phase 1 und 2 auf (`docs/BAUAUFTRAG_PHASE1.md`,
`docs/BAUAUFTRAG_PHASE2.md`, `CLAUDE.md`). Alle Regeln und Entscheidungen in `CLAUDE.md` gelten weiter,
außer dieser Auftrag ändert sie ausdrücklich.

## So startest du Claude Code

> Lies docs/BAUAUFTRAG_PHASE3.md und CLAUDE.md vollständig. Ergänze CLAUDE.md um die neuen Regeln, plane die Meilensteine M16 bis M22 und setze sie nacheinander um. Nach jedem Meilenstein: lint, Unit- und E2E-Tests grün, kurzer Bericht, Commit und Push. Frag mich, wenn eine Anforderung unklar ist, statt zu raten. Für M16 lade ich dir das echte Schul-PDF hoch: Es bleibt außerhalb von Git (Ordner `lokal/`).

---

## 1. Ziel

Phase 2 ist fertig und online (M7–M15, CI und Deploy grün). Phase 3 hat drei Schwerpunkte, in dieser Reihenfolge:

1. **Der Regel-Import muss an echten Schulfolien taugen.** Ein Probelauf mit dem echten GI-Foliensatz
   (267 Seiten, 4 zusammengefügte Foliensätze) zeigt: 226 Vorschläge, aber viele davon sind unbrauchbar,
   und 8 von 8 gemeldeten Widersprüchen sind falsch (Befunde in §3.1).
2. **Die App muss auf iPhone, iPad und Surface im Alltag halten.** Befunde aus Kilians Gerätetest
   (Anhang A) werden behoben. Dazu kommt vorbeugende Härtung für Safari/iOS.
3. **Alle drei Teile der staatlichen Prüfung werden geübt**, nicht nur der schriftliche:
   die mündliche Prüfung (Fallsimulation) und die praktische Prüfung (Ablaufplan, Fallvorstellung, Reflexion).
   Dafür werden die 8 Kompetenzschwerpunkte der ATA-OTA-APrV das Gerüst der Lernpfade.

Als Zusatz kommt eine **Lerngruppe ohne Server** dazu: eigene Karten per Datei teilen.

## 2. Geänderte und neue Regeln

- **Echte Unterlagen nur lokal:** Zum Schärfen des Regel-Imports darf das echte PDF in der Bau-Sitzung im Ordner
  `lokal/` liegen. `lokal/` kommt in `.gitignore`, und nichts daraus darf in Commits, Tests, Fixtures, Kommentaren oder
  Commit-Nachrichten landen. Das gilt auch für Folientext, Zitate und Seitenzahlen samt Inhalt.
  Regressionstests nutzen **erfundene** Seiten, die die gefundenen Strukturen nachbauen (§3.1).
- **Aufnahmen bleiben auf dem Gerät:** Sprachaufnahmen aus der mündlichen Simulation (M19) werden nie in den Lernstand
  exportiert und nie an die KI geschickt. Die KI bekommt nur Text, also das Diktat oder die getippte Antwort.
- **Keine Patientendaten**, auch nicht in Ablaufplänen und Fallvorstellungen: Fälle sind fiktiv. Jedes Freitextfeld in
  M19 und M20 zeigt den Hinweis „Nur fiktive Fälle, keine Patientendaten.“
- **Ändert CLAUDE.md:** Die Zeile „Nicht bauen (Phase 3)“ entfällt und wird zu „Nicht bauen (Phase 4)“ (§7, dazu Server-Sync).
  Die Phase-2-Entscheidung „Begriffspaar-Richtung A → B = deutsch → Fachbegriff“ wird durch B4 ersetzt.
- Keine neuen Laufzeit-Abhängigkeiten ohne guten Grund. Druckansichten über CSS `@media print`, keine PDF-Bibliothek.
- KI bleibt optional, standardmäßig aus, unter dem Monatsdeckel (5 €). Jede neue KI-Funktion hat ihre eigene maximale
  Ausgabelänge und erscheint nur, wenn KI an und ein Schlüssel hinterlegt ist.

## 3. Funktionen

### 3.1 Regel-Import 2.0 an echten Folien (M16)

**Arbeitsweise:**
- Skript `npm run regelcheck -- <pdf>` (Node, nutzt dieselben Funktionen wie die App: `stueckeZuZeilen`,
  `schlageKartenVor`). Es schreibt einen Bericht nach `lokal/regelcheck-<datum>.md` mit:
  - Zahlen: Seiten, Abschnitte, Dubletten, Vorschläge je Regel, Widersprüche, Glossar
  - je Regel 15 Stichproben
- Vorher und nachher laufen lassen; die Zahlen (ohne Inhalte) gehören in den Meilenstein-Bericht.
- Für jeden Befund unten zuerst einen **Regressionstest mit erfundenen Seiten** schreiben, dann beheben.
  Testdaten als `testdaten/folien-struktur.json` (Seiten als Zeilenlisten); `testdaten/beispiel-folien.json` darf dazu erweitert werden.

**Befunde aus dem Probelauf (2026-12-09) und was „behoben“ heißt:**

| Nr. | Befund | Soll |
| --- | --- | --- |
| B1 | Fußzeilen mit wechselnder Seitenzahl am Ende („Kurs XY L 25 32“, „… L 9/25 6“) werden nicht als Fußzeile erkannt, weil jede Zeile anders ist. Sie landen in Abschnittstiteln und Karten. | Für die Häufigkeitszählung Zahlen am Zeilenende (und am Anfang) abschneiden. Zusätzlich Zeilen entfernen, die auf ≥ 30 % der Seiten **als Präfix** vorkommen. Kein Abschnittstitel enthält danach eine Fußzeile. |
| B2 | 47 erkannte Abschnitte statt ~11 Themen; Titel wie „Fragen?“, „Agenda“, „… – Google Suche“ oder nur die Fußzeile. | Titelseiten erkennen: wenig Text, großer Schriftgrad, falls pdf.js-Höhen verfügbar. Ausschließen: „Fragen?“, „Agenda“, „Inhalt“, „Vielen Dank“, Browser-Reste („– Google Suche“, URLs). Gleiche Titel in Folge zusammenlegen. Erwartung am Struktur-Testdokument: genau die vorgesehenen Abschnitte. |
| B3 | Zusammengefügte Foliensätze: Ein neuer Foliensatz beginnt mit einer Titelfolie, die oft „Teil II“ o. Ä. heißt, und manche Themen kommen in zwei Sätzen doppelt vor. | Foliensatz-Grenzen erkennen (Wechsel der Fußzeile, Titelfolie mit Kursangabe) und im Vorschlag-Bildschirm als eigene Ebene „Foliensatz“ zeigen. Gleichnamige Abschnitte aus verschiedenen Sätzen derselben Station zuordnen. |
| B4 | Pfeilregel dreht die Richtung falsch: „Pharynx → Rachen“ wird zu „Fachbegriff für Pharynx? → Rachen“. | Richtung über Fachbegriff-Erkennung bestimmen statt über die Pfeilseite: lateinische/griechische Endungen (-us, -um, -a, -ae, -is, -on, -ia), „A./V./N./M./Lig./Rr.“, Glossar-Treffer. Erkennt die App keine Seite als Fachbegriff, entsteht nur **eine** neutrale Karte „A → ?“. |
| B5 | Pfeilregel greift bei Beziehungen, die keine Begriffspaare sind: „Aorta → Rami …“ (Versorgung), „Paar 1 → …“. | Begriffspaar nur, wenn beide Seiten ≤ 4 Wörter haben, keine Seite Zahl/Platzhalter ist und genau eine Seite als Fachbegriff gilt. Sonst entsteht eine basic-Karte „Wohin/wozu führt A?“ mit Kennzeichen „Beziehung“ und ohne Glossar-Eintrag. |
| B6 | Steckbrief: Unterteilte Tabellen (Abschnitte eines Organs mit je Länge/Lage/Verlauf, Pars cervicalis/thoracalis/abdominalis bei Arterien und Venen) erzeugen falsche Widersprüche und Karten ohne Bezug („Länge der Ösophagus - Abschnitte: 7–8 cm“). | Unter-Überschriften erkennen (Zeile ohne Doppelpunkt vor einem Block `Feld: Wert`, Teilnamen wie „Pars …“, „Pars superior“, nummerierte Abschnitte). Der Steckbrief-Schlüssel ist dann Organ + **Teil** + Feld, und die Karte heißt z. B. „Länge der Pars … des Ösophagus“. Arteriell/venös gehört zum Schlüssel. Ziel am Struktur-Testdokument: kein falscher Widerspruch; ein echter Widerspruch (gleicher Teil, gleiches Feld, anderer Wert auf anderer Seite) wird weiterhin erkannt. |
| B7 | Organname aus Titeln mit Zusatz: „Ösophagus - Steckbrief“, „Pharynx (Rachen)“ landen wörtlich in der Karte. | `organAusTitel` entfernt Zusätze nach „ - “, „ – “, „:“, Klammern und Wörter wie Steckbrief/Überblick/Abschnitte. Den Artikel über eine kleine Liste bekannter Organe bestimmen (der Magen, die Speiseröhre …), sonst „des/der“ aus der Endung wie bisher. |
| B8 | Abgeschnittene Werte und Aufzählungspunkte: Umbrochene Folgezeilen gehen verloren („… in die V. gastrica sinistra in“). | Folgezeilen ohne Aufzählungszeichen, die eingerückt sind (x-Position größer als die des Punkts) oder klein beginnen, an den vorigen Punkt bzw. Wert anhängen. Dazu `stueckeZuZeilen` um die linke x-Position je Zeile erweitern (Rückgabe als Objekt, Aufrufer anpassen). |
| B9 | Aufzählung nimmt eine umbrochene Satzzeile als Überschrift („(Buccae) & den Zähnen“) und macht aus Agenda- und Überblicksfolien Karten. | Überschrift = erste Zeile der Seite oder Zeile direkt vor dem Block, die nicht auf Komma/„und“/„&“ endet und nicht mit Kleinbuchstabe oder „(“ beginnt. Keine Karten aus Agenda, Inhalt, Lernziele, Überblick mit nur Organnamen. Punkte mit mehr als 25 Wörtern teilen oder als cloze-Kandidat kennzeichnen. |
| B10 | Zweispaltige Folien vermischen die Spalten („Kolon / Caecum / Jejunum • Sigmoid“). | Spalten erkennen: x-Lücke > 25 % der Seitenbreite zwischen zwei Gruppen, die sich über mehrere Zeilen wiederholt. Spalten nacheinander lesen. |
| B11 | Nur 1 Reihenfolge-Vorschlag und 5 Fragen auf 267 Seiten. | Reihenfolge auch bei Signalwörtern im Block („von oben nach unten“, „von proximal nach distal“, „1.“, „2.“, „Schichten“, „Abschnitte“) und bei Tabellenzeilen mit nummerierten Teilen. Fragen auch auf Folien mit „Wiederholung“, „Fragen zu …“, „Zu Frage n“. |
| B12 | Folien „Bitte beschriften Sie die Abbildung“ werden ignoriert, sind aber ideale Bild-Verdecken-Kandidaten. | Solche Seiten als Vorschlag „Bild-Verdecken anlegen“ listen (öffnet den Bild-Editor mit dem Seitenausschnitt, M9). Keine automatischen Rechtecke. |
| B13 | Dubletten: Fast-gleiche Folien aus verschiedenen Foliensätzen (andere Fußzeile, leicht anderer Text) werden nur teilweise erkannt. | Jaccard nach Bereinigung (B1) berechnen; zusätzlich Containment ≥ 0,9 (kleine Wortmenge fast ganz in der größeren) als Dublette werten. Die Quelle nennt beide Seiten. |

**Qualitätsziel (Messung im `regelcheck`, nur Zahlen im Bericht):**
- Nach Kilians Stichprobe von 40 Vorschlägen sind ≥ 70 % ohne Änderung annehmbar (vorher grob geschätzt deutlich unter der Hälfte).
- 0 falsche Widersprüche in der Stichprobe.
- Kein Abschnittstitel mit Fußzeile.
- Die Stichprobe erstellt `regelcheck` zufällig mit festem Seed. Kilian markiert die Vorschläge in der Datei mit `[ok]`, `[ändern]` oder `[weg]`, das Skript zählt die Markierungen aus.

**Oberfläche:**
- Im Vorschlag-Bildschirm je Vorschlag „Warum?“ anzeigen: Regel und Quellzeile(n).
- „Ähnliche verwerfen“ verwirft alle offenen Vorschläge derselben Regel aus demselben Abschnitt.
- Das Ergebnis der Prüf-Warteschlange fließt zurück: Wird ein Regel-Vorschlag verworfen, merkt sich die App
  Regel und Muster (`regelfeedback`: Regel, normalisierte Überschrift, Anzahl angenommen/verworfen). Beim nächsten
  Dokument stehen Muster mit ≥ 80 % Verwerfungsquote und ≥ 5 Fällen hinten und sind vorab abgewählt.
  Rein lokal, keine KI.

### 3.2 Gerätetest-Befunde und Härtung (M17)

**Eingang:** Kilian testet vorher oder parallel nach Anhang A und trägt die Befunde in `docs/GERAETETEST.md` ein
(Gerät, Schritt, was passiert ist, Screenshot optional). M17 behebt jeden Befund mit Test, wo möglich.
**Liegt die Datei zu Beginn von M17 nicht vor:** zuerst die vorbeugende Härtung bauen, Kilian fragen, M18 ff. bauen
und M17 am Ende fertigstellen.

**Vorbeugende Härtung (unabhängig von Befunden):**
- **Sicherung auf iOS:** Safari kann Website-Daten löschen, z. B. wenn der Speicher knapp ist oder die App
  nicht vom Home-Bildschirm benutzt wird. Darum:
  - Hinweis auf „Heute“, wenn die App im Browser-Tab statt als installierte App läuft (`display-mode: standalone`),
    mit Kurzanleitung „Teilen → Zum Home-Bildschirm“.
  - **Sicherungs-Erinnerung:** Nach 7 Tagen ohne Export, oder nach 200 neuen Lernereignissen seit dem letzten Export,
    zeigt „Heute“ den Hinweis „Lernstand sichern“. `meta.letzterExport` und die Zählung reisen nicht mit.
  - Zeigt `navigator.storage.persisted()` false, erklärt die App in den Einstellungen in einem Satz, was das heißt.
- **Import über die Dateien-App (iOS):**
  - `accept`-Attribute so setzen, dass `.json`, `.zip` und `.pdf` in der iOS-Dateiauswahl wählbar sind,
    auch wenn iOS den MIME-Typ nicht kennt (Endungen **und** MIME-Typen angeben).
  - E2E prüft die Attribute. Kilian testet von Hand.
- **Abgleich ohne Verwechslung:**
  - Der Dateiname des Exports enthält Gerätenamen und Zeit (`lernstand-<geraet>-<JJJJ-MM-TT-HHmm>.zip`).
  - Nach dem Import zeigt die App eine Zusammenfassung: neu, aktualisiert, unverändert, je Art.
  - Ist die importierte Datei älter als der letzte Import vom selben Gerät, warnt die App (ohne zu blockieren).
- **Apple Pencil / Surface Pen:** Im Bild-Verdecken-Editor erzeugen `pointerType: 'pen'` und Finger dieselben Rechtecke.
  Handballen-Berührungen werden ignoriert, solange ein Stift aktiv ist. E2E mit simulierten Pointer-Events.
- **Bildschirm bleibt an:** In Probeklausur und Prüfungssimulation Wake Lock anfordern, wenn verfügbar.
  Ohne Wake Lock läuft alles normal weiter.
- **Zeitmessung robust:** Timer (Probeklausur, M19, M20) rechnen mit der Startzeit statt mit gezählten Ticks.
  Dann läuft die Zeit auch richtig weiter, wenn iOS die App im Hintergrund pausiert.
  Unit-Test mit verschobener Uhr.

### 3.3 Kompetenzschwerpunkte als Gerüst (M18)

Die 8 Kompetenzschwerpunkte (SP) laut ATA-OTA-APrV, Anlage 3 (OTA) werden feste Struktur der App.
Kurztitel in der Oberfläche, Langtitel in der Detailansicht. Die Wortlaute bitte beim Bauen von
https://www.gesetze-im-internet.de/ata-ota-aprv/anlage_3.html übernehmen.

| SP | Kurztitel (Vorschlag) | Stunden | Prüfungsteil |
| --- | --- | --- | --- |
| 1 | Berufsaufgaben planen und ausführen | 880 | schriftlich (Klausur 1) |
| 2 | Diagnostik und Therapie | 340 | schriftlich (Klausur 2) |
| 3 | Interdisziplinär handeln | 120 | mündlich |
| 4 | Persönlichkeit und Berufsverständnis | 120 | mündlich |
| 5 | Recht und Qualität | 140 | schriftlich (Klausur 3, mit SP 8) |
| 6 | Kommunikation mit Patienten und Angehörigen | 120 | mündlich |
| 7 | Krisen und Notfälle | 40 | – (in Praxis/Unterricht) |
| 8 | Hygiene | 140 | schriftlich (Klausur 3, mit SP 5) |

Zusätzlich gibt es 200 Stunden zur freien Verteilung. Die Zuordnung zu den Prüfungsteilen folgt §§ 28/29 (schriftlich)
und §§ 34/35 (mündlich). Diese Vorschriften beim Bauen gegenlesen und Abweichungen melden statt raten.

- Neues Feld `Lernpfad.schwerpunkte?: number[]`, zusätzlich `Station.schwerpunkte?: number[]`, das den Lernpfad überschreibt.
  Kartenpaket-Schema v1 bekommt das optionale Feld `schwerpunkte` an Lernpfad und Station.
  Rückwärtskompatibel: Alte Pakete bleiben gültig.
- **Bildschirm „Ausbildung“** (unter „Mehr“): 8 Kacheln je SP mit Anzahl Karten, Anteil „sicher“ und zugeordneten Lernpfaden.
  - Leere SP sind sichtbar, mit „Noch keine Unterlagen“ und dem Knopf „PDF zuordnen“.
  - Gruppierung nach Prüfungsteil: schriftlich / mündlich / praktisch.
- **Prüfungskalender:** Bei staatlichen Prüfungen ist der Stoff standardmäßig der Stoff aller SP des Prüfungsteils
  (änderbar). Bei `staatlich_schriftlich` gibt es drei Termine (Klausur 1–3), und die App schlägt die SP-Zuordnung vor.
- Beim PDF-Import und beim Regel-Import fragt die App nach dem SP (optional, Mehrfachauswahl).
  Der Lernpfad des Dokuments übernimmt die Auswahl.
- Lernstand-Export/-Import: Die Felder reisen mit, und wie bisher gewinnt das jüngere `geaendertAm`.
- **Keine Inhalte** zu den SP im Repo, nur Nummer, Titel, Stunden und Prüfungsteil (das sind öffentliche Rechtsangaben).

### 3.4 Mündliche Prüfung: Fallsimulation (M19)

Prüfungsform laut §§ 34/35: 30–45 Minuten, fallbasiert, SP 3, 4, 6. Ziel: frei sprechen üben und
erkennen, welche Punkte im Erwartungshorizont fehlen.

- **Neuer Kartentyp `fall`:**
  - Felder: `situation` (fiktiver Fall, 3–8 Sätze), `leitfragen[]` (2–6), `erwartung[]` je Leitfrage
    (Erwartungshorizont-Punkte, je 1 Zeile), `schwerpunkte[]`.
  - Eine Abfrage je Leitfrage (`karteId#f1`, `#f2` … wie bei Cloze), damit FSRS je Frage plant.
  - Im Kartenpaket-Schema, im Editor (mit Vorschau), im Kartenbrowser-Filter und im Lernstand.
- **Lernen einer Fall-Abfrage:**
  - Ablauf: Situation und Leitfrage zeigen → Antwort sprechen oder tippen → aufdecken.
  - Die Erwartungspunkte erscheinen als Checkliste zum Abhaken („genannt“).
  - Bewertungsvorschlag aus dem Anteil abgehakter Punkte: ≥ 80 % = Gut, 50–79 % = Schwer, < 50 % = Nochmal.
    Der Vorschlag ist immer änderbar, wie bei mc.
- **Prüfungssimulation „Mündlich“** (eigener Modus, aus dem Prüfungskalender oder frei):
  - 2–3 Fälle aus den gewählten SP, Gesamtzeit 30 Minuten (einstellbar 30–45).
  - Zeitanzeige mit Restzeit, robust nach §3.2.
  - Je Leitfrage: Antwort per Tastatur-Diktat oder Tippen. Optional **Sprachaufnahme** (MediaRecorder, falls verfügbar):
    - Die Aufnahme bleibt nur auf dem Gerät (Tabelle `aufnahmen`) und lässt sich in der Auswertung abspielen.
    - Löschen einzeln oder alle. Automatisch gelöscht nach 30 Tagen. Nie im Export.
  - Auswertung: abgehakte Erwartungspunkte je Fall und SP, Zeit je Frage, Liste der fehlenden Punkte.
    Gespeichert in `simulationen` (Art `muendlich`, ohne Aufnahmen; im Lernstand).
  - Wie bei der Probeklausur gibt es keine FSRS-Bewertung. Fälle unter 50 % bekommen das Flag `schwaeche` (bestehende Logik).
- **Optional KI-Prüfer** (nur mit KI an):
  - Nach jeder Antwort stellt die KI eine Rückfrage wie ein Prüfer und schlägt nach der Rückfrage die abgehakten
    Erwartungspunkte vor (Nutzer bestätigt).
  - Max. Ausgabe 600 Token je Rückfrage, 800 je Bewertung, Modell wie „Antwort bewerten“.
  - Systemanweisung: Prüfer in der staatlichen OTA-Prüfung, freundlich, eine Frage auf einmal, nur zum Fall und zum
    Erwartungshorizont, keine erfundenen Fakten.
- **Fälle erstellen:**
  - von Hand im Editor
  - aus Kartenpaketen (Feld im Schema)
  - optional „Fall vorschlagen (KI)“ aus markierten Seiten. Die Fälle landen in der Prüf-Warteschlange,
    die Erwartungspunkte müssen aus dem gesendeten Text stammen, max. Ausgabe 2000 Token.
- Testdaten: 3 erfundene Fälle in `testdaten/` (fiktiv, allgemein gehalten).

### 3.5 Praktische Prüfung: Ablaufplan, Fallvorstellung, Reflexion (M20)

Prüfungsform laut § 41: perioperativer Ablaufplan (90 Minuten), Fallvorstellung (≤ 20 Minuten),
Durchführung, Reflexionsgespräch (≤ 20 Minuten). Die App kann die Durchführung nicht üben, wohl aber alles drumherum.

- **Ablaufplan-Editor** (Tabelle `ablaufplaene`, im Lernstand):
  - Vorlage mit Abschnitten: Eingriff (fiktiv) · präoperativ (Vorbereitung Saal, Geräte, Instrumentarium, Material,
    Lagerung, Patientenübernahme) · intraoperativ (Phasen des Eingriffs mit Instrumentenreihenfolge, Zählkontrolle,
    Besonderheiten) · postoperativ (Präparate, Dokumentation, Entsorgung, Aufbereitung) · Hygiene · Risiken und Gegenmaßnahmen.
  - Jeder Abschnitt ist eine Liste mit Zeilen, die sich ziehen und neu ordnen lassen.
  - Zeilen lassen sich mit Karten verknüpfen. Antippen öffnet die Karte, z. B. zum Instrument.
  - **Übungsmodus „90 Minuten“:** leere Vorlage und Timer. Danach Vergleich mit einem gespeicherten Muster-Ablaufplan:
    fehlende und überzählige Zeilen werden je Abschnitt markiert, per normalisiertem Textvergleich.
  - **Reihenfolge üben:** aus einem Muster-Ablaufplan eine reihenfolge-Karte je Abschnitt erzeugen
    (Knopf, landet in der Warteschlange).
  - Druckansicht A4 (`@media print`), damit Kilians Bruder den Plan auf Papier mitnehmen kann.
- **Fallvorstellung:**
  - Gliederung als Vorlage (Patient fiktiv, Eingriff, Indikation, Lagerung, Besonderheiten, eigene Rolle, Hygiene,
    Risiken) mit Stichpunkten.
  - Modus „Vortragen“: Stichpunkte groß, Timer 20 Minuten mit Hinweis bei 15 und 19 Minuten, optional Sprachaufnahme
    (wie §3.4, nur lokal).
- **Reflexionsgespräch:**
  - Fragenkatalog als `fall`-Karten mit SP-Zuordnung.
  - Erfundene allgemeine Beispiele in `testdaten/`, z. B. „Was würden Sie beim nächsten Mal anders machen und warum?“.
  - Simulation wie §3.4 mit 20 Minuten.
- Prüfungskalender: Bei `staatlich_praktisch` verlinkt der Termin auf Ablaufplan, Fallvorstellung und Reflexion.
  Der Countdown zeigt „Ablaufplan geübt: n-mal“.

### 3.6 Lerngruppe ohne Server (M21)

- **Karten teilen:**
  - Im Kartenbrowser Karten auswählen (oder einen ganzen Lernpfad) → „Als Kartenpaket teilen“.
  - Erzeugt ein Kartenpaket v1 inkl. Bilder (ZIP, wenn Bilder dabei sind) mit `paket.autor` (frei wählbar, Standard Gerätename).
  - Enthält **keinen** Lernstand, keine Flags (`schwaeche`), keine Aufnahmen und keine PDFs, nur Seitenverweise.
  - Danach Teilen-Dialog wie beim Export (zweistufig).
- **Import eines geteilten Pakets:**
  - Läuft wie jedes Kartenpaket, alle Karten landen in der Prüf-Warteschlange.
  - Die Warteschlange zeigt „von <autor>“.
  - Verweisen Karten auf ein PDF, das nicht vorhanden ist, zeigt die Quelle „Folie n aus <Dateiname> (nicht vorhanden)“
    statt eines Fehlers.
- **Aktualisierungen:** Wiederholtes Teilen desselben Pakets behält `paket.id` und die Karten-IDs. Der Re-Import folgt
  der bestehenden Regel (bearbeitete Karten bleiben unangetastet).
- **Hinweis beim Teilen:** „Nur eigene Karten teilen. Folieninhalte der Schule nicht weitergeben, wenn das nicht erlaubt ist.“

### 3.7 Feinschliff und Abnahme (M22)

- Kurzanleitung in der App (Einstellungen → Hilfe):
  - je Prüfungsteil ein Absatz, wie man mit der App übt
  - „So sicherst du deinen Lernstand“
  - „So nutzt du die App auf drei Geräten“
- README und `docs/ANLEITUNG` (falls vorhanden) aktualisieren.
- Leistungstest um 300 Fälle und 50 Ablaufpläne erweitern.
- Gerätegrößen-Test und axe-Test auf alle neuen Bildschirme ausdehnen.
- Abschlussbericht in `docs/BERICHT_PHASE3.md`:
  - was gebaut wurde
  - Messzahlen aus `regelcheck` (vorher/nachher)
  - offene Punkte
  - Vorschläge für Phase 4

## 4. Datenmodell-Ergänzungen (Überblick)

- **Neue Tabellen:**
  - `regelfeedback` (lokal, nicht exportiert)
  - `simulationen` (Art `muendlich` | `reflexion` | `ablaufplan` | `fallvorstellung`, Ergebnisse; exportiert)
  - `ablaufplaene` (exportiert)
  - `aufnahmen` (lokal, **nie** exportiert)
- **Neue Felder:**
  - `Lernpfad.schwerpunkte?`, `Station.schwerpunkte?`
  - Karte vom Typ `fall` mit `situation`, `leitfragen[]`, `erwartung[][]`
  - `Kartenpaket.paket.autor?`
  - `meta.letzterExport`
- Dexie-Version erhöhen, Migration mit Test: Ein Lernstand aus Phase 2 lässt sich ohne Verlust weiterverwenden.
- Lernstand-Format bleibt `version: 1`, solange nur optionale Felder und Tabellen dazukommen. Ältere App-Versionen
  sollen unbekannte Felder ignorieren. Steht das im Widerspruch zur aktuellen zod-Prüfung, bitte melden.

## 5. Meilensteine

| Nr. | Inhalt | Fertig, wenn |
| --- | --- | --- |
| M16 | Regel-Import 2.0 (B1–B13), `regelcheck`, Warum-Anzeige, Regel-Feedback | Alle Struktur-Regressionstests grün; `regelcheck` am echten PDF: kein Titel mit Fußzeile, 0 falsche Widersprüche in der Stichprobe; Zahlen vorher/nachher im Bericht |
| M17 | Gerätetest-Befunde und Härtung | Alle Befunde aus `docs/GERAETETEST.md` erledigt oder begründet offen; Sicherungs-Erinnerung, Import-Zusammenfassung, Stift-Test, robuste Timer getestet |
| M18 | Kompetenzschwerpunkte | Ausbildung-Bildschirm mit 8 SP; Paket mit `schwerpunkte` importiert; Prüfungstermin übernimmt SP-Stoff |
| M19 | Mündliche Fallsimulation | Fall mit 3 Leitfragen = 3 Abfragen; Simulation läuft mit Timer durch; Auswertung korrekt; Aufnahme nicht im Export (Test); KI-Prüfer gemockt |
| M20 | Praktische Prüfung | Ablaufplan anlegen, üben, vergleichen, drucken; Fallvorstellung mit Timer; Reflexion als Simulation |
| M21 | Lerngruppe | Geteiltes Paket aus Browser A in Browser B importiert, landet in der Warteschlange mit Autor; kein Lernstand enthalten (Test) |
| M22 | Feinschliff und Abnahme | Hilfe, Leistung, Geräte- und axe-Tests über alle neuen Bildschirme, Abschlussbericht |

Reihenfolge ist Priorität. Reicht die Zeit nicht, lieber M16–M19 sauber als alles halb.

## 6. Abnahmekriterien

1. Alle Abnahmekriterien aus Phase 1 und 2 bleiben erfüllt (bestehende Tests grün, Chromium und WebKit).
2. Kein Inhalt aus echten Schulunterlagen im Repository (Prüfung: `git log -p` enthält keine Datei aus `lokal/`;
   Fixtures sind erfunden).
3. Regel-Import: Qualitätsziel aus §3.1 erreicht oder im Bericht mit Zahlen begründet verfehlt.
4. Lernstand aus Phase 2 wird nach dem Update ohne Verlust weiterverwendet (Migrationstest).
5. Aufnahmen und KI-Schlüssel erscheinen in keinem Export und keinem geteilten Paket (Test durchsucht die Dateien).
6. Mit KI aus verlässt keine Anfrage das Gerät; mit KI an nur `api.anthropic.com`, und der Monatsdeckel hält auch mit
   den neuen Funktionen (Unit-Test an der Budgetgrenze).
7. Timer in Probeklausur und Simulationen zeigen nach simuliertem Hintergrund (Uhr springt) die richtige Restzeit.
8. Bedienung am iPhone 14 weiterhin einhändig; neue Bildschirme bestehen Gerätegrößen- und axe-Test.

## 7. Ausblick Phase 4 (nicht bauen)

- Brücke zum Medizinstudium: Lernpfade fürs Physikum (Anatomie, Physiologie, Biochemie), Ausbau aus vorhandenen
  OTA-Karten, Fachbegriffe Latein/Griechisch systematisch.
- Bild-Verdecken mit automatischer Erkennung von Beschriftungen (Textpositionen aus pdf.js).
- Fortgeschrittene Planung: FSRS-Parameter aus eigenen Daten optimieren (ts-fsrs Optimizer), sobald genug Lernereignisse vorliegen.

---

## Anhang A: Gerätetest (Kilian, von Hand)

Auf jedem Gerät die App über https://kiliankoell-ui.github.io/Lernapp-2.0/ öffnen und die Schritte durchgehen.
Befunde in `docs/GERAETETEST.md` eintragen (oder Claude Code in den Chat schreiben). Format: Gerät · Schritt · was passiert ist.

| Nr. | Schritt | iPhone 14 (Safari) | iPad Air (Safari) | Surface (Edge) |
| --- | --- | --- | --- | --- |
| 1 | App installieren (iOS: Teilen → Zum Home-Bildschirm; Edge: App installieren) und vom Home-Bildschirm/Startmenü öffnen | | | |
| 2 | Flugmodus an, App ganz schließen, wieder öffnen: startet sie? | | | |
| 3 | Kartenpaket (`gi-trakt.kartenpaket.json`) über die Dateien-App bzw. den Explorer importieren | | | |
| 4 | GI-PDF importieren, Folie 18 öffnen, zoomen | | | |
| 5 | „Karten vorschlagen“ für 20 Seiten: Wie viele Vorschläge taugen grob? | | | |
| 6 | 10 Karten prüfen, 10 Minuten lernen, einhändig (iPhone) | | | |
| 7 | Bild-Verdecken mit Finger (iPhone) und Stift (iPad, Surface) | | | |
| 8 | Probeklausur 10 Fragen; während der Klausur App wechseln und zurück: stimmt die Zeit? | | | |
| 9 | Lernstand exportieren → auf anderem Gerät importieren → zurück: alles da, nichts doppelt? | | | |
| 10 | Dunkelmodus, Schriftgröße „sehr groß“: alles lesbar, nichts abgeschnitten? | | | |
| 11 | Nach einem App-Update: Erscheint „Neue Version verfügbar“, und klappt Neu laden? | | | |
| 12 | Was hat genervt oder gefehlt? (frei) | | | |
