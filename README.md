# OTA-Lern-App

Offline-fähige Karteikarten-App (PWA) für die OTA-Ausbildung. Läuft rein lokal im Browser
(Edge am Surface, Safari am iPad und iPhone), ohne Konto, ohne Server, ohne Telemetrie.
Einzige Ausnahme: die freiwillige KI (siehe unten).

- Bauaufträge: [`docs/BAUAUFTRAG_PHASE1.md`](docs/BAUAUFTRAG_PHASE1.md), [`docs/BAUAUFTRAG_PHASE2.md`](docs/BAUAUFTRAG_PHASE2.md),
  [`docs/BAUAUFTRAG_PHASE3.md`](docs/BAUAUFTRAG_PHASE3.md); Abschlussbericht Phase 3: [`docs/BERICHT_PHASE3.md`](docs/BERICHT_PHASE3.md)
- Kurzanleitung auch in der App: Einstellungen → *Hilfe* (oder Mehr → *Hilfe*)
- Arbeitsnotizen und alle Entscheidungen: [`CLAUDE.md`](CLAUDE.md)

## Anleitung

### Installieren

- **Surface (Edge):** Seite öffnen → Menü „…“ → *Apps* → *Diese Website als App installieren*.
- **iPad/iPhone (Safari):** Seite öffnen → Teilen → *Zum Home-Bildschirm*.

Nach dem ersten Öffnen funktioniert alles offline. Beim ersten Start fragt die App den Browser nach
dauerhaftem Speicher, damit Safari die Daten nicht nach einigen Wochen ohne Nutzung löscht.

### Karten bekommen

Es gibt vier Wege, die sich beliebig mischen lassen:

1. **Kartenpaket importieren** (Bibliothek → *Kartenpaket importieren*): fertige `*.kartenpaket.json` (geteilte Pakete
   mit Bildern als `.zip`). Ist die Datei fehlerhaft, nennt die App die Stelle.
2. **PDF importieren** (Bibliothek → *PDF importieren*): Die App liest den Text der Folien, erkennt
   Abschnitte und schlägt Karten nach festen Regeln vor (Begriffspaare, Aufzählungen, Reihenfolgen,
   Steckbriefe, Fragen). Kopf- und Fußzeilen, Seitenzahlen, Titelfolien und doppelte Folien fallen weg, Foliensätze
   und Spalten werden erkannt, widersprüchliche Angaben markiert. *Warum?* zeigt Regel und Quellzeilen; was du oft
   verwirfst, schlägt die App künftig nur noch abgewählt vor. Beschriftungsfolien erscheinen als Liste für Bild-Karten.
3. **Von Hand** (Mehr → *Karten* → *Neue Karte*, oder in der Folienansicht *Neue Karte*):
   Text auf der Folie markieren und mit *→ Vorderseite* / *→ Rückseite* übernehmen; bei Lückentext ein Wort
   antippen, um eine Lücke daraus zu machen. **Bild verdecken** (*Bild-Karte*): Folienausschnitt oder Foto wählen und
   Rechtecke über Beschriftungen ziehen, jedes Rechteck wird eine eigene Abfrage.
4. **Per KI** (optional): im Vorschlags-Bildschirm eines PDFs *Karten vorschlagen (KI)*.

Alles außer selbst geschriebenen Karten landet zuerst unter **Prüfen**: annehmen, bearbeiten oder
verwerfen. Gelernt werden nur angenommene Karten.

### Täglich lernen

**Heute** zeigt fällige Wiederholungen, neue Karten, Tagesziel und Serie. *Lernen*:

- Leertaste oder *Aufdecken*, dann bewerten mit 1 Nochmal · 2 Schwer · 3 Gut · 4 Leicht.
- *Rückgängig* nimmt die letzte Bewertung zurück. *Stimmt nicht* nimmt eine fehlerhafte Karte sofort aus dem Lernen.
- Die Quellfolie öffnet sich mit einem Tipp (am Surface und iPad quer daneben).
- *Nur 5 Minuten* für zwischendurch. Am Ende zeigt eine Zusammenfassung Lernzeit und Trefferquote.

Der Lerntag beginnt um 4:00 Uhr. Pro Woche überbrücken zwei Joker-Tage die Serie.

### Prüfungsvorbereitung (Phase 3)

- **Ausbildung:** die 8 Kompetenzschwerpunkte (SP) mit Stand je SP. Lernpfade, Stationen und PDFs lassen sich SP zuordnen;
  ein Prüfungstermin „staatlich …“ übernimmt automatisch den Stoff seiner SP (schriftlich: drei Klausuren auf einmal).
- **Mündliche Prüfung:** Kartentyp *Fall* (Situation, 2–6 Leitfragen, Erwartungspunkte). Simulation mit 2–3 Fällen und
  Timer, danach in Ruhe abhaken; optional KI-Prüfer mit Rückfragen und Sprachaufnahme (bleibt nur auf dem Gerät, 30 Tage).
