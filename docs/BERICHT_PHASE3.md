# Abschlussbericht Phase 3

Stand: 2026-12-09 · Branch `claude/fervent-pasteur-y2oycz` · Grundlage: `docs/BAUAUFTRAG_PHASE3.md`.
Alle Entscheidungen im Einzelnen stehen in `CLAUDE.md` (Abschnitt „Phase 3“).

## 1. Was gebaut wurde

| Nr. | Inhalt | Stand |
| --- | --- | --- |
| M16 | **Regel-Import 2.0:** Fußzeilen über Zeilenkern und gemeinsame Anfänge (B1), Titelfolien mit Schriftgröße (B2), Foliensätze (B3), Pfeil-Regel mit Fachbegriff-Richtung bzw. „Richtung unklar“ (B4/B5), Steckbriefe mit Teil-Überschriften und Genitiv (B6/B7), Folgezeilen (B8), Aufzählung mit Überschrift und „Langer Punkt“ (B9), Spalten (B10), Reihenfolge (B11), Beschriftungsfolien → Bild-Verdecken-Liste (B12), Dubletten per Jaccard/Containment (B13). „Warum?“, „Ähnliche verwerfen“, Regel-Feedback („oft verworfen“), `npm run regelcheck` | erledigt; Messung am echten PDF durch Kilian |
| M17 | **Härtung:** Home-Bildschirm-Hinweis, Sicherungs-Erinnerung (7 Tage / 200 Ereignisse), `accept` mit MIME-Typen, Exportname mit Uhrzeit, Import-Zusammenfassung je Art mit Warnung bei älterem Stand, Stift/Handballen-Erkennung, Timer ab Startzeit mit sofortiger Aktualisierung nach dem Hintergrund, Wake Lock | Härtung erledigt; Befunde aus `docs/GERAETETEST.md` offen (Datei fehlt) |
| M18 | **Kompetenzschwerpunkte:** 8 SP, Bildschirm „Ausbildung“, SP an Lernpfad/Station/PDF, Prüfungstermine mit SP-Stoff (schriftlich: drei Klausuren auf einmal), SP beim PDF- und Regel-Import | erledigt |
| M19 | **Mündliche Fallsimulation:** Kartentyp `fall` (je Leitfrage eine Abfrage, Checkliste mit Bewertungsvorschlag), Simulation mit Timer, Abhaken ohne Zeitdruck, Auswertung je Fall und SP, Sprachaufnahme nur lokal (30 Tage), KI-Prüfer (Rückfrage, Bewertungsvorschlag), „Fall vorschlagen (KI)“ | erledigt |
| M20 | **Praktische Prüfung:** Ablaufplan-Editor (Ziehen mit Finger/Stift/Maus oder Pfeile, Kartenverknüpfung), 90-Minuten-Übung mit Vergleich zum Muster, „Reihenfolge üben“ als Karten, Druckansicht (A4), Fallvorstellung „Vortragen“ (20 Min., Hinweise), Reflexionsgespräch als Simulation, Links im Prüfungskalender | erledigt |
| M21 | **Lerngruppe:** Auswahl oder ganzen Lernpfad als Kartenpaket teilen (Autor, stabile IDs, Bilder als ZIP), Import mit „von <Autor>“ in „Prüfen“, fehlendes PDF als „Folie n aus <Datei> (nicht vorhanden)“ | erledigt |
| M22 | **Feinschliff:** Hilfe in der App (Prüfungsteile, Lernstand sichern, drei Geräte, Lerngruppe), README, Leistungstest mit 300 Fällen und 50 Ablaufplänen, Geräte- und axe-Tests über alle neuen Bildschirme samt Ablauf-Zuständen, dieser Bericht | erledigt |

Datenbank: Dexie-Version 3 mit `regelfeedback`, `simulationen`, `ablaufplaene`, `aufnahmen` (eine Migration, Phase-2-Daten
bleiben erhalten – `src/db/migration.test.ts`).

## 2. Tests

- `npm run lint` (tsc, strict) grün.
- Vitest: 31 Testdateien, 204 Tests grün (u. a. `regelimport`, `schwerpunkte`, `fall`, `ablaufplan`, `teilen`, `ki`, `leistung`).
- Playwright in Chromium und WebKit: 26 Spezifikationen, 137 Testläufe grün, 3 bewusst übersprungen (2 × Service-Worker-Grenzen
  des Linux-WebKit, 1 × Sprachaufnahme in WebKit ohne simuliertes Mikrofon; siehe `CLAUDE.md`).

