# CLAUDE.md – OTA-Lern-App (Phase 1 bis Phase 3)

Verbindliche Quellen: `docs/BAUAUFTRAG_PHASE1.md`, `docs/BAUAUFTRAG_PHASE2.md` und `docs/BAUAUFTRAG_PHASE3.md`
(jede Phase ändert die vorige nur, wo sie es ausdrücklich sagt). Diese Datei fasst sie für die Arbeit zusammen und hält
Entscheidungen fest, die beim Bauen getroffen wurden. Bei Widerspruch gilt der Bauauftrag.
**Bei unklaren Anforderungen Kilian fragen statt raten.** (Phase 2 wurde nachts ohne Rückfragemöglichkeit
gebaut; dort getroffene Entscheidungen sind unten mit „(Phase 2, entschieden)“ markiert. Kilian hat sie
am 2026-12-09 alle bestätigt.)

## Worum es geht

Offline-fähige PWA zum täglichen Lernen von Karteikarten (OTA-Ausbildung, Gastrointestinaltrakt).
Ein Code für Surface Pro 7 (Edge), iPad Air und iPhone 14 (Safari). Oberfläche komplett auf Deutsch.

## Harte Regeln

- **Rein lokal:** kein Server, kein Konto, keine Telemetrie, keine externen Aufrufe zur Laufzeit
  (keine CDNs, keine Webfonts von außen, pdf.js-Worker lokal gebündelt). Ein Playwright-Test prüft das.
- **Keine Lerninhalte im Repository.** Echte Kartenpakete (`*.kartenpaket.json`), Schul-PDFs und
  Lernstände nie committen (`.gitignore` sperrt sie). Testdaten in `testdaten/` sind erfunden.
  **Ausnahme (Kilian, 2026-12-10):** selbst geschriebene Wissenspakete in `wissen/` (eigene Formulierungen,
  Quellen mit Link, nichts aus Schulunterlagen) – das Repository ist öffentlich.
- Keine Eingabefelder für Patientendaten; Bearbeiten-Dialog zeigt „Keine Patientendaten eintragen.“
- Touch zuerst, Treffflächen ≥ 44 px, Hauptknöpfe in der unteren Bildschirmhälfte (Einhandbedienung).
- Tastatur: Leertaste = aufdecken, 1–4 = bewerten. Dunkelmodus (auto/an/aus).
- Layout: eine Spalte bis 899 px; ab 900 px zwei Spalten (Karte links, Quellfolie rechts).
- Nicht bauen (Phase 4): Brücke zum Medizinstudium (Physikum-Lernpfade, Fachbegriffe systematisch),
  Bild-Verdecken mit automatischer Beschriftungserkennung, FSRS-Parameter-Optimierung, Server-Sync.

## Phase-2-Regeln (Bauauftrag Phase 2 §2)

- **Netzwerk – einzige Ausnahme:** Ist die KI in den Einstellungen eingeschaltet und ein API-Schlüssel
  hinterlegt, darf die App `https://api.anthropic.com` aufrufen, sonst nichts. Der bestehende
  Netzwerk-E2E-Test bleibt für „KI aus“ grün; ein zweiter prüft „KI an“ (gemockt, kein echter Schlüssel).
- **KI-Kosten:** Monatsdeckel 5 € (änderbar). Erreicht → alle KI-Funktionen bis zum Monatsersten gesperrt.
- **API-Schlüssel** liegt nur in IndexedDB (`kieinstellungen`), nie im Export/Lernstand (Test durchsucht Export).
- **Herkunft und Status:** `regel`, `ki`, `kartenpaket` → `vorgeschlagen` (Prüf-Warteschlange);
  von Hand selbst erstellt (`hand`) → sofort `geprueft`.
- Kleine, offline laufende Abhängigkeiten erlaubt (`minisearch`); kein Anthropic-SDK, `fetch` reicht.
- Dexie-Schema Version 2 mit Migration; Phase-1-Daten bleiben erhalten (`src/db/migration.test.ts`).

## Phase-3-Regeln (Bauauftrag Phase 3 §2)

- **Echte Unterlagen nur in `lokal/`** (in `.gitignore`). Nichts daraus – Folientext, Zitate, Seitenzahlen samt
  Inhalt – in Commits, Tests, Fixtures, Kommentare oder Commit-Nachrichten. Regressionstests nutzen erfundene Seiten
  (`testdaten/folien-struktur.json`). `regelcheck`-Berichte liegen nur in `lokal/`; in Meilenstein-Berichte nur Zahlen.
- **Aufnahmen bleiben auf dem Gerät:** Tabelle `aufnahmen` nie im Lernstand, nie im geteilten Paket, nie an die KI
  (die KI bekommt nur Text). Automatisch gelöscht nach 30 Tagen.
- **Keine Patientendaten:** Jedes Freitextfeld in Fallsimulation (M19) und praktischer Prüfung (M20) zeigt
  „Nur fiktive Fälle, keine Patientendaten.“
- Keine neuen Laufzeit-Abhängigkeiten ohne guten Grund; Druck über CSS `@media print`, keine PDF-Bibliothek.
- KI bleibt optional (Standard aus, Monatsdeckel). Jede neue KI-Funktion hat eigene max. Ausgabe und erscheint nur mit
  KI an + Schlüssel: KI-Prüfer Rückfrage 600, KI-Prüfer Bewertung 800, Fall vorschlagen 2000.
- Lokal, nie exportiert: `regelfeedback`, `aufnahmen`, `meta.letzterExport` (+ Ereigniszählung seit Export), KI-Daten.
  Exportiert: `simulationen`, `ablaufplaene`, neue Karten-/Lernpfadfelder.
- Timer (Probeklausur, Simulationen, Ablaufplan, Fallvorstellung) rechnen ab Startzeit, nie mit gezählten Ticks.

## Technik

Vite + React + TypeScript (strict) · vite-plugin-pwa (Workbox, Precache aller Assets) · Dexie (IndexedDB)
· ts-fsrs (Behaltensquote 0,90) · pdfjs-dist · zod · fflate (ZIP für Export mit PDFs) ·
Vitest + Testing Library + fake-indexeddb · Playwright (Chromium **und** WebKit) · eigenes CSS mit Variablen.
Eigener kleiner Hash-Router (`#/heute` …), damit GitHub Pages ohne Rewrites funktioniert; `base: './'`.

## Befehle

```bash
npm install
npm run dev          # Entwicklungsserver
npm run build        # tsc + vite build nach dist/
npm run test         # Vitest (Unit/Komponenten)
npm run test:e2e     # Playwright, Chromium + WebKit, gegen vite preview
npm run lint         # tsc --noEmit
```

Browser: Playwright nutzt `/opt/pw-browsers` (in der Cloud-Umgebung vorinstalliert, WebKit nachgeladen).
`@playwright/test` ist auf die installierte Version gepinnt.

## Struktur

```
src/
  db/          Dexie-Schema, Typen (Datenmodell aus Bauauftrag §4)
  domain/      reine Logik ohne UI: Kartenpaket-Schema (zod), Import, Cloze, FSRS, Lerntag,
               Serie, Warteschlange, Lernstand-Export/-Import
  pdf/         pdf.js-Anbindung, Seitenrenderer
  ui/          Bildschirme und Komponenten
  router.ts    Hash-Router
testdaten/     erfundenes Beispiel-Kartenpaket + erzeugtes Beispiel-PDF
e2e/           Playwright-Tests
```

## Entscheidungen (mit Kilian abgestimmt bzw. getroffen)

- **Abfrage-Einheit:** Lückentext mit mehreren Lücken → je Lücke eine eigene Abfrage mit eigenem
  FSRS-Stand (wie Anki). `abfrageId = karteId` bzw. `karteId#c1`, `karteId#c2` …
  `Lernereignis` speichert `karteId` **und** `abfrageId`; `FsrsZustand` ist nach `abfrageId` geschlüsselt.
  „Neue Karten pro Tag“ zählt Abfragen. (Kilian, 2026-12-08)
- **Lerntag beginnt um 4:00 Uhr** lokaler Zeit (für Fälligkeit „heute“, neue pro Tag, Tagesziel, Serie). (Kilian)
- **Serie:** ein Tag zählt als gelernt ab einer Bewertung. Pro Kalenderwoche (Mo–So) überbrücken bis zu
  2 Tage ohne Lernen die Serie als Joker. Heute noch nicht gelernt bricht die Serie nicht. (Kilian)
- **FSRS-Zustand ist Cache.** Wahrheit = Lernereignisse (nur anhängen). Neuberechnung durch Abspielen
  aller Ereignisse einer Abfrage in zeitlicher Reihenfolge ab `createEmptyCard(ersterZeitpunkt)`.
  Fuzz aus (deterministisch).
- **Karten-IDs aus Paketen:** `<paket.id>/<karte.id>` (stabil für Re-Import); Konflikt-IDs ebenso.
  Neue IDs sonst per `crypto.randomUUID()`.
- **Re-Import eines Pakets:** Karte mit `bearbeitet = true` (Nutzer hat Inhalt geändert) → übersprungen.
  Unveränderter Inhalt → übersprungen. Geänderter Inhalt → aktualisiert und wieder `vorgeschlagen`.
- **Lernstand-Import:** Ereignisse per `id` vereinigt; Karten: jüngeres `geaendertAm` gewinnt;
  Lernpfade/Konflikte/Pakete/Dokumente per `id` vereinigt; lokale Einstellungen bleiben (Gerätename!).
- **PDF-Speicher:** `Dokument.daten: ArrayBuffer` statt `blob: Blob` – WebKit/Safari (privat, Playwright)
  kann Blobs nicht in IndexedDB speichern. (Kilian, 2026-12-08)
- **Lernpfad „sicher“:** eine Karte ist sicher, wenn alle ihre Abfragen sicher sind; gezählt werden
  alle Karten der Station außer verworfenen.
- **Lern-Reihenfolge:** fällige Wiederholungen (nach Fälligkeit), dann neue Karten (nach Station),
  zuletzt Lernschritte, die in ≤ 20 Min. fällig werden (vorgezogen, wie Anki). Dieselbe Abfrage nie zweimal direkt hintereinander, wenn es Alternativen gibt.
- **Bewertungsvorschlag** (richtig = Gut, falsch = Nochmal) nicht nur bei mc, sondern auch bei
  reihenfolge und zuordnung; immer änderbar.
- **FSRS-Cache speichert Datumswerte als ISO-Text** (`GespeicherteFsrsKarte`), Umwandlung über
  `speicherbar()` / `normalisiereCard()`.
- **Heute:** „fällig heute“ = Abfragen angenommener Karten mit Fälligkeit vor dem nächsten Lerntag;
  „neue Karten heute“ = verbleibendes Tageskontingent; Export-Hinweis erst, wenn schon gelernt wurde.
  Standard-Tagesziel 10 Minuten (im Bauauftrag nicht festgelegt).
- **Lernstand-Datei:** `format: 'ota-lernapp-lernstand'`, `version: 1`; enthält zusätzlich Paket- und
  Dokument-Metadaten. Mit PDFs: ZIP mit `lernstand.json` + `pdfs/<sha256>.pdf`. FSRS-Zustände werden
  nicht exportiert, sondern beim Import aus den Ereignissen berechnet. Vorhandene PDFs (gleicher
  Dateiname) werden beim Import nicht überschrieben.
- **Export zweistufig:** „Lernstand exportieren“ erzeugt die Datei, danach „Teilen“ (Web Share, nur wenn
  `navigator.canShare` Dateien erlaubt) oder „Als Datei speichern“. Grund: Safari verlangt für
  `navigator.share` eine frische Nutzeraktion; das ZIP-Erzeugen davor ist asynchron.
- **Dauerhafter Speicher** wird beim ersten Start einmal angefordert (`meta.persistAngefragt`),
  in den Einstellungen erneut anforderbar.
- `dauerMs` eines Lernereignisses wird auf 60 s gekappt (Pausen verfälschen sonst das Tagesziel).

### Phase 2