- **Praktische Prüfung:** Ablaufpläne (prä-, intra-, postoperativ, Hygiene, Risiken) schreiben, ordnen, mit Karten verknüpfen
  und drucken; *90 Minuten üben* gegen einen Muster-Plan mit Vergleich; *Reihenfolge üben* als Karten; Fallvorstellung
  *Vortragen* (20 Minuten); Reflexionsgespräch als Simulation. Überall gilt: **nur fiktive Fälle, keine Patientendaten.**
- **Lerngruppe:** Karten (Auswahl oder ganzer Lernpfad) als Kartenpaket teilen – mit Autor, ohne Lernstand, ohne PDFs. Die
  anderen importieren es in der Bibliothek, die Karten warten in *Prüfen* („von …“). Nur eigene Karten teilen.

### Weitere Bereiche (unter „Mehr“)

- **Suche** (Lupe oben rechts): durchsucht Karten, Folientexte und Glossar, Umlaute und kleine Tippfehler inklusive.
- **Glossar:** alle übernommenen Begriffspaare, mit einem Tipp als Karte anlegen.
- **Prüfungen:** Termine mit Countdown, „Stoff bereit“ und Lernplan-Empfehlung, Export in den Kalender (.ics).
- **Probeklausur:** Fragen aus neuen, unsicheren und sicheren Karten, mit Zeitlimit und Note. Nicht ganz
  richtig beantwortete Karten landen in **Meine Schwächen** (oben auf *Lernpfad*).
- **Statistik:** Lernzeit, Prognose, Trefferquote, Kartenbestand, Probeklausuren; jedes Diagramm auch als Tabelle.
- **Einstellungen:** neue Karten pro Tag, Tagesziel, Dunkelmodus, Schriftgröße, Erste Schritte, KI, Lernstand, Löschen.

### Lernstand zwischen Geräten abgleichen

Einstellungen → *Lernstand übertragen*: auf Gerät A exportieren, Datei per AirDrop/Teilen oder als
Datei auf Gerät B bringen und dort importieren. Ein Import ist wiederholbar ohne Schaden:
Lernereignisse werden vereinigt, bei Karten gewinnt die jüngere Änderung, nichts wird doppelt.
Mit PDFs oder Bildern ist die Datei ein ZIP. Der Dateiname enthält Gerät, Datum und Uhrzeit; nach dem Import zeigt eine
Tabelle je Art, was neu, aktualisiert oder unverändert ist. Auf *Heute* erinnert die App ans Sichern (nach 7 Tagen oder
200 Bewertungen). Aufnahmen, KI-Schlüssel und Regel-Feedback bleiben immer auf dem Gerät.

### KI einrichten (optional)

Die KI ist ausgeschaltet. Ohne sie verlässt kein einziger Aufruf das Gerät.

1. Bei Anthropic (console.anthropic.com) ein Konto anlegen, Guthaben aufladen und einen API-Schlüssel erstellen.
   **Dort zusätzlich ein Ausgabenlimit setzen** – das ist die zweite Sicherung.
2. In der App: Einstellungen → *KI* → einschalten, Schlüssel einfügen, *Verbindung testen*.
3. Monatsdeckel prüfen (Standard 5 €). Ist er erreicht, sperrt die App alle KI-Funktionen bis zum Monatsersten.
   Der Deckel gilt je Gerät.

Dann gibt es: *Karten vorschlagen (KI)* (Karten aus PDFs), *Erklär mir das* (nach dem Aufdecken und im Editor),
*Antwort bewerten* (eigene Antwort tippen oder diktieren, bei Grundkarten), den **Tutor** unter „Mehr“,
der nur aus deinen Folien antwortet und die Seiten verlinkt, den *KI-Prüfer* in der mündlichen Simulation und
*Fall vorschlagen (KI)* im Vorschlags-Bildschirm. Die KI bekommt nur Text, nie Aufnahmen.

Der Schlüssel bleibt auf dem Gerät und steht nie im Lernstand-Export. Gesendet wird nur Folien- und
Kartentext – **keine Patientendaten in Karten eintragen.**

### Daten und Datenschutz

Kartenpakete, PDFs, Bilder und Lernstände liegen **nur** auf dem Gerät (IndexedDB) und gehören nie ins
Repository. `testdaten/` enthält ausschließlich erfundene Beispiele. *Alles löschen* leert das Gerät
vollständig; nur der KI-Verbrauch des laufenden Monats bleibt, damit der Deckel gilt.

## Entwickeln

```bash
npm install
npm run dev          # http://localhost:5173
npm run lint         # TypeScript-Prüfung
npm test             # Unit- und Komponententests (Vitest)
npm run test:e2e     # Playwright in Chromium und WebKit
npm run beispiel-pdf # erzeugt testdaten/beispiel-unterlage.pdf aus den erfundenen Folien
npm run regelcheck -- lokal/<unterlage.pdf>   # Bericht zum Regel-Import nach lokal/ (nie committen)
npm run regelcheck -- --auswerten lokal/<bericht>.md
```

Echte Unterlagen nur im Ordner `lokal/` (von Git ausgeschlossen).

## Veröffentlichen

Push auf `main` baut die App und veröffentlicht sie per GitHub Actions auf GitHub Pages.
Einmalig nötig: im Repository unter *Settings → Pages → Build and deployment* als Quelle
**GitHub Actions** wählen.