Abnahmekriterien §6:

| Nr. | Kriterium | Nachweis |
| --- | --- | --- |
| 1 | Phase-1/2-Kriterien bleiben erfüllt | bestehende Unit- und E2E-Tests grün (Chromium + WebKit) |
| 2 | Keine echten Unterlagen im Repository | `lokal/` in `.gitignore`; `git log --all --name-only` enthält keine Datei aus `lokal/`; Testdaten erfunden |
| 3 | Qualitätsziel Regel-Import | an erfundenen Strukturseiten erfüllt (Abschnitt 3); am echten PDF misst Kilian |
| 4 | Phase-2-Lernstand ohne Verlust | `migration.test.ts`, Lernstand-Import-Tests |
| 5 | Aufnahmen und KI-Schlüssel in keinem Export/Paket | `fall.test.ts` (Export mit/ohne PDFs), `teilen.test.ts` (Paket), `ki.test.ts`, E2E `fall.spec.ts`, `lerngruppe.spec.ts` |
| 6 | KI aus = keine Anfrage; KI an = nur `api.anthropic.com`; Deckel hält | Fixture `fremdeAnfragen` in allen Specs, `ki.spec.ts`, Budget-Unit-Tests inkl. neuer Zwecke (Prüfer, Fall) |
| 7 | Timer nach Hintergrund richtig | `zeit.test.tsx`, `timer`-Tests, E2E mit `page.clock` (Probeklausur, Simulation, 90 Min., Vortragen) |
| 8 | iPhone einhändig, neue Bildschirme bestehen Geräte- und axe-Test | `geraete.spec.ts`, `barrierefreiheit.spec.ts` (alle Seiten), `zustaende.spec.ts` (laufende Abläufe, hell/dunkel) |

## 3. Messzahlen

### Regel-Import (`regelcheck`, erfundenes Struktur-Testdokument `testdaten/folien-struktur.json`, 34 Seiten)

Vorher = Stand vor M16 (Commit `876aebe`), nachher = jetzt. Das Testdokument bildet die Befunde B1–B13 nach; die
erwarteten Werte sind dort und in `regelimport.test.ts` festgehalten.

| Kennzahl | vorher | nachher |
| --- | ---: | ---: |
| Abschnitte | 9 | 5 |
| Abschnittstitel mit Fußzeile | 8 | **0** |
| Foliensätze erkannt | – | 2 |
| Dubletten erkannt | 0 | 1 |
| Vorschläge gesamt | 48 | 43 |
| davon Pfeil / Klammer / Steckbrief | 14 / 6 / 19 | 11 / 6 / 17 |
| davon Aufzählung / Reihenfolge / Frage | 8 / 1 / 0 | 4 / 3 / 2 |
| Widersprüche | 5 | **1** (der einzige echte) |
| Glossar-Paare | 10 | 7 |
| Bild-Verdecken-Kandidaten | – | 1 |

**Echtes Schul-PDF:** In der Bau-Sitzung lag kein PDF vor („ohne PDF weiter“). Die Messung vorher/nachher macht Kilian
lokal: `git checkout 876aebe && npm run regelcheck -- lokal/<pdf>` bzw. auf dem aktuellen Stand, Stichprobe markieren,
`npm run regelcheck -- --auswerten lokal/<bericht>.md`. Ziele: kein Titel mit Fußzeile, 0 falsche Widersprüche in der
Stichprobe, ≥ 70 % der Stichprobe ohne Änderung annehmbar. Nur die Zahlen gehören in diesen Bericht.

### Leistung (erfundene Massendaten, Cloud-Container)

| Messung | Grenze | Chromium | WebKit |
| --- | ---: | ---: | ---: |
| Kartenbrowser laden, 5.000 Karten | 3 s | ~0,5 s | ~0,5 s |
| Filtern | 1 s | < 0,1 s | ~0,1 s |
| Suche öffnen inkl. Index (5.000 Karten + 2.000 Folien) | 5 s | ~1,1 s | ~0,8 s |
| neue Suchanfrage | 1,5 s | ~0,1 s | ~0,1 s |
| Praktische Prüfung mit 50 Ablaufplänen | 3 s | ~0,2 s | ~0,3 s |
| Mündliche Prüfung mit 300 Fällen (Auswahl verfügbar) | 3 s | ~0,2 s | ~0,5 s |
| Ablaufplan-Editor (40 Zeilen) | 3 s | ~0,2 s | ~0,3 s |