- **Schema v2 auf einmal** (Phase 2, entschieden): alle neuen Tabellen (`seitentexte`, `glossar`, `bilder`,
  `pruefungen`, `probeklausuren`, `kiverbrauch`, `kieinstellungen`) kommen in einer Dexie-Version 2,
  damit es nur eine Migration gibt. Neue Kartenfelder sind optional.
- **Seitentexte** werden beim PDF-Import (Bibliothek, „PDF zuordnen“) ausgelesen; für PDFs aus einem
  Lernstand-ZIP gibt es im Vorschlags-Bildschirm „Text auslesen“. `id = <dokumentId>#<seite>`.
  Zeilen entstehen aus pdf.js-Textstücken nach Grundlinie (Toleranz: halbe kleinere Schrifthöhe).
- **Bereinigung** (Phase 2, entschieden): „häufige Zeile“ erst ab mindestens 3 Seiten *und* > 30 %
  (sonst verschwände bei kurzen PDFs jeder Text). Seitenzahl = „12“, „Seite 12“, „12 / 40“, „Folie 3 von 20“.
- **Abschnitte** (Phase 2, entschieden): „inhaltsreich“ = mindestens 3 Zeilen nach Bereinigung; „taugt als
  Titel“ = 2–80 Zeichen, enthält Buchstaben, endet nicht auf Satzzeichen. Erste Seite beginnt immer einen
  Abschnitt. Der Nutzer verschiebt Grenzen (früher/später/entfernen/neu); Station „je Abschnitt“ ist Standard.
- **Regeln** (Phase 2, entschieden; Richtung in Phase 3 durch B4 ersetzt, siehe Phase 3): Klammer-Regel nur
  für Listenpunkte oder Blöcke aus ≥ 2 solchen Zeilen; Klammern mit Ziffern oder „z. B./ca./vgl.“ zählen nicht.
  Steckbrief braucht ≥ 2 Feld-Zeilen; Organ = Folientitel (ohne „Steckbrief“); Genitiv-Artikel per Faustregel
  (weibliche Endungen/Wortliste → „der“, sonst „des“). Aufzählung entfällt, wenn alle Punkte Begriffspaare
  sind (die Klammer-/Pfeil-Regel deckt sie ab) oder die Überschrift eine Reihenfolge nahelegt (dann nur
  Reihenfolge-Karte). Nummerierte Liste ohne Reihenfolge-Wort → Aufzählung. Fragen-Karten: `hinten` leer,
  Hinweis „Antwort ergänzen“ (Annehmen bleibt möglich, Bearbeiten verlangt eine Antwort).
- **Gleicher Vorschlag auf mehreren Seiten** wird zu einer Karte zusammengeführt (Quelle nennt alle Seiten),
  ebenso Dubletten-Seiten. Karten-ID `regel/<dokumentId>/<hash>` (stabil → erneutes Vorschlagen legt nichts
  doppelt an), Widerspruch `regel/<dokumentId>/k/<hash>`.
- **Glossar** bekommt nur Begriffspaare, deren Karten übernommen wurden (abgewählte Paare bleiben draußen).
- **Testdaten:** `testdaten/beispiel-folien.json` beschreibt die erfundenen Folien; `npm run beispiel-pdf`
  erzeugt daraus das PDF (31 Seiten; 1–20 wie Phase 1, 21–31 Regel-Muster, Fußzeile, Dublette S. 26 = S. 24,
  Widerspruch Länge S. 24 ↔ S. 27).
- **Navigation** (Phase 2, entschieden): untere Leiste Heute · Lernpfad · Prüfen · Bibliothek · Mehr.
  „Einstellungen“ und alle neuen Bereiche (Karten, Glossar, Prüfungen, Probeklausur, Statistik, Tutor)
  liegen unter „Mehr“, damit am iPhone jede Trefffläche groß bleibt. Lupe für die Suche oben (M10).
- **Eigene Karten** (Phase 2, entschieden): Standard-Station „Eigene Karten › Allgemein“ (Lernpfad `eigene`,
  entsteht bei Bedarf); neue Stationen in jedem Lernpfad anlegbar. Ohne Unterlage ist die Folienangabe
  optional. Editor `#/karte/neu?dok=&seite=&station=&typ=&vorne=&hinten=` bzw. `#/karte/<id>`.
- **Text von der Folie** (Phase 2, entschieden): pdf.js-Textebene über der Folie; die letzte Markierung wird
  gemerkt (iOS hebt sie beim Tippen auf einen Knopf ggf. auf). „→ Rückseite“ hängt bei Auswahl/Reihenfolge/
  Zuordnung eine Zeile an die Antwortliste an. Die gezeigte Folie wird automatisch als Quelle ergänzt.
- **Lücke per Antippen:** Wort antippen → nächste Lücke `{{cN::…}}` (N = höchste + 1); Lücke antippen → wieder Text.
- **Rückgängig** (Phase 2, entschieden): nur die letzte Bewertung der Sitzung (eine Stufe). Storno-Ereignis
  übernimmt `bewertung` des Originals, `dauerMs = 0`. Lernzeit zählt die zurückgenommene Bewertung weiter (die
  Zeit wurde gelernt); Zählungen (neue heute, Bewertungen, Serie, FSRS) nur wirksame Ereignisse. Fällt die
  letzte wirksame Bewertung weg, wird der FSRS-Cache der Abfrage gelöscht (Abfrage gilt wieder als neu).
- **Bild-Verdecken** (Phase 2, entschieden): Bild aus Folien-Ausschnitt (Rahmen auf der gerenderten Seite; ohne Rahmen
  ganze Folie) oder Foto/Bild vom Gerät; lange Kante auf 1600 px verkleinert, WebP (Safari: JPEG-Fallback). Rechtecke
  relativ (0–1), IDs `o1, o2 …`, Mindestgröße 1,5 % (Antippen erzeugt nichts). Abfrage-IDs `karteId#oN`. Modus „eins“
  (Standard) / „alle“. Frage-Standard „Was ist hier verdeckt?“. Ersetztes Bild wird gelöscht, wenn keine Karte es nutzt.
  Im Kartenpaket ist das Bild eine `data:`-URL (`bild`), gespeichert unter `<paket>/bild/<karte>` (Maße 0 = unbekannt).
  Lernstand mit Bildern ist immer ein ZIP (`bilder/<id>.<endung>`), auch ohne PDFs. Bild-Verdecken kommt nicht in die
  Probeklausur (dort nicht sinnvoll bewertbar ohne Selbstbewertung je Rechteck).
- **Volltextsuche** (Phase 2, entschieden): minisearch-Index wird beim Öffnen von `#/suche?q=` aus allen Karten
  (außer verworfenen), Folientexten und Glossar gebaut (kein dauerhafter Index – bleibt automatisch aktuell).
  Mehrere Wörter = alle müssen vorkommen (AND). Tippfehler-Toleranz 1 erst ab 4 Zeichen (sonst zu viele Zufallstreffer).
  Lupe oben rechts auf jedem Bildschirm (außer auf der Suche selbst). Folientreffer → `#/dokument/<id>?seite=n&suche=…`.
- **Glossar-Bildschirm** (Phase 2, entschieden): unter „Mehr“; sortierbar nach Deutsch oder Fachbegriff; „als Karte“ öffnet
  den Editor vorausgefüllt (vorne = deutsch, hinten = Fachbegriff, Quelle = Glossar-Seiten).
- **Prüfungskalender** (Phase 2, entschieden): Countdown in Kalendertagen ab dem heutigen Lerntag (4-Uhr-Grenze).
  „Stoff bereit“ = sichere / alle nicht verworfenen Karten der zugeordneten Stationen. Lernplan: Einführungstage =
  heute bis einschließlich Termin − 2 (mindestens 1), empfohlen = ⌈neue Abfragen angenommener Stoffkarten / Tage⌉.
  „übernehmen“ setzt `einstellungen.neuePlan {wert, bis, pruefungId}`; bis `bis` gilt dieser Wert statt „Neue pro Tag“,
  danach automatisch wieder die Einstellung. Neue Karten der Stationen des nächsten Termins kommen zuerst (auch ohne
  übernommenen Plan). Löschen = Markierung `geloescht` (übersteht den Abgleich), entfernt einen zugehörigen Plan.
  .ics: mit Uhrzeit schwebende Ortszeit und 2 h Dauer, sonst ganztägig; Erinnerung 1 Tag vorher. Vergangene Termine
  ohne Ergebnis erscheinen auf „Heute“ als Hinweis. Lernstand enthält `pruefungen` (jüngeres `geaendertAm` gewinnt).
- **Probeklausur** (Phase 2, entschieden): eine Frage je Karte (Lückentext: alle Lücken als Eingabefelder; Vergleich
  ohne Groß-/Kleinschreibung, Umlaut-Schreibweise und Satzzeichen). Kategorien: neu = keine Abfrage gelernt, sicher =
  alle Abfragen sicher, sonst unsicher; fehlt eine Gruppe, füllen die anderen auf. Jede Frage 1 Punkt: richtig 1,
  teilweise 0,5 (mindestens die Hälfte der Lücken/Positionen/Paare bzw. Selbstbewertung), falsch 0; unbeantwortet =
  falsch; mc nur ganz oder gar nicht. Prozent auf eine Nachkommastelle. **Alle nicht ganz richtigen** Karten (auch
  „teilweise“) bekommen `schwaeche` (sicherer fürs Lernen). Laufende Klausur nur im Arbeitsspeicher (Neuladen bricht
  ab). Zeitablauf gibt automatisch ab. Notenschlüssel und „Prüfungs-Lernplan aufheben“ in den Einstellungen.
- **Meine Schwächen** (Phase 2, entschieden): kein eigener gespeicherter Lernpfad, sondern Karten mit `schwaeche`;
  Block oben auf „Lernpfad“ mit „Schwächen üben“ (`#/lernen?modus=schwaechen`, alle Abfragen dieser Karten, früheste
  Fälligkeit zuerst, Bewertungen zählen normal für FSRS). Das Flag fällt nach zwei wirksamen Bewertungen Gut/Leicht in
  Folge seit der Markierung (über alle Abfragen der Karte, in jeder Sitzungsart). Rückgängig setzt ein bereits
  entferntes Flag nicht wieder. Lernstand enthält `probeklausuren`; das Flag reist mit der Karte (`geaendertAm`).
- **Statistik** (Phase 2, entschieden): eigene SVG/HTML-Diagramme nach dem Daten-Visualisierungs-Leitfaden: einfarbige
  Balken (Blau `#257de0`, dunkel `#338ced`), Kartenbestand als geordnete Blau-Rampe hell → dunkel (je Modus eigene,
  geprüfte Stufen), Ziellinie gestrichelt, Tooltip bei Hover/Antippen, „Als Tabelle“ unter jedem Diagramm. Lernzeit zählt
  wie „Heute“ auch zurückgenommene Bewertungen. Prognose: überfällige Abfragen zählen zu heute. Trefferquote: Wiederholung =
  jede wirksame Bewertung einer Abfrage außer der ersten. Bestand in **Abfragen** angenommener Karten (FSRS-Stand gilt je
  Abfrage): neu / Lernschritte (Learning, Relearning) / Wiederholung / sicher.
