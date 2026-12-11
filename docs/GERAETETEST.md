# Gerätetest (von Hand)

Zum Ausfüllen durch Kilian an den echten Geräten. Je Punkt: `[x]` = passt, `[!]` = Befund (darunter kurz beschreiben:
was getan, was passiert, was erwartet). Ich arbeite danach jeden Befund ab oder begründe, warum er offen bleibt (M17).

Keine echten Folieninhalte oder Patientendaten in diese Datei schreiben – nur Beschreibungen wie „Folie 12 der GI-Unterlage“.

Geräte: **iPhone 14** (Safari, Home-Bildschirm) · **iPad Air** (Safari, Home-Bildschirm, hoch und quer) · **Surface Pro 7** (Edge, installiert)

## Was die automatischen Tests schon abdecken

Nicht noch einmal prüfen, außer es fällt dir auf: Seitenbreiten aller Bildschirme in den vier Gerätegrößen (kein seitliches
Überlaufen, Treffflächen ≥ 44 px), Barrierefreiheit (axe, hell/dunkel), Offline-Neustart (Chromium), Timer nach Zeitsprung,
Lernstand-Abgleich A → B → A, Teilen A → B, Sprachaufnahme mit simuliertem Mikrofon (Chromium), Druckansicht als A4-PDF (Chromium).

**Nur an echten Geräten prüfbar:** Installation und Offline-Start in Safari, echtes Mikrofon, AirDrop/Teilen, Dateien-App,
Stift und Handballen, Bildschirm bleibt an, echter Druck, Verhalten nach Tagen ohne Nutzung.

## Checkliste

| Nr. | Prüfung | iPhone 14 | iPad Air | Surface |
| --- | --- | :---: | :---: | :---: |
| 1 | App zum Home-Bildschirm hinzufügen bzw. installieren; Hinweis auf „Heute“ verschwindet danach | [ ] | [ ] | [ ] |
| 2 | Flugmodus an, App ganz schließen und neu öffnen: startet, Karten und PDFs da | [ ] | [ ] | [ ] |
| 3 | „Neue Version verfügbar“ erscheint nach einem Update; „Neu laden“ bricht keine laufende Sitzung ab | [ ] | [ ] | [ ] |
| 4 | Kartenpaket und PDF aus der Dateien-App bzw. dem Explorer wählbar (.json, .zip, .pdf) | [ ] | [ ] | [ ] |
| 5 | Lernen einhändig: Aufdecken und Bewerten mit dem Daumen erreichbar; Tastatur 1–4 / Leertaste (Surface, iPad mit Tastatur) | [ ] | [ ] | [ ] |
| 6 | Quellfolie: Tippen öffnet die richtige Seite; quer/Surface steht sie daneben | [ ] | [ ] | [ ] |
| 7 | Text auf der Folie markieren → Vorderseite/Rückseite (iOS hebt die Auswahl beim Tippen auf) | [ ] | [ ] | [ ] |
| 8 | Bild-Verdecken: Rechtecke mit Finger ziehen; mit Stift ziehen, Handballen liegt auf (iPad/Surface) | [ ] | [ ] | [ ] |
| 9 | Ablaufplan: Zeilen am Griff ziehen (Finger, Stift), Seite scrollt dabei nicht mit | [ ] | [ ] | [ ] |
| 10 | Lernstand exportieren → „Teilen“ (AirDrop) bzw. „Als Datei speichern“; Dateiname mit Gerät und Uhrzeit | [ ] | [ ] | [ ] |
| 11 | Lernstand auf einem anderen Gerät importieren: Zusammenfassung stimmt, zweiter Import ändert nichts | [ ] | [ ] | [ ] |
| 12 | Karten als Kartenpaket teilen → auf einem anderen Gerät importieren: Karten in „Prüfen“ mit „von …“ | [ ] | [ ] | [ ] |
| 13 | Mündliche Simulation mit **echtem Mikrofon**: Erlaubnis-Abfrage, Aufnahme abspielbar, löschbar | [ ] | [ ] | [ ] |
| 14 | Probeklausur/Simulation: Bildschirm bleibt an; App in den Hintergrund, nach 2 Min. zurück → Restzeit stimmt | [ ] | [ ] | [ ] |
| 15 | Fallvorstellung „Vortragen“: Hinweise bei noch 5 und 1 Minute sichtbar, Schrift gut lesbar | [ ] | [ ] | [ ] |
| 16 | Ablaufplan drucken (oder als PDF sichern): A4, nichts abgeschnitten, keine Bedienelemente | [ ] | [ ] | [ ] |
| 17 | Dunkelmodus und Schriftgröße „groß“: alles lesbar, nichts überlappt | [ ] | [ ] | [ ] |
| 18 | Diktat (Mikrofon-Taste der Tastatur) in Antwortfeldern | [ ] | [ ] | [ ] |
| 19 | Einstellungen → Speicher: „dauerhaft“ angezeigt; nach einer Woche ohne Öffnen ist alles noch da | [ ] | [ ] | [ ] |
| 20 | KI (optional, mit Schlüssel): Verbindung testen, „Erklär mir das“, Verbrauch steigt | [ ] | [ ] | [ ] |
| 21 | „Lernstand sichern“ auf „Heute“ → „Jetzt sichern“ öffnet sofort das Teilen-Menü → „In Dateien sichern“ | [ ] | [ ] | [ ] |
| 22 | Einstellungen › Lernen › „Erinnerung in den Kalender“: Termin landet im Kalender, wiederholt sich, Hinweis kommt zur Uhrzeit | [ ] | [ ] | [ ] |
| 23 | „Vorlesen“ beim Lernen: Knopf ist da, deutsche Stimme liest Frage (nach dem Aufdecken mit Antwort), „Stopp“ beendet | [ ] | [ ] | [ ] |
| 24 | „Antwort tippen“ mit Diktat: richtige Antwort → „Stimmt …“ und „Gut“ vorgeschlagen; Tastatur verdeckt „Aufdecken“ nicht | [ ] | [ ] | [ ] |
| 25 | Lernpfad › Station › „Lernen“: nur Karten dieser Station, Titel = Station | [ ] | [ ] | [ ] |
| 26 | Erfolge › Lernkalender: Tag antippen zeigt Datum und Minuten; „Als Tabelle“ lesbar | [ ] | [ ] | [ ] |
| 27 | Erster Start nach Update ohne Netz (Flugmodus): Statistik, Erfolge, Hilfe, Probeklausur öffnen (Teile laden bei Bedarf) | [ ] | [ ] | [ ] |
| 28 | Lerngruppe: Einladung per AirDrop teilen, auf dem anderen Gerät beitreten, eigener Name erscheint nicht doppelt | [ ] | [ ] | [ ] |

## Befunde

<!-- Beispiel:
### B-1 · iPad · Nr. 9
Beim Ziehen am Griff scrollt die Seite mit. Erwartet: nur die Zeile bewegt sich.
-->