Unit: Fallauswahl aus 5.300 Karten < 50 ms, 50 Plan-Vergleiche < 0,5 s, Lernstand-Abgleich mit 300 Fällen und
50 Plänen < 5 s.

## 4. Offene Punkte

1. **Gerätetest:** `docs/GERAETETEST.md` ist jetzt eine Checkliste (20 Punkte je Gerät) zum Ausfüllen an iPhone, iPad und
   Surface. Die vorbeugende Härtung (M17) ist gebaut; eingetragene Befunde werden danach abgearbeitet oder begründet offen gelassen.
2. **Regel-Import am echten PDF** messen (siehe Abschnitt 3) und die Zahlen hier eintragen.
3. **APrV gegengelesen** (Nachtrag, gesetze-im-internet.de freigegeben): Langtitel und Stunden der 8 SP = Wortlaut Anlage 3;
   schriftlich SP 1 / 2 / 5+8 je 120 Minuten (§ 28 Abs. 4, 7), mündlich SP 3, 4, 6 mit 30–45 Minuten (§§ 34, 35), praktisch
   Ablaufplan 90 / Fallvorstellung ≤ 20 / Reflexion ≤ 20 Minuten (§ 41) – alles wie gebaut. Korrigiert: Der praktische Teil
   erstreckt sich auf SP 1–8 (§ 39 Abs. 3); ein Termin „staatlich praktisch“ übernimmt jetzt alle SP als Stoff.
4. **Lernstand-Version:** Der Bauauftrag spricht von `version: 1`; der Export ist seit Phase 2 `version: 2` und bleibt es
   (nur optionale Felder/Tabellen kamen dazu). Eine Phase-2-App lehnt einen Lernstand mit Fall-Karten ab (Typ-Enum);
   ab Phase 3 werden Karten unbekannten Typs übersprungen (mit Kilian abgestimmt).
5. **Geteilte Pakete und ältere Apps:** Für eigene Karten ohne Unterlage wurde das Kartenpaket-Schema gelockert
   (leere Seitenliste, `paket.quelle` optional). Eine Phase-2-App lehnt solche Pakete ab; alle Geräte der Lerngruppe
   brauchen den Phase-3-Stand.
6. **Sprachaufnahme** ist seit dem Nachtrag mit dem simulierten Mikrofon von Chromium echt getestet (`aufnahme.spec.ts`:
   aufnehmen, speichern, abspielen, löschen, keine fremden Anfragen). Am iPhone/iPad (Safari, MP4/AAC, echte
   Mikrofon-Erlaubnis) bleibt ein Handtest – Punkt 13 in `docs/GERAETETEST.md`.
7. **Drucken:** Die Druckansicht wurde als A4-PDF aus Chromium erzeugt und angesehen (45 lange Zeilen = 3 Seiten, keine
   Bedienelemente, Abschnitte nicht zerrissen). Der echte Druck am Surface bleibt Punkt 16 der Checkliste.
8. **Erinnerungen ohne Server:** weiterhin keine Benachrichtigungen (Notification-API ohne Push wäre keine echte Erinnerung).

## 5. Vorschläge für Phase 4

- **Brücke zum Medizinstudium** (laut Bauauftrag): Physikum-Lernpfade (Anatomie, Physiologie, Biochemie), Übernahme
  passender OTA-Karten, Fachbegriffe Latein/Griechisch systematisch (Wortbausteine als eigener Kartentyp).
- **Bild-Verdecken mit automatischer Beschriftungserkennung:** Textpositionen aus pdf.js liegen seit M16 als `layout` vor;
  Beschriftungsfolien (B12) werden schon erkannt – daraus könnten Rechtecke vorgeschlagen werden.
- **FSRS-Parameter optimieren**, sobald genug Lernereignisse vorliegen (ts-fsrs Optimizer, lokal).
- **Lerngruppe ausbauen:** Rückmeldung „Karte fehlerhaft“ an den Autor als kleines Rückpaket; Zusammenführen von Paketen
  mehrerer Autoren.
- **Regel-Feedback nutzen:** Muster, die oft verworfen werden, automatisch als „aus“ vorschlagen; Bericht je Unterlage.
- **Gerätetest-Checkliste** als Seite in der App (Häkchen je Gerät), damit Befunde direkt in `docs/GERAETETEST.md` münden.