- **KI-Funktionen** (Phase 2, entschieden): Standardmodell = kleinstes aktuelles Modell `claude-haiku-5-5`, wählbar auch
  Sonnet 5.5 / Opus 5.5 (Tutor eigenes Modell). Preise in US-Dollar je 1 Mio. Token von der Anthropic-Preisliste (Stand 2026-11:
  Haiku 0,10/0,50 $, Sonnet 2/10 $, Opus 4/20 $), Euro = Dollar × Kurs (Standard 0,86, änderbar); Haikus Aufpreis über 100 K Token
  Eingabe ist nicht abgebildet (unsere Anfragen sind klein). Alles liegt nur in `kieinstellungen` (Schlüssel `ki`), nie im Lernstand;
  `kiverbrauch` bleibt ebenfalls auf dem Gerät (Budget je Gerät – das Anbieter-Limit deckt den Rest). Kostenschätzung = Zeichen/4
  **+ 25 % Aufschlag** (deutsche Fachsprache braucht mehr Token) + volle maximale Ausgabe; laufende Aufrufe werden vorgemerkt,
  damit parallele Aufrufe den Deckel nicht gemeinsam reißen. Gesperrt, sobald Verbrauch ≥ Deckel (bis Monatserster, lokale Zeit).
  Max. Ausgabe je Zweck: Vorschlagen 6000, Erklären 1500, Tutor 2000, Bewerten 800, Test 200 (inkl. Denkschritte; `effort` medium
  beim Vorschlagen, sonst low). `anthropic-version: 2023-06-01`, kein SDK. Fehlgeschlagene Aufrufe kosten nichts und werden nicht verbucht.
  Meldet die API eine längere Modellbezeichnung (Datumszusatz), gilt der Preis des Eintrags, mit dem sie beginnt, sonst der
  des angefragten Modells. **„Alles löschen“ behält den KI-Verbrauch des laufenden Monats** (nur Zeit/Modell/Token/Betrag),
  sonst ließe sich der Deckel durch Löschen umgehen; Schlüssel und Einstellungen werden gelöscht. (Sicherheitsprüfung 2026-12-09)
- **Lernstand-Import Bilder:** nur `image/webp`, `image/jpeg`, `image/png` (mehr erzeugt die App nicht).
- **KI-Vorschläge** (Phase 2, entschieden): bereinigter Seitentext, abschnittsweise in Paketen ≤ 5 Seiten; Antwort als JSON
  `{karten:[…]}` (basic/cloze/mc/reihenfolge/zuordnung, `seiten` Pflicht und innerhalb des Pakets), zod-geprüft, ungültige verworfen.
  Ziel = Lernpfad des Dokuments wie beim Regel-Import (`regel/<dokumentId>`), Station je Abschnitt. ID `ki/<dokumentId>/<hash>`
  (erzwungenes Neuauswerten legt gleiche Karten nicht doppelt an). Merker `kiAusgewertet` je Seite erst nach erfolgreichem Aufruf.
- **Erklär mir das / Antwort bewerten / Tutor** (Phase 2, entschieden): Erklären beim Lernen nach dem Aufdecken und im Karten-Editor.
  Antwort bewerten nur bei basic: beim Lernen optionales Antwortfeld (Tastatur-Diktat genügt), KI-Ergebnis richtig/teilweise/falsch
  → Vorschlag Gut/Schwer/Nochmal (änderbar); in der Probeklausur setzt es die Selbstbewertung vor (änderbar). Tutor unter „Mehr“:
  Volltextsuche ohne Füllwörter (AND, sonst ODER) wählt 5 Folien als [Q1]–[Q5]; Belege werden zu Links `#/dokument/<id>?seite=n`;
  Verlauf nur im Arbeitsspeicher, die letzten 6 Nachrichten gehen als Kontext mit. KI-Knöpfe erscheinen nur, wenn KI an + Schlüssel da.
- **E2E mit KI:** Fixture-Option `erlaubteHosts` (nur `api.anthropic.com` in `ki.spec.ts`), Messages-API per `page.route` gemockt,
  Service Worker dort blockiert. Alle anderen Specs bleiben bei „keine fremden Anfragen“.
- **Erste Schritte** (Phase 2, entschieden): keine blockierende Einblendung, sondern eine blätterbare Karte (3 Schritte) oben auf
  „Heute“ – erscheint beim ersten Start, solange keine Karten da sind, bis „Los geht’s“/„Überspringen“ (`meta.ersteSchritte =
  'erledigt'`); „Erste Schritte erneut zeigen“ in den Einstellungen setzt `'zeigen'` (dann auch mit Karten sichtbar).
  **Ersetzt (2026-12-10, Kilian): Rundgang** (`src/ui/komponenten/Rundgang.tsx`). Die Karte auf „Heute“ begrüßt nur noch und bietet
  „Rundgang starten“/„Überspringen“. Der Rundgang (19 Schritte, seit 2026-12-11 mit „Erfolge und Lerngruppe“) ist ein nicht blockierendes Feld unten über der Navigation; „Weiter“/
  „Zurück“ wechseln selbst die Seite (Bibliothek, Prüfen, Heute, Lernpfad, Suche, Mehr, Karten, Glossar, Prüfungen, Probeklausur,
  Ausbildung, Mündliche/Praktische Prüfung, Statistik, Einstellungen, Hilfe) und heben den wichtigen Knopf hervor (Selektor oder
  `text:<Beschriftung>`, kurz nachgesucht, weil Seiten asynchron laden). Die Lernsitzung selbst wird nicht geöffnet (würde Karten
  verbrauchen) – „So lernst du“ erklärt sie auf „Heute“. Im Bibliothek-Schritt „Beispiel laden“ ohne Seitenwechsel, solange keine Karten
  da sind. Knöpfe stehen fest unten im Feld, nur der Text scrollt (iPhone). Zustand nur im Arbeitsspeicher; Escape/„Beenden“ schließt.
  Neu starten: Einstellungen und Hilfe („Rundgang durch die App starten“). Einstiegsanleitung zum Weitergeben: `docs/ANLEITUNG_EINSTIEG.md`.
- **Erinnerung** (Phase 2, entschieden): Zeile über dem Lernen-Knopf auf „Heute“ („Noch N Minuten bis zum Tagesziel.“ bzw. „Tagesziel
  erreicht“), nur wenn es etwas zu lernen gibt. **Keine Benachrichtigungen:** Ohne Server/Push feuert die Notification-API nur bei
  geöffneter App – das wäre keine echte Erinnerung, deshalb weggelassen (Bauauftrag erlaubt das).
- **Sitzung** (Phase 2, entschieden): Fortschritt = bewertet / (bewertet + noch offene Abfragen inkl. vorgezogener Lernschritte), wird
  nach jeder Bewertung neu berechnet (wiederkehrende Lernschritte verlängern die Sitzung ehrlich); im 5-Minuten-Modus läuft der Balken
  mit der Zeit, im Schwächen-Modus gibt es keinen. Abschluss: Lernzeit (Summe der gekappten Dauern), Trefferquote (Gut/Leicht wie in
  der Statistik), Verteilung der vier Bewertungen; Rückgängig nimmt die letzte Bewertung auch aus der Zusammenfassung.
- **Schriftgröße** (Phase 2, entschieden): Grundschrift 17 / 19,5 / 22 px über `html[data-schrift]` (alles in rem skaliert mit).
  Fokusrahmen 3 px in Akzentfarbe für alle fokussierbaren Elemente (`:focus-visible`, Segmente/Schalter per `:focus-within`).
  E2E prüft auf allen Hauptseiten, dass jedes Bedienelement einen zugänglichen Namen hat.
- **Leistung** (Phase 2, entschieden): Messdaten aus `src/test/leistungsdaten.ts` (erfunden); Unit-Test misst Filtern/Index/Suche,
  E2E schreibt 5.000 Karten + 2.000 Folien direkt in die IndexedDB und misst Kartenbrowser (Laden < 3 s, Filtern < 1 s) und Suche
  (Öffnen inkl. Indexaufbau < 5 s, neue Anfrage < 1,5 s). Gemessen (Chromium, Cloud-Container): ~0,5 s / 0,03 s / ~1 s / 0,04 s.
- **Updates** (2026-12-09, mit Kilian): kein automatisches Neuladen (`registerType: 'prompt'`). Liegt eine neue Version bereit,
  zeigt die App „Neue Version verfügbar. · Neu laden“; erst der Knopf aktiviert sie (eigener `controllerchange`-Hörer, Rückfall
  nach 4 s). Grund: ein Update darf keine Lernsitzung oder laufende Probeklausur abbrechen. App ganz schließen aktualisiert ebenfalls.
  E2E (`offline.spec.ts`, Chromium) verändert dazu kurz `dist/sw.js` – `context.route` greift beim Nachladen des SW-Skripts nicht.
  Nachtrag (2026-12-09, Kilian bekam das Update am iPhone nicht): Browser prüfen den SW sonst nur beim Seitenstart, eine
  Home-Bildschirm-App wird aber meist nur aus dem Hintergrund geholt. Deshalb `registration.update()` bei `visibilitychange`
  (sichtbar), `pageshow` (aus dem Cache) und stündlich; in Einstellungen › Gerät „App-Version“ (Baudatum + Commit, `__APP_VERSION__`)
  und „Nach Updates suchen“ (`sucheUpdate()` in `src/ui/update.ts`).
- **Gerätegrößen-Test** (`geraete.spec.ts`): iPhone 14, iPad Air hoch/quer, Surface – auf allen Bildschirmen kein seitliches
  Überlaufen, jedes Bedienelement ≥ 44 × 44 px (Links im Fließtext ausgenommen). Segmente mit vielen Teilen brechen um.
- **Barrierefreiheit** (`barrierefreiheit.spec.ts`): axe (`@axe-core/playwright`, nur Test-Abhängigkeit) prüft alle Bildschirme
  nach WCAG 2.1 A/AA, hell und dunkel, mit Beispieldaten. Erfasst nur den sichtbaren Zustand (z. B. nicht „KI an“).
- **Kartenbrowser:** 50 Karten je Seite („Weitere anzeigen“); Station ändern gilt als Bearbeitung
  (`bearbeitet = true`, Paket-Re-Import überschreibt nicht).

### Phase 3

- **Plan** (Bauauftrag Phase 3 §5): M16 → M22 nacheinander, jeweils lint + Unit + E2E (Chromium und WebKit), Commit, Push.
  `docs/GERAETETEST.md` fehlte zu Beginn von M17 → erst vorbeugende Härtung, Kilian fragen, M18 ff., M17 am Ende fertig.
- **Schwerpunkte:** `Lernpfad.schwerpunkte` gibt es seit Phase 1 als `string[]` (Pflichtfeld, frei). Statt eines zweiten
  Feldes wird es zu `(number | string)[]`: Zahlen 1–8 sind Kompetenzschwerpunkte, Texte bleiben alte freie Angaben
  (`spNummern()` liest auch „3“ / „SP 3“). `Station.schwerpunkte?: number[]` überschreibt den Lernpfad.
- **Lernstand-Version:** Der Export ist schon `version: 2` (Phase 2), bleibt 2. zod entfernt unbekannte Felder still
  (kein `.strict()`), ältere Apps ignorieren also neue Felder/Tabellen – **aber** eine Karte vom neuen Typ `fall` lässt
  den Import in der Phase-2-App scheitern (Typ-Enum). An Kilian gemeldet; ab Phase 3 überspringt der Import Karten
  unbekannten Typs, statt die Datei abzulehnen.
  (Kilian, 2026-12-09: hinnehmen, ab jetzt tolerant.)
- **Kein echtes PDF in der Bau-Sitzung** (Kilian, 2026-12-09: „ohne PDF weiter“): M16 wird nur an erfundenen
  Struktur-Seiten geprüft; Kilian misst mit `npm run regelcheck -- <pdf>` selbst vorher/nachher.
- **SP-Titel** (Kilian, 2026-12-09): Kurztitel aus dem Bauauftrag. Nachtrag 2026-12-09: Netz für gesetze-im-internet.de
  freigegeben und gegengelesen – Langtitel und Stunden = Wortlaut Anlage 3; § 28 Abs. 4 (Klausuren SP 1 / 2 / 5+8, je 120 Min.),
  § 34 Abs. 3 + § 35 (mündlich SP 3, 4, 6, 30–45 Min.), § 41 (Ablaufplan 90, Fallvorstellung ≤ 20, Reflexion ≤ 20 Min.) bestätigt;
  § 39 Abs. 3: praktischer Teil umfasst SP 1–8 → „staatlich praktisch“ schlägt jetzt SP 1–8 vor, SP 7 heißt „nur im praktischen Teil“.
- **Regel-Import 2.0 (M16)** (Phase 3, entschieden; Befunde B1–B13, Tests an `testdaten/folien-struktur.json`):
  - Fußzeilen (B1): Häufigkeit über den Zeilenkern ohne Zahlen am Anfang/Ende und über gemeinsame Anfänge (≥ 3 Wörter);
    „häufig“ = ≥ 3 Seiten und > 30 % aller Seiten **oder** (für zusammengefügte Sätze) ≥ 8 Seiten und > 50 % der Spanne
    zwischen erstem und letztem Vorkommen. Auch „… – Google Suche“ und URL-Zeilen fallen weg.
  - Seitentexte speichern zusätzlich `layout` (x, Schrifthöhe je Zeile); ältere Seitentexte ohne Lage funktionieren weiter,
    der Vorschlag-Bildschirm bietet „Text neu auslesen“ an. `stueckeZuZeilen(stuecke, seitenBreite)` → `TextZeile[]`.
  - Titelfolie (B2): ≤ 3 Zeilen, ≤ 12 Wörter, jede Zeile titeltauglich (kein Punkt/Feld/Pfeil); mit Höhen muss die größte
    Zeile ≥ 1,2 × Median-Schrifthöhe des Dokuments sein. Ausgeschlossen: Fragen?, Agenda, Inhalt, Lernziele, Überblick,
    Wiederholung(sfragen), Vielen Dank, Beschriftungsfolien, Browser-Reste/URLs. Gleiche Titel in Folge = ein Abschnitt;
    Titelfolie direkt nach Titelfolie → späterer Titel gilt. Abschnitt ohne Titelfolie (Satzbeginn) → erste titeltaugliche Zeile.
  - Foliensätze (B3): Titelfolie mit Kursangabe (Kurs/Modul/Teil II …) oder Wechsel des Fußzeilenkerns in den beiden
    untersten Zeilen (Grenze rückt über vorangehende Seiten ohne Fußzeile). Stationstitel ohne „Teil II/Fortsetzung“ →
    gleichnamige Abschnitte verschiedener Sätze landen in derselben Station.
  - Pfeil (B4/B5): ≤ 4 Wörter je Seite, keine Zahl/„…“/Komma/„und“ → Begriffspaar nur bei genau einem Fachbegriff (Richtung
    folgt dem Fachbegriff), sonst eine neutrale Karte „A → ?“ (Kennzeichen „Richtung unklar“). Längere Seiten usw. →
    „Wohin/wozu führt A?“ (Kennzeichen „Beziehung“, kein Glossar); Subjekt mit Zahl („Paar 1“) oder Platzhalter → nichts.
    Fachbegriff = Endungen -us/-um/-a/-ae/-is/-on/-ia/-x/-as/-ix/-ex/-en (ohne typisch deutsche wie -nis/-ion/-raum/-tum),
    Abkürzungen A./V./N./M./Lig./Aa./Vv. …, kleine Liste (Gaster, Hepar …), Glossar. Klammer: Fachbegriff außen → getauscht.
  - Steckbrief (B6/B7): Teil-Überschrift = Zeile ohne Feld vor einem Feld-Block oder „Pars …/Abschnitt/1./Arteriell/Venös“;
    Schlüssel Organ + Teil + Feld. Karte „Länge der Pars cervicalis des Ösophagus“, bei Adjektiv-Teilen „… des Ösophagus
    (arteriell)“. Genitiv-s für deutsche männliche Organe („des Magens“). Widerspruch nur, wenn jede Seite für den Schlüssel
    genau einen Wert hat; Werte ohne „ca.“, Strich-Varianten gleich.
  - Folgezeilen (B8): ohne Aufzählungszeichen und eingerückt, klein beginnend oder Vorgänger endet offen (Komma, und, die …).
  - Aufzählung (B9): Überschrift = Zeile davor, sonst erste Zeile der Seite; nichts auf Agenda/Inhalt/Lernziele/Überblick;
    Punkt > 25 Wörter → Kennzeichen „Langer Punkt – besser als Lückentext“.
  - Spalten (B10): Lücke > 25 % der Seitenbreite an gleicher Stelle (± 5 %) in ≥ 2 Reihen → Kopf, linke, rechte Spalte, Rest.
  - Reihenfolge (B11): nummerierte Punkte (ändert die Phase-2-Entscheidung „nummeriert ohne Signalwort → Aufzählung“),
    Signalwort in Überschrift, Block oder Seite („von … nach …“), Tabellenzeilen „1 Pars …, 2 …“ (≥ 3).
  - Beschriftungsfolien (B12) → Liste „Bild-Verdecken anlegen“ (`#/bildkarte/neu?dok=&seite=`), keine Karten.
  - Dubletten (B13): Seiten < 5 Wörter zählen nie; Jaccard ≥ 0,85 oder Containment ≥ 0,9 (≥ 8 Wörter); fehlt der einen
    Seite eine Zeile mit Zahl der anderen, ist es eine andere Aussage. Original = Seite mit mehr Text.
  - „Warum?“ zeigt Regel und Quellzeilen; „Ähnliche verwerfen“ wählt offene Vorschläge derselben Regel im selben Abschnitt ab.
  - Regel-Feedback: Karten tragen `regel {name, muster}` (Muster = normalisierte Blocküberschrift, sonst Folientitel ohne
    Zahlen). Annehmen/Verwerfen in der Prüf-Warteschlange zählt nur aus „vorgeschlagen“. Muster mit ≥ 5 Fällen und
    ≥ 80 % verworfen: im Vorschlag-Bildschirm hinten, vorab abgewählt, Marke „oft verworfen“. Tabelle `regelfeedback` lokal.
  - `npm run regelcheck -- <pdf|json>`: Bericht nach `lokal/`; `--auswerten <bericht>` zählt `[ok]/[ändern]/[weg]` und
    `[echt]/[falsch]` bei Widersprüchen. Stichprobe 40 mit festem Seed.
- **Lernzettel** (2026-12-09, 8 echte PDFs von Kilian in `lokal/pdf/`, iOS-Notizen-Export statt Folien): Steckbrief-Frage mit
  Genitiv nur, wo er sicher stimmt (bekannte Organe, „Pars/Vena …“, A./V./N./M.), sonst neutral „Feld (Teil, Thema)“; Dokumenttitel
  („Lernzettel A/P …“, „Anatomie und Physiologie …“) liefern nur das Thema, „ / “ trennt wie „ – “. Teil-Überschrift nie ein
  Aufzählungspunkt ohne Doppelpunkt, keine Zeile mit „=“/Zahl, muss groß beginnen. Mehrere Felder in einer Zeile („A: … . B: …“) →
  je Feld eine Karte. Klammer-Paar nur mit ≤ 4 Wörtern je Seite, ohne Satzwörter (ist/liegt/im/von …), ohne Zusätze (auch/nur/oder …)
  und mit mindestens einer Seite Fachbegriff oder bekanntes deutsches Organwort. Tests mit erfundenen Zeilen (`Lernzettel-Aufbau`).
  Seiten mit ≤ 5 Wörtern ohne Regel-Treffer, die keinen Abschnitt beginnen, keine Titelfolie sind und keine URL/Browser-Reste
  enthielten → Bild-Verdecken-Kandidat (`ohneText`). „Abb. …/Abbildung/Grafik/Foto“ ist nie ein Abschnittstitel. Seiten mit
  Überschrift + Bild (2026-12-10): der PDF-Import misst je Seite den Anteil des größten Bildes (`Seitentext.bild`, aus der
  pdf.js-Operatorliste über die Transformationsmatrix, `src/domain/bildflaeche.ts`). Kandidat „(mit Abbildung)“, wenn keine Regel greift,
  Bild 20–90 % der Seite (darüber = Folienhintergrund), ≤ 30 Wörter, und der Anteil nicht auf ≥ 3 und > 30 % der Seiten gleich ist
  (Vorlagen-Schmuck). Ältere Seitentexte ohne Messung: „Text neu auslesen“ wird angeboten.
  Aufzählung: allgemeine Überschriften (Lage, Funktion, Aufgaben, Aufbau, Eigenschaften …) bekommen das Thema in Klammern
  (nächste spezifische Überschrift darüber, sonst Thema der Seite); ein Dokumenttitel als Überschrift wird zum Thema.
  Nachtrag (15 PDFs): „X sind/ist/enthält/gibt …:“ ist kein Steckbrief-Feld; Fragewort-Felder heißen sprechend (Was → „Was ist das“,
  Warum → „Ursache“, Wer → „Wer ist betroffen“, Äußerung → „Symptome“); Wert ganz in Klammern verliert sie; Modulnummer („M4 …“)
  zählt zum Dokumentzusatz. Aufzählung: Punkt „Bestandteile:“ (≤ 4 Wörter, endet auf „:“) ist kein Punkt; Überschrift mit > 8 Wörtern
  (ohne Klammerinhalt) ist ein Satz → vorne ohne „Nenne:“. Reihenfolge-Signal nur im Plural („Schichten“, „Abschnitte“, „Phasen“,
  „Schritte“) – „Glanzschicht“ oder „Abschnitt“ allein ist ein einzelnes Teil, keine Folge.
  Nachtrag (2026-12-09): Steckbrief-Teil endet an der nächsten anderen Überschrift (Zeile auf „:“ ≤ 6 Wörter oder kurze
  Zeile ohne Aufzählungszeichen, groß, ohne Satzende/Zahl) – vorher klebte er an allen späteren Feldern (15 PDFs: ~20 Karten
  in 4 Unterlagen bekommen den richtigen Kontext, keine Verschlechterung).
- **Härtung M17 (vorbeugend)** (Phase 3, entschieden; `docs/GERAETETEST.md` fehlt noch → Befunde folgen am Ende):
  - Installations-Hinweis auf „Heute“, wenn nicht `display-mode: standalone` / `navigator.standalone`; Safari-Text
    „Teilen → Zum Home-Bildschirm“, sonst „App installieren“. **Unter** den Lernen-Knöpfen (Einhandbedienung iPhone),
    ausblendbar (`meta.homeHinweis = 'aus'`). Die persisted()-Erklärung stand schon in den Einstellungen.
  - Sicherungs-Erinnerung „Lernstand sichern“: nie exportiert, > 7 Tage oder ≥ 200 Lernereignisse mit `zeitpunkt` nach
    `meta.letzterExport` (auch importierte – sie fehlen ja ebenfalls in der Sicherung). Nur bei vorhandenen Ereignissen.
    **Sicherung mit einem Tipp** (2026-12-10, Ideenliste Punkt 10): Der Hinweis auf „Heute“ (`SchnellSicherung.tsx`) bereitet die
    Datei schon beim Anzeigen vor (ohne PDFs, `exportiereLernstand(…, { merken: false })`, neu bei neuen Ereignissen); „Jetzt sichern“
    ruft `navigator.share` ohne vorherige asynchrone Arbeit auf (Safari-Nutzeraktion), sonst Download. `letzterExport` wird erst nach
    erfolgreichem Teilen/Speichern gemerkt (Zeitpunkt der Datei); Abbrechen zählt nicht. Apple-Geräte: Hinweis „In Dateien sichern“.
  - `accept` zentral in `src/ui/dateitypen.ts` (Endungen + MIME, u. a. `application/x-zip-compressed` für Windows).
  - Exportname `lernstand-<geraet>-<JJJJ-MM-TT-HHmm>.json|zip` (Ortszeit).
  - Import-Zusammenfassung als Tabelle je Art (Karten, Lernereignisse, Lernpfade, Kartenpakete, PDFs, Bilder, Glossar,
    Widersprüche, Prüfungstermine, Probeklausuren): neu / aktualisiert / unverändert. Warnung (blockiert nicht), wenn
    `exportiertAm` älter ist als der jüngste bisher importierte Lernstand desselben Gerätenamens (`meta.letzteImporte`, lokal).
  - Stift/Handballen (`src/ui/zeiger.ts`): Finger, Stift, Maus zeichnen gleich; Berührungen während eines Stiftzugs und bis
    1 s nach dem letzten Stift-Ereignis (auch Schweben) werden ignoriert; setzt der Stift auf, während ein Finger zeichnet
    (Handballen zuerst), übernimmt der Stift (ein vom Ballen verschobenes Rechteck springt zurück). Zweiter Finger zeichnet nicht.
  - Timer: `useJetzt()` (`src/ui/zeit.ts`) tickt jede Sekunde und sofort bei `visibilitychange`/`pageshow`/`focus`;
    Rechnung in `src/domain/timer.ts` ab Start-/Endzeit. Wake Lock per `useBildschirmAn()` in der Probeklausur (später
    Simulationen), neu angefordert beim Zurückkehren; ohne API passiert nichts.
- **Kompetenzschwerpunkte M18** (Phase 3, entschieden):
  - `src/domain/schwerpunkte.ts`: 8 SP (Kurztitel, Stunden, Prüfungsteil, Klausur aus der Bauauftrag-Tabelle; Langtitel =
    Kurztitel bis zum Gegenlesen). §§ 28/29, 34/35, 39, 41 APrV später gegengelesen (siehe SP-Titel).
  - Wirksame SP einer Station = `Station.schwerpunkte` (auch `[]`) sonst SP-Zahlen des Lernpfads. Zuordnung setzt
    `Lernpfad.geaendertAm`; Lernstand-Import: jüngeres `geaendertAm` übernimmt Titel, SP und Stations-SP, Stationen werden
    weiter vereinigt. Paket-Re-Import ohne SP-Zahlen behält die in der App gesetzten (Lernpfad und Stationen).
  - „Ausbildung“ unter „Mehr“ (`#/ausbildung`, Detail `#/ausbildung/<nr>`): Gruppen schriftlich / mündlich / „Praxis und
    Unterricht (ohne eigenen Prüfungsteil)“ (SP 7). Karten = nicht verworfene Karten der Stationen mit dem SP, sicher wie im
    Lernpfad. „PDF zuordnen“ → `#/bibliothek?sp=<nr>`. Im Detail Lernpfade und einzelne Stationen an-/abwählen (Station
    weicht ab → eigene Zuordnung; gleich dem Lernpfad → Angabe entfällt).
  - PDF-Import (Bibliothek): nach dem Import optional „Zu welchem SP gehört …?“ → `Dokument.schwerpunkte`, der Lernpfad
    `regel/<dokumentId>` übernimmt sie (auch nachträglich). Regel-Import: SP-Wahl unter „Ziel“, Vorgabe = SP des Lernpfads
    bzw. des PDFs; nur bei neuem Lernpfad oder Änderung gespeichert. KI-Vorschläge legen den Lernpfad mit den PDF-SP an.
  - Prüfungen: `Pruefung.schwerpunkte` + `klausur`. Stoff = `stationIds` ∪ alle Stationen der SP (dynamisch, `mitSpStoff`,
    auch für Vorrang neuer Karten und Probeklausur). Art „staatlich …“ setzt die SP des Teils (schriftlich je Klausur 1: SP 1,
    2: SP 2, 3: SP 5+8; mündlich SP 3, 4, 6; praktisch SP 1–8 nach § 39 Abs. 3), änderbar. Neue schriftliche: Termine der anderen beiden
    Klausuren gleich mit anlegen (Titel „… – Klausur n“). `Dokument.schwerpunkte` reist nur mit, wenn das PDF im ZIP ist.
  - Bild-Verdecken: Endmaß eines Rechtecks aus dem `pointerup` (WebKit rendert den letzten Move sonst evtl. nicht mehr).
- **Mündliche Fallsimulation M19** (Phase 3, entschieden):
  - Kartentyp `fall`: `vorne` = Situation (im Paket `situation`), `leitfragen` (2–6), `erwartung[]` je Leitfrage, optional
    `schwerpunkte` (sonst die der Station). Abfragen `karteId#f1 …`. Fall-Karten kommen nicht in die Probeklausur.
  - Lernen: Situation + eine Leitfrage, Antwortfeld optional; nach „Aufdecken“ Erwartungspunkte als Checkliste,
    Vorschlag ≥ 80 % Gut / 50–79 % Schwer / < 50 % Nochmal (`fallBewertungsVorschlag`), änderbar.
  - Simulation `#/simulation` (unter „Mehr“ als „Mündliche Prüfung“; aus dem Prüfungskalender bei „staatlich mündlich“ mit
    `?pruefung=`, Vorwahl = mündliche SP der Prüfung, sonst 3/4/6): 2–3 angenommene Fälle der gewählten SP, 30–45 Min.
    **Während der Zeit nur antworten** (und KI-Rückfrage); das Abhaken der genannten Punkte folgt danach ohne Zeitdruck
    (sonst kostet das Abhaken Prüfungszeit). Zeit je Frage = Anzeige bis „Antwort fertig“/„Nächste Frage“ (inkl. Rückfrage).
    Zeit um → automatisch zum Abhaken. Abbrechen verwirft Antworten und Aufnahmen der Simulation. Auswertung `#/simulation/<id>`.
  - Aufnahme je Leitfrage per Knopf (MediaRecorder, nur wenn vorhanden), stoppt beim Weitergehen; `aufnahmen` mit `simulationId`.
    Abspielen/Löschen (einzeln, alle) in der Auswertung; Aufräumen > 30 Tage beim App-Start. E2E legt die Aufnahme direkt in
    die IndexedDB (kein Mikrofon im Testbrowser) und prüft den Export.
  - KI-Prüfer: Rückfrage nach „Antwort fertig“, Bewertungsvorschlag im Hintergrund nach der Rückfrage, beim Abhaken vorausgewählt
    (bis man selbst ändert). „Fall vorschlagen (KI)“ im Vorschlag-Bildschirm: höchstens 5 Seiten ab „Von“, Erwartungspunkte
    zählen nur, wenn ≥ die Hälfte ihrer Wörter (≥ 4 Buchstaben) im gesendeten Text steht; ID `ki/<dok>/fall/<hash>`, Station „Fälle“.
  - Bewertungsknöpfe beim Lernen ohne eigenes `aria-label` (axe: Name muss den sichtbaren Text enthalten).
- **Praktische Prüfung M20** (Phase 3, entschieden):
  - „Praktische Prüfung“ unter „Mehr“ (`#/praxis`, `?pruefung=`, `&teil=fallvorstellung` springt zum Abschnitt). Editor
    `#/ablaufplan/neu?art=ablaufplan|fallvorstellung` bzw. `#/ablaufplan/<id>`, Übung `…/<id>/ueben`, Vortrag `…/<id>/vortragen`.
  - Ablaufplan und Fallvorstellung sind beide `Ablaufplan` (Feld `art`); Abschnitte aus `src/domain/ablaufplan.ts` (Eingriff als
    eigenes Feld). Zeilen: am Griff ziehen (Pointer-Events, Finger/Stift/Maus) oder ↑/↓; Zeile mit Karte verknüpfen (Suche ab 2 Zeichen,
    „Karte öffnen“). Speichern ausdrücklich (Knopf), leere Zeilen fallen weg. Löschen = Markierung `geloescht`. Im Lernstand
    (`ablaufplaene`, jüngeres `geaendertAm` gewinnt).
  - Übung „90 Minuten“ nur mit einem Muster-Ablaufplan (Häkchen „Muster“): je Abschnitt ein Textfeld (eine Zeile je Schritt, Diktat
    geht), Timer ab Start, Zeit um = automatisch abgeben. Vergleich je Abschnitt über normalisierten Text (Groß-/Klein, Satzzeichen,
    Umlaut-Schreibweise; Mehrfachzeilen zählen einzeln) → fehlend / nicht im Muster; Anteil = Treffer / Musterzeilen. Gespeichert als
    `Simulation` (Art `ablaufplan`, `vergleich`); „Ablaufplan geübt: n-mal“ = Anzahl dieser Simulationen (Praxis-Seite und Termin).
  - „Reihenfolge üben“: je Abschnitt mit ≥ 2 Zeilen eine reihenfolge-Karte, ID `ablauf/<planId>/<abschnitt>`, Lernpfad „Praktische
    Prüfung“, Station = Plantitel, `herkunft: 'hand'` + `status: 'vorgeschlagen'` (kein neuer Herkunftswert – ältere Apps würden den
    Lernstand sonst ablehnen). Erneut erzeugen: unverändert/bearbeitet → übersprungen, geändert → aktualisiert und wieder vorgeschlagen.
  - Druck: `window.print()`, eigene Druckansicht (`.nur-druck`), A4 mit 15 mm Rand; Navigation, Kopf und Formular ausgeblendet.
  - Fallvorstellung „Vortragen“: Stichpunkte groß, Restzeit von 20 Min. ab Start, Hinweise „Noch 5 Minuten.“ (15), „Noch 1 Minute.“ (19),
    „Die Zeit ist um“ (20, kein Zwangsende). Optional eine Aufnahme (wie M19, lokal). Beenden speichert eine Simulation (Art
    `fallvorstellung`, Auswertung zeigt Dauer und Aufnahmen).
  - Reflexion: Fall-Karten mit `fallArt: 'reflexion'` (Paket, Editor „Verwendung“, Lernstand); die mündliche Simulation nimmt nur
    `muendlich` (Standard), `#/simulation?art=reflexion` nur Reflexionsfragen, ohne SP-Filter, fest 20 Minuten.
    Testdaten `testdaten/reflexion.kartenpaket.json` (erfunden).
  - Prüfungskalender „staatlich praktisch“: Links Ablaufplan · Fallvorstellung · Reflexion und „Ablaufplan geübt: n-mal“.
- **Lerngruppe M21** (Phase 3, entschieden):
  - Kartenbrowser: Sammelaktion „Als Kartenpaket teilen“ und „Ganzen Lernpfad teilen“ (alle nicht verworfenen Karten).
    Paket = Kartenpaket v1 mit `paket.autor` (Standard Gerätename, änderbar), nur Karteninhalte: kein Lernstand, kein
    `status`/`schwaeche`/`bearbeitet`/`herkunft`, keine Aufnahmen, keine PDFs, keine Widersprüche. Hinweis „Nur eigene Karten teilen …“.
  - Bilder als data:-URL im JSON; mit Bildern wird die JSON-Datei gezippt (`<titel>.kartenpaket.zip`, sonst `.json`). Die Bibliothek
    nimmt Kartenpakete als `.json` oder `.zip` (erste `*.json` im ZIP).
  - Stabil: `paket.id = geteilt-<hash(Geräte-Kennung | Titel)>` (zufällige Kennung nur lokal in `meta.geraeteKennung`) → gleicher
    Titel vom selben Gerät aktualisiert beim Empfänger dasselbe Paket; Karten-IDs = IDs beim Absender (Empfänger: `<paket>/<id>`).
    Lernpfad-ID = Paket-ID; Stationen = (Lernpfad, Station) der Karten, bei mehreren Lernpfaden „Lernpfad › Station“, mit wirksamen SP.
  - Schema gelockert (Phase 3): Karten dürfen ohne Seiten/Unterlage sein (`seiten: []`, `dokumentDateiname: ''`), `paket.quelle` ist
    optional; Seiten ohne Dateiname sind ein Fehler. Karten, die das Schema nicht erfüllen (Frage ohne Antwort …), fallen beim Teilen
    heraus und werden als „ausgelassen“ gezählt.
  - Warteschlange und Bibliothek zeigen „von <autor>“; fehlendes PDF: „Folie n aus <Dateiname> (nicht vorhanden)“ (+ PDF zuordnen).
- **Feinschliff M22** (Phase 3, entschieden): Hilfe `#/hilfe` (Einstellungen oben und unter „Mehr“): Jeden Tag, je Prüfungsteil,
  „So sicherst du deinen Lernstand“, „So nutzt du die App auf drei Geräten“, Lerngruppe. Leistung: `erzeugeFaelle(300)`,
  `erzeugeAblaufplaene(50)` (Unit: Fallauswahl, Vergleich, Lernstand-Abgleich; E2E: Praxis, Simulation, Plan-Editor < 3 s).
  `zustaende.spec.ts` prüft laufende Abläufe (Simulation, Abhaken, Auswertung, 90 Min., Vergleich, Vortragen, Teilen) am iPhone 14
  hell/dunkel mit axe, Überlauf und 44 px; `zuKlein()` liegt in `e2e/helfer.ts`. Abschlussbericht `docs/BERICHT_PHASE3.md`
  (regelcheck-Zahlen vorher/nachher am erfundenen Struktur-Dokument; echtes PDF misst Kilian).
- **Modernes Erscheinungsbild** (2026-12-09, Kilians Wunsch): nur CSS (`stil.css`) – weiche Schatten (`--schatten`,
  `--schatten-hoch`), Radius 16/12 px, Navigation mit Glaseffekt und Pille hinter dem aktiven Symbol, Segmente als Pillen,
  getönte Bewertungsknöpfe, „Mehr“ und Listen (Lernpfad, Bibliothek, Karten, Glossar, Prüfungen) als gruppierte Karte (`.liste.gruppiert`), Fokusring an Eingaben. Dunkler Hintergrund `#0e1114`. Kontraste
  bleiben axe-geprüft (hell/dunkel), Treffflächen unverändert ≥ 44 px.
- **Spielerisches Lernen** (2026-12-09, Kilians Wunsch „moderne Oberfläche, spielerisch, Stärken von Lernplattformen“):
  Heute zeigt die Serie als Karte mit Flamme (farbig, sobald heute gelernt) und Wochenpunkten Mo–So (`berechneSerie().woche`:
  gelernt / joker / verpasst / heute / später; Joker = Tag ohne Lernen, den die laufende Serie überbrückt). Tagesziel, fällig, neu
  als kompakte Dreierreihe, damit „Lernen“ am iPhone (664 px sichtbar) in der unteren Hälfte bleibt. Lernen: dickerer Balken,
  Plakette „n richtig in Folge“ ab 3 Treffern (Gut/Leicht, `trefferInFolge`), Sitzungsende mit einmaligem CSS-Konfetti (nicht bei
  „Bewegung reduzieren“), „Beste Folge“, Verteilungsbalken und „Lern-Serie: n Tage“. Lernpfad als Pfad mit Knoten (✓ geschafft,
  hervorgehoben „als Nächstes“). Keine Punkte/Ligen/Ranglisten: Motivation über Serie, Ziel und Fortschritt, nicht über Vergleich.
- **Beispiel ausprobieren** (2026-12-09, für Kilians ersten Test mit einer zweiten Person): Knopf auf dem leeren „Heute“ und in
  der leeren Bibliothek lädt die erfundenen Testdaten (`beispiel`, `faelle`, `reflexion` + Beispiel-PDF) über Vite-`?url`-Assets
  aus `testdaten/` (Precache enthält dafür `json,pdf`, also offline verfügbar) und springt nach „Prüfen“ – so lernt man die
  Prüf-Warteschlange gleich kennen. Testanleitung `docs/TEST_LERNGRUPPE.md`. E2E `beispiel.spec.ts`.
- **Paket entfernen** (2026-12-09): Bibliothek › „Entfernen“ je Kartenpaket (Rückfrage nennt Karten und Bewertungen) löscht
  Karten, deren Lernereignisse und FSRS-Stände, Widersprüche und Bilder des Pakets; den Lernpfad nur, wenn keine anderen Karten
  und kein anderes Paket ihn nutzen; das PDF bleibt (kann zu anderen Karten gehören). „Beispiel entfernen“ nimmt alle drei
  Beispielpakete und das Beispiel-PDF (falls keine Karte mehr darauf verweist). Ereignisse werden hier ausnahmsweise gelöscht –
  der Nutzer will die Karten ja ganz loswerden. Ein Lernstand-Import von einem Gerät, das das Paket noch hat, bringt es zurück.
  `src/domain/paketentfernen.ts` (+ Test).
- **Prüfen-Liste** (2026-12-09): Stationen nur aus Fall-Karten stehen zuletzt (kurze Karten sind der leichtere Einstieg);
  Vorderseiten in der Liste auf drei Zeilen gekürzt (`.drei-zeilen`), die geöffnete Karte zeigt den ganzen Text.
  Lernpfad-Seite: Lernpfade mit Lernkarten vor reinen Fall-/Reflexionspfaden, sonst nach Titel (vorher Zufall nach ID).
  Lernsitzung: neue Fall-Karten nach den übrigen neuen Karten (vorher entschied die Lernpfad-ID, ob Fälle zuerst kamen).
- **Glossar-Pflege** (2026-12-10, Kilian): `src/domain/glossar.ts`. Einträge merken `karteIds` (Begriffspaar-Karten), `bearbeitet`,
  `geloescht` (alle optional, Lernstand trägt sie mit; jüngeres `geaendertAm` gewinnt, `karteIds` werden vereinigt).
  - Annehmen in „Prüfen“ (jede Herkunft, also auch Kartenpakete) legt für basic-Karten „(Wie heißt der) Fachbegriff für X?“ → Y bzw.
    „Was bedeutet Y?“ → X (Antwort ≤ 5 Wörter, kein Satz) einen Eintrag an bzw. ergänzt Karte und Seiten. Regel-Übernahme wie bisher, jetzt mit `karteIds`.
  - Verwerfen bzw. Paket entfernen: Eintrag, der nur noch an verworfenen/fehlenden Karten hängt, wird **gelöscht** (nicht markiert –
    erneutes Annehmen/Laden holt ihn zurück); von Hand bearbeitete bleiben. Einträge ohne `karteIds` (ältere Stände) bleiben unangetastet.
  - Von Hand: „Eintrag hinzufügen“, „Bearbeiten“ (→ `bearbeitet`, Regel-Import überschreibt den Text nicht mehr), „Löschen“
    (Markierung `geloescht`, damit Abgleich und erneutes Vorschlagen ihn nicht zurückholen). Gelöschte sind in Glossar, Suche und
    Fachbegriff-Erkennung ausgeblendet. Ein gelöschtes Paar von Hand neu anlegen geht.
- **Quellfolie auf breiten Bildschirmen** (2026-12-10, iPad-Test vorbereitet): ab 900 px zeigt die rechte Spalte beim Lernen die
  Folie automatisch **nach dem Aufdecken** (vorher würde sie die Antwort verraten); vorher „Die Quellfolie erscheint nach dem Aufdecken.“
  Schmale Bildschirme unverändert (Knopf „Quelle“ → Overlay). Testanleitung iPad: `docs/TEST_IPAD.md`.
- **Dexie v3** (Phase 3, entschieden): alle neuen Tabellen (`regelfeedback`, `simulationen`, `ablaufplaene`, `aufnahmen`) in einer
  Version, wie in Phase 2.

- **Erscheinungsbild 2026-12-10** (Kilian: „moderner, schicker, wie Apple“): iOS-Palette (`#f2f2f7`/`#000`, Akzent
  `#005bb5` für Text – `#0071e3` nur als Knopffläche, sonst axe-Kontrast < 4,5), Systemschrift, große Titel mit Datumszeile,
  schwebende Glas-Tab-Leiste mit Linien-Symbolen, „Mehr“ als App-Symbol-Liste, Seiten gleiten ein (nur Transform, reduziert
  bei „Bewegung reduzieren“). Auf „Heute“ schwebt der Lernen-Block (fällig · neu · Minuten + Knöpfe) über der Tab-Leiste.
- **Gamification** (Kilian, 2026-12-10: „XP, Level, Abzeichen“; keine Ranglisten): `src/domain/erfolge.ts` berechnet alles
  aus vorhandenen Daten (Lernereignisse, Probeklausuren, Simulationen) – nichts Neues gespeichert, reist also mit dem Lernstand.
  XP je wirksamer Bewertung 10 (+5 bei Gut/Leicht, +5 bei neuer Abfrage – ehrliches „Nochmal“ lohnt sich), Tagesziel 50,
  Tagesaufgabe 20, alle drei 30, Probeklausur 100 + Prozent, Simulation 100. Level n ab 125·(n−1)·n XP, 20 Titel bis
  „Medizin-Meister:in“. Drei Tagesaufgaben (erste immer Tagesziel, zwei aus einem Pool, deterministisch je Lerntag), drei Ringe
  wie Apple Watch (Lernzeit/Tagesziel, 20 Bewertungen, Aufgaben), 25 Abzeichen. Beim Lernen „+N XP“ je Bewertung, am Ende
  gesammelte XP, Level-Aufstieg, neue Abzeichen. Seite `#/erfolge` (unter „Mehr“, Level-Karte auf „Heute“ verlinkt).
- **Meilensteine** (2026-12-10, Ideenliste Punkt 9): Abzeichen mit `meilenstein: true` (b1000, b5000, b10000, s30, s100, s365,
  tage100 = 100 Lerntage ohne Serie, sicher250, sp = ein Kompetenzschwerpunkt mit ≥ 20 Karten ganz sicher, level10). Am Sitzungsende
  eine große Karte „Meilenstein erreicht!“ mit Rückblick aus `Erfolge.gesamt` (dabei seit, Lerntage, Bewertungen, Lernzeit, sichere
  Karten); in der Sammlung umrandet. Weiter nur aus vorhandenen Daten berechnet.
- **Wochenrückblick** (2026-12-10, Kilian: Ideenliste Punkt 4): `src/domain/wochenrueckblick.ts`. Ab Montag auf „Heute“ eine Karte zur
  Vorwoche (Kalenderwoche Mo–So nach Lerntagen): Lernzeit (auch zurückgenommene, wie „Heute“) mit Vergleich zur Woche davor, Lerntage,
  wirksame Bewertungen (davon neu), XP (`Erfolge.xpTage`), Trefferquote der Wiederholungen, stärkste/schwächste Station (≥ 5 Wiederholungen)
  und ein Vorschlag (< 4 Lerntage → Regelmäßigkeit; Station < 70 % → diese üben; Lernzeit < 80 % der Vorwoche; keine neuen Karten).
  Nur wenn in der Vorwoche gelernt wurde; „Rückblick schließen“ merkt die Woche in `meta.wochenrueckblick` (lokal).
- **Prüfungsmodus** (2026-12-10, Ideenliste Punkt 5): `src/domain/pruefungsmodus.ts`. Aktiv, wenn der nächste Termin in 0–7
  Kalendertagen liegt und Stoff hat (inkl. SP-Stationen), außer `meta.pruefungsmodusAus` = diese Prüfungs-ID (lokal, „für diesen Termin
  ausschalten“). Warteschlange (`pruefungsModus` in der Eingabe, auch für die Zahlen auf „Heute“): neue Karten nur aus dem Stoff, ab
  Termin − 1 keine (wie Lernplan-Puffer 2 Tage); fällige Wiederholungen des Stoffs zuerst (sonst nach Fälligkeit). `#/lernen?modus=pruefung`
  „Prüfungsstoff wiederholen“: gelernte Abfragen des Stoffs der nächsten Prüfung, heute noch nicht bewertet, niedrigste
  Abrufwahrscheinlichkeit zuerst, höchstens 30, jede einmal je Sitzung (normale FSRS-Bewertung). Mini-Probeklausur =
  `#/probeklausur?pruefung=<id>&mini=1` (10 Fragen, 10 Min., änderbar), ✓ wenn heute schon eine zur Prüfung geschrieben wurde.
  `LernenSeite` hat jetzt `key = modus` (Wechsel zwischen Modi baut die Sitzung neu auf).
- **Verwechslungsgefahr** (2026-12-10, Ideenliste Punkt 6): `src/domain/verwechslung.ts`, Seite `#/verwechslungen` unter „Mehr“.
  Begriffe = Glossar (nicht gelöscht) + Basic-Karten mit kurzer Antwort (≤ 4 Wörter, kein Satz, Frage ≤ 140 Zeichen, nicht verworfen,
  nicht schon über das Glossar abgedeckt). Paar, wenn gleich viele Wörter und genau ein Wort anders („ein Wort anders“, ab 2 Wörtern)
  oder Levenshtein ≤ 2 und ≤ 25 % bei ≥ 4 Zeichen („ähnlich geschrieben“); gleiche Schreibweise (gefaltet) und gleiche Frage zählen nicht.
  Vorfilter über Eimer (Wortzahl + erste zwei Buchstaben bzw. „alle Wörter bis auf eins“). Sortiert nach „Nochmal“ beider Karten.
  „Anlegen“ erzeugt eine Zuordnungs-Karte „Nicht verwechseln: A oder B?“ (ID `verwechslungen/<hash>`, stabil, Lernpfad
  „Verwechslungsgefahr“ › „Ähnliche Begriffe“, `herkunft: 'regel'`, `vorgeschlagen`); vorhandene bleiben unangetastet.
- **Lerngruppen-Wochenziel** (2026-12-10, Ideenliste Punkt 8): `src/domain/lerngruppe.ts`, Bereich auf „Erfolge“, Zeile auf „Heute“.
  Ohne Server: jede Person teilt eine kleine JSON-Datei (`ota-lernapp-lerngruppe` v1: Gruppe {id, name, ziel} + eigener Beitrag {name,
  woche, bewertungen, minuten, stand}); sie ist zugleich Einladung. Je Name (ohne Groß-/Klein) und Woche gilt der jüngste Stand; der Name
  statt der Geräte-Kennung, damit iPad und iPhone einer Person zusammenfallen. Angezeigt: Summe zum Ziel und alphabetisch, wer beigetragen
  hat – keine Einzelzahlen anderer, keine Rangliste. Gruppe nur in `meta.lerngruppe` (lokal, nie im Lernstand); ältere Wochen als die
  vorige werden beim Speichern aufgeräumt. Teilen in einem Schritt (Datei entsteht synchron, Safari-Nutzeraktion bleibt erhalten).
- **Wissenspakete** (Kilian, 2026-12-10: „Hintergrundwissen auch aus dem Internet“, „fest in der App“, alle SP, Medizinstudium
  vorbereiten): `wissen/basis.kartenpaket.json` (SP 1–8, je Station ein SP), `wissen/op-praxis.kartenpaket.json` (Instrumente, Lagerung,
  Naht, Notfälle, Sterilgut; Stationen mit SP 1/7/8) und `wissen/vertiefung.kartenpaket.json`
  (Anatomie/Physiologie/Chirurgie auf Studienniveau). Neue optionale Kartenfelder `stufe` (basis/vertiefung), `hintergrund`,
  `wortherkunft`, `quellen [{titel, url}]` (nur https; Kartenpaket, Lernstand, Teilen). Anzeige nach dem Aufdecken und in
  „Prüfen“; Quellen sind normale Links (Navigation erst beim Antippen, kein Laufzeitaufruf). Laden automatisch beim Start
  (`src/ui/dienste/wissen.ts`, Meta `wissenspakete` je Paket mit Stand `WISSEN_STAND`); neuer Stand → einmal neu importieren
  (Paket-Re-Import-Regeln). „Entfernen“ merkt `entfernt` → kommt nicht zurück, Bibliothek bietet „Laden“. Karten landen wie
  jedes Paket in „Prüfen“. Begrüßung/Beispiel zählen Wissenskarten nicht als eigene Karten. Vertiefung umschalten = Paket
  laden/entfernen (keine eigene Einstellung). Wikipedia-Quellen als Such-Link (`Spezial:Suche?go=Artikel`), weil Artikelnamen
  aus der Cloud nicht prüfbar waren. E2E: Fixture `mitWissen` (Standard aus; sonst setzt ein Init-Skript `ota-ohne-wissen`).
  Inhalte ändern → Quelle prüfen, `WISSEN_STAND` erhöhen, `src/domain/wissen.test.ts` muss grün bleiben.

- **Nachtschicht 2026-12-11** (Kilian: „Entwickel weiter bis morgen früh“; ohne Rückfrage entschieden, nicht gemergt):
  - **Ladezeit:** pdf.js (`PdfSeite` → lazy `PdfSeiteInhalt`, `pdfImport`/`LoeschenBereich` per `import()`) und alle selten genutzten
    Seiten (`React.lazy` in `App.tsx`) laden bei Bedarf. Eager bleiben Heute, Lernen, Prüfen, Lernpfad, Bibliothek, Mehr. Start-Paket
    1.313 → 705 kB (gzip 403 → 226 kB). Alle Teile stehen im Workbox-Precache (offline weiter vollständig; `offline.spec.ts` öffnet
    nachgeladene Seiten offline). Fehlt ein Teil: `vite:preloadError` lädt höchstens einmal je Minute neu, sonst zeigt die
    `Fehlergrenze` „Seite konnte nicht geladen werden“ – Navigation bleibt bedienbar.
  - **Lernkalender** (`src/domain/lernkalender.ts`, Karte auf „Erfolge“): letzte 26 Wochen Mo–So, Stufe nach Lernzeit relativ zum
    Tagesziel (1 < ½ Ziel, 2 < Ziel, 3 ≥ Ziel, 4 ≥ 2 × Ziel), Farben = Blau-Rampe der Statistik, Antippen zeigt den Tag, „Als Tabelle“
    je Woche. Lernzeit inkl. zurückgenommener Bewertungen (wie „Heute“).
  - **Vorlesen** (`src/domain/vorlesen.ts`, Knopf neben „Quelle“): `speechSynthesis` nur mit deutscher Stimme `localService` – sonst
    kein Knopf (Netzstimmen würden Kartentext an Server schicken). Vor dem Aufdecken nur die Frage (Lücke = „Lücke“), danach mit Antwort;
    Kartenwechsel/Aufdecken beendet das Vorlesen.
  - **Station gezielt lernen:** Knopf „Lernen“ je Station auf dem Lernpfad → `#/lernen?modus=station&station=<lp>/<st>`. Feste Liste
    (`stationsSitzung`): fällige bis zum nächsten Lerntag (früheste zuerst), bis zu 10 neue (zählen normal zu „neue heute“), dann die
    übrigen heute noch nicht bewerteten, unsicherste zuerst; höchstens 30. Lernschritte („Nochmal“/„Gut“ bei neuen) erscheinen beim nächsten Öffnen.
  - **Tägliche Erinnerung per Kalender** (Einstellungen › Lernen): `erinnerungsIcs()` erzeugt einen wiederkehrenden Termin
    (täglich oder Mo–Fr, schwebende Ortszeit ab heute, Dauer = Tagesziel, Alarm zum Beginn, feste UID, URL der App). Ersetzt die
    fehlenden Benachrichtigungen ohne Server; die Kalender-App erinnert offline.
  - **Lerngruppe:** Beitritt ohne Gerätenamen → „Ich“, mit dem Namen der einladenden Person → „<Name> 2“ (sonst galt deren Stand als eigener).
  - **Antwort tippen ohne KI** (`vergleicheAntwort` in `src/domain/text.ts`): bei basic-Karten Knopf „Antwort tippen“ (bleibt in der
    Sitzung offen). Nach dem Aufdecken: „gleich“ (gefaltet gleich oder kurze Musterantwort ≤ 5 Wörter enthalten) → Vorschlag Gut;
    sonst Anteil der Kernbegriffe (≥ 4 Buchstaben, ohne Füllwörter, Präfix-Treffer) „teilweise“ ab ½ – nur Hinweis, kein Vorschlag.
    Mit KI bleibt „Antwort bewerten (KI)“.
  - **Wissenspaket Grundlagen** +10 Karten (SP 2: Blutleere/-sperre, Probenversand, Pneumoperitoneum; SP 7: 4 H und HITS, Defibrillation,
    Brandschutzordnung, Notfall-Kommunikation; SP 8: Reinigung/Desinfektion/Sterilisation, Asepsis/Antisepsis, chirurgische Händedesinfektion),
    `WISSEN_STAND = '2026-12-11.1'`.

- **Veröffentlichen nur mit Freigabe** (Kilian, 2026-12-11: „Konstantin arbeitet jetzt in der App“): `deploy.yml` läuft nur von
  Hand (`workflow_dispatch` mit Tag `v<version>`), **nicht** mehr bei Push auf `main`; kein Auslöser `release` (Pages-Umgebung
  erlaubt evtl. nur `main`). Der Lauf baut den Tag und prüft mit `scripts/release.mjs pruefen`, dass die Version oben in
  `src/neuigkeiten.json` steht und ein Datum hat. Jede für Nutzer sichtbare Änderung bekommt einen Punkt im obersten Eintrag
  (`datum: null` = unveröffentlicht, in der App unsichtbar). Die App zeigt nach einem Update einmal „Neu in Version …“ auf „Heute“
  (`meta.neuigkeitenGesehen`, lokal; erster Start merkt die Version still), alle Versionen unter `#/neuigkeiten`
  (Einstellungen › Gerät › „Was ist neu“). Version 1.0.0 = Stand 2026-12-11. Ablauf: `docs/VEROEFFENTLICHEN.md`.
  **Nie ohne Kilians ausdrückliches Wort veröffentlichen.**
- **Module und Themen** (2026-12-11, Kilian: „nach Modulen strukturieren, je Modul mehrere Themen, je Thema ein oder mehrere PDFs;
  Prüfung wählt Themen; Heute lernt übergreifend“). Ordnung Modul → Thema (= bisheriger Lernpfad) → Stationen (Abschnitte der PDFs).
  `src/domain/module.ts`. Dexie v4: Tabelle `module` {id, titel, schwerpunkte?, geaendertAm, geloescht?} (im Lernstand, jüngeres `geaendertAm`
  gewinnt). `Lernpfad.modulId/eigenerTitel/zusammengelegtIn`, `Dokument.lernpfadId` (Ziel-Thema für Regel-/KI-Vorschläge; ohne Angabe wie bisher
  `regel/<dok>`, `dokumentThemaId()`), `Pruefung.themen` (ganze Themen, in `mitSpStoff` zu allen Stationen aufgelöst – auch spätere).
  Bestand bleibt „Ohne Modul“ und wird von Hand zugeordnet (Kilian). Modul-SP werden beim Ändern auf seine Themen übertragen (Thema kann abweichen);
  Zuordnen übernimmt sie nur, wenn das Thema keine SP hat. Modul löschen = Markierung, Themen → „Ohne Modul“. Neue Themen `thema/<uuid>`.
  Zusammenlegen: Karten ziehen um (`bearbeitet`, neues `geaendertAm` → Abgleich bringt den Umzug mit), gleichnamige Stationen werden eins,
  Prüfungen/PDFs zeigen aufs Ziel; das alte Thema bleibt leer mit `zusammengelegtIn` (ausgeblendet, damit ein Abgleich es nicht neu anlegt).
  PDF einem Thema zuordnen, dessen Karten noch im eigenen `regel/<dok>` liegen → dieser Lernpfad wird ins Thema zusammengelegt.
  Paket-Re-Import behält Modul, eigenen Titel und hinzugekommene Stationen. UI: „Lernpfad“ = Module mit Themen (Fortschritt, „Lernen“ =
  `#/lernen?modus=thema&thema=<id>`, gleiche Liste wie „Station lernen“), Thema-Seite `#/thema?id=` (Stationen, PDFs, „Thema bearbeiten“),
  Module unten anlegen/bearbeiten. Bibliothek: nach PDF-Import „Wohin gehört …?“ (Modul/Thema, neu anlegbar, SP optional), „Zuordnen“ je PDF.
  Prüfungs-Editor: Modul (ganzes Modul) → Themen, einzelne Stationen aufklappbar; SP nur noch Zusatzauswahl.
- **Karten aus PDFs, Unterpunkte** (2026-12-11, Kilian: „funktioniert noch sehr schlecht“; gemessen an den 15 PDFs in `lokal/pdf/`):
  Lernzettel (iOS-Notizen) setzen den Zeilenumbruch knapp hinter das Aufzählungszeichen (+17 pt), Unterpunkte tiefer (+34 pt), oft
  ohne eigenes Zeichen – bisher klebten Unterpunkte am Punkt („mithilfe von: A B C“). `fuegeFolgezeilenZusammen`: Zeile ≥ 25 pt
  (`UNTERPUNKT_EINZUG`) tiefer als ihr Elternpunkt oder unter einem Punkt/einer Überschrift auf „:“ → eigene Zeile „⤷ …“ (eine ⤷ je
  Ebene, gilt als Listenpunkt); Umbruch eines Unterpunkts = gleicher Einzug + klein/„(“ beginnend oder Vorgänger offen. Neue Regeln
  `unterpunkte` (Punkt mit ≥ 2 Unterpunkten oder offenem Ende → „Kontext – Punkt …“ ⇒ Unterpunkte; ein Unterpunkt → „Kontext – Punkt?“
  ⇒ Erklärung) und `definition` (Lückentext aus „A = B“ je Paar, „A: B“ in Aufzählungen, sofern der Steckbrief die Zeile nicht nimmt,
  „Feld:“ ⤷ eine Erklärung). Kontext = Blocküberschrift, bei kurzem Elternpunkt „Überschrift – Punkt“. „Nenne“ nur noch ohne
  Satzanfänge mit Unterpunkten, ohne „A = B“, Felder mit ihrem Namen, kein Punkt > 16 Wörter (ersetzt „Langer Punkt“-Kennzeichen),
  nicht wenn ≥ die Hälfte Felder sind. Nummerierte/„A = B“-Listen (≥ Hälfte Paare) sind keine Reihenfolge. Ergebnis 15 PDFs:
  417 → 656 Karten, Antworten > 200 Zeichen 80 → 38, mittlere Antwortlänge 98 → 57 Zeichen. Tests mit erfundenen Zeilen.
- **Bilder auf Lernkarten** (2026-12-11, Kilian: „bei Lernkarten Bilder hinzufügen“): `Karte.bildId` gilt jetzt für jeden Kartentyp,
  neu `bildHinten?: boolean` (erst nach dem Aufdecken zeigen; nur mit Bild, nie bei Bild-Verdecken). Editor „Bild (optional)“: Foto/Bild
  vom Gerät oder „Ausschnitt aus Folie n“ (gemeinsame Bildwahl `src/ui/komponenten/BildWahl.tsx`, wie Bild-Verdecken: 1600 px, WebP/JPEG),
  „Bild entfernen“; ersetzte/entfernte Bilder werden gelöscht, wenn keine Karte sie nutzt. Anzeige `KartenBild` (Antippen vergrößert):
  Lernen, Prüfen/Vorschau, Probeklausur (nur wenn nicht `bildHinten`). Kartenpaket: optionales `bild` (data:-URL) + `bildHinten` bei jedem
  Typ, gespeichert unter `<paket>/bild/<karte>`; Teilen nimmt das Bild mit (dann ZIP), Lernstand wie bisher (`bilder/`).
- **Wissenspaket Gesundheit** (2026-12-12, aus Kilians Sichtung der Modul-2-Unterlagen – nur Ordner-/Dateinamen, kein Inhalt):
  `wissen/gesundheit.kartenpaket.json` (`wissen-gesundheit`), 43 eigene Karten zu den M2-Themen (Systeme SP 3, Gesundheit/Salutogenese/
  Prävention/Stress/Resilienz SP 4, Arbeitsschutz und Lärm SP 8, ambulantes Operieren SP 1, Team SP 3) und 3 Fälle (eine Reflexion).
  Gesetzesangaben gegen gesetze-im-internet.de geprüft (LärmVibrationsArbSchV §§ 6–8, ArbSchG §§ 4/5, SGB V §§ 20/39/115b, AGG § 1).
  Modelle mit mehreren Fassungen (7 Säulen der Resilienz) tragen den Hinweis, mit der eigenen Unterlage zu vergleichen. `WISSEN_STAND = '2026-12-12.1'`.
- **Vorlesen am iPad** (2026-12-11, Befund): Stimmen werden einige Sekunden nachgefragt (iOS meldet sie verzögert, oft ohne
  `voiceschanged`); kein `cancel()` direkt vor `speak()` (iOS-Safari verschluckt das Vorlesen sonst), Äußerung bleibt referenziert.

## Meilensteine (Bauauftrag §9)

| Nr. | Inhalt | Fertig, wenn | Stand |
| --- | --- | --- | --- |
| M1 | Gerüst, PWA, Dexie-Schema, Routing, Layout 1/2-spaltig, Dunkelmodus, Deployment (GitHub Actions → Pages) | installierbar + offline öffnen (E2E: Service Worker, Offline-Reload) | erledigt |
| M2 | Kartenpaket-Import (zod), Lernpfad-Ansicht, PDF-Import + -Ansicht | Beispielpaket importiert, Stationen sichtbar, Folie 18 öffnet | erledigt |
| M3 | Prüf-Warteschlange, Bearbeiten, Konfliktanzeige | annehmen, ändern, verwerfen | erledigt |
| M4 | Lernen mit FSRS, fünf Kartentypen, Melden, Tastenkürzel, 5-Minuten-Modus | Sitzung mit allen Typen läuft durch | erledigt |
| M5 | Heute-Bildschirm, Tagesziel, Serie mit Jokern, neue pro Tag, Hinweise | Zahlen stimmen mit Testdatensatz | erledigt |
| M6 | Lernstand-Export/-Import, Speicherstatus, Alles löschen | Abgleich zweier Browser ohne Verlust/Doppelungen | erledigt |
| M7 | Seitentexte, Bereinigung, Dubletten, Regel-Import, Widersprüche, Glossar | erwartete Vorschläge je Regel, Fußzeile/Dublette weg, Widerspruch erkannt | erledigt |
| M8 | Karten-Editor, Text von Folie, Lücke per Antippen, Kartenbrowser, Rückgängig | Karte aus Folientext, Bewertung zurückgenommen, Abgleich korrekt | erledigt |
| M9 | Bild-Verdecken | 3 Verdeckungen = 3 Abfragen; Touch-E2E | erledigt |
| M10 | Volltextsuche, Glossar-Bildschirm | „oesophagus“ findet „Ösophagus“ | erledigt |
| M11 | Prüfungskalender, Countdown, Lernplan, .ics | Empfehlung stimmt, .ics importierbar | erledigt |
| M12 | Probeklausur, Auswertung, Schwächen-Pfad | Zeitlimit, Note, Schwächen-Pfad | erledigt |
| M13 | Statistik | Diagramme mit Testdatensatz korrekt | erledigt |
| M14 | KI-Funktionen mit Budget | gemockte Aufrufe, Budgetsperre 5 €, ohne KI keine Netzaufrufe | erledigt |
| M15 | Feinschliff | Erste Schritte, Sitzungsabschluss, Schriftgröße, Leistungstest | erledigt |
| M16 | Regel-Import 2.0 (B1–B13), `npm run regelcheck`, „Warum?“, „Ähnliche verwerfen“, Regel-Feedback | Struktur-Regressionstests grün; `regelcheck` am echten PDF: kein Titel mit Fußzeile, 0 falsche Widersprüche in der Stichprobe; Zahlen vorher/nachher | erledigt (echtes PDF: Kilian misst) |
| M17 | Härtung (Home-Bildschirm-Hinweis, Sicherungs-Erinnerung, `accept`, Exportname mit Zeit, Import-Zusammenfassung, Stift, Wake Lock, Timer ab Startzeit) + Befunde aus `docs/GERAETETEST.md` | Befunde erledigt/begründet offen; Erinnerung, Zusammenfassung, Stift-Test, robuste Timer getestet | Härtung erledigt; Checkliste `docs/GERAETETEST.md` angelegt, Befunde von Kilian offen |
| M18 | Kompetenzschwerpunkte (Felder, Ausbildung-Bildschirm, Prüfungskalender, SP beim PDF-/Regel-Import) | 8 SP sichtbar; Paket mit `schwerpunkte` importiert; Prüfungstermin übernimmt SP-Stoff | erledigt |
| M19 | Mündliche Fallsimulation (Kartentyp `fall`, Simulation, Aufnahmen lokal, KI-Prüfer) | Fall mit 3 Leitfragen = 3 Abfragen; Simulation mit Timer; Auswertung; Aufnahme nicht im Export; KI gemockt | erledigt |
| M20 | Praktische Prüfung (Ablaufplan-Editor, 90-Min-Übung + Vergleich, Druck, Fallvorstellung, Reflexion) | anlegen, üben, vergleichen, drucken; Fallvorstellung mit Timer; Reflexion als Simulation | erledigt |
| M21 | Lerngruppe (Karten als Paket teilen, Autor, fehlende PDFs) | Paket A → B in Warteschlange mit Autor; kein Lernstand enthalten | erledigt |
| M22 | Feinschliff (Hilfe, README, Leistung, Geräte-/axe-Tests, `docs/BERICHT_PHASE3.md`) | alles grün, Abschlussbericht | erledigt |

Nach jedem Meilenstein: `npm run lint && npm run test && npm run test:e2e` grün, kurzer Bericht, Commit.

## Abnahmekriterien (Bauauftrag §10) → Testabdeckung

1. Offline-Start nach Installation → E2E `offline.spec.ts`
2. Paket-Import ok, kaputte Datei mit verständlicher Meldung → Unit + E2E
3. Nur `geprueft` in der Abfrage, `gemeldet` sofort raus → Unit + E2E
4. Quelle zeigt richtige PDF-Seite → E2E
5. Fälligkeit = ts-fsrs für dieselbe Eingabe → Unit
6. Abgleich A→B→A ohne Verlust/Doppelung, zweiter Import ändert nichts → Unit + E2E
7. Alle Playwright-Tests in Chromium und WebKit
8. Keine Netzwerkaufrufe außer eigenem Hosting → E2E mit Request-Abfangen
9. Einhandbedienung iPhone 14 → E2E prüft Lage der Hauptknöpfe

Phase 2 (§6): 2. Migration → `src/db/migration.test.ts` · 3. Regel-Vorschläge mit Seitenangaben →

Phase 3: M16 → `regelimport.test.ts` (Struktur-Testdokument), E2E `regelimport.spec.ts` · M17 → `zeiger.test.ts`, `zeit.test.tsx`, `lernstand.test.ts`, `heute.test.ts`, E2E `haertung.spec.ts`, `bildverdecken.spec.ts` · M18 → `schwerpunkte.test.ts`, E2E `ausbildung.spec.ts` · M19 → `fall.test.ts`, `ki.test.ts`, `komponenten.test.tsx`, E2E `fall.spec.ts`, `ki.spec.ts` · M20 → `ablaufplan.test.ts`, E2E `praxis.spec.ts` · M21 → `teilen.test.ts`, E2E `lerngruppe.spec.ts` · M22 → `leistung.test.ts`, E2E `feinschliff.spec.ts`, `zustaende.spec.ts`, `geraete.spec.ts`, `barrierefreiheit.spec.ts`, `aufnahme.spec.ts` (echtes MediaRecorder mit simuliertem Mikrofon, nur Chromium)
`regelimport.test.ts`, E2E `regelimport.spec.ts` · M8 → `karten.test.ts`, `rueckgaengig.test.ts`, E2E `editor.spec.ts` · M9 → `bilder.test.ts`, E2E `bildverdecken.spec.ts` · M10 → `suche.test.ts`, E2E `suche.spec.ts` · M11 → `pruefungen.test.ts`, E2E `pruefungen.spec.ts` · M12 → `probeklausur.test.ts`, E2E `probeklausur.spec.ts` · M13 → `statistik.test.ts`, E2E `statistik.spec.ts` · M14 → `ki.test.ts` (Kosten, Budgetgrenze, Monatswechsel, Schema, Schlüssel nicht im Export), E2E `ki.spec.ts` · M15 → `sitzung.test.ts`, `leistung.test.ts`, E2E `feinschliff.spec.ts`

## Konventionen

- Bezeichner im Fachcode deutsch wie im Bauauftrag (`karte`, `lernereignis`, `abfrage`), technische Begriffe englisch erlaubt.
- Domänenlogik rein und testbar (Zeit als Parameter `jetzt: Date`, kein verstecktes `new Date()`).
- Keine neuen Abhängigkeiten ohne guten Grund.

## Bekannte Werkzeug-Grenzen

- Playwrights WebKit-Build (Linux) leitet Anfragen nicht über Service Worker und hat keinen
  Cache Storage, bleibt teils in „activating“ hängen und kann keine Blobs in IndexedDB speichern.
  Der Offline-Neustart wird deshalb in Chromium per E2E geprüft; in WebKit nur die Registrierung. Offline-Start auf iPhone/iPad von Hand abnehmen.
- Dateien im zweiten Browser-Kontext per Buffer an `setInputFiles` übergeben (Pfade mit „→“ aus
  Testtiteln kommen sonst nicht an).
- Netzwerkprüfung in E2E per `context.on('request')`, nicht per `context.route()` (Routing umgeht den Service Worker).
