# CLAUDE.md – OTA-Lern-App (Phase 1)

Verbindliche Quelle: `docs/BAUAUFTRAG_PHASE1.md`. Diese Datei fasst sie für die Arbeit zusammen
und hält Entscheidungen fest, die beim Bauen getroffen wurden. Bei Widerspruch gilt der Bauauftrag.
**Bei unklaren Anforderungen Kilian fragen statt raten.**

## Worum es geht

Offline-fähige PWA zum täglichen Lernen von Karteikarten (OTA-Ausbildung, Gastrointestinaltrakt).
Ein Code für Surface Pro 7 (Edge), iPad Air und iPhone 14 (Safari). Oberfläche komplett auf Deutsch.

## Harte Regeln

- **Rein lokal:** kein Server, kein Konto, keine Telemetrie, keine externen Aufrufe zur Laufzeit
  (keine CDNs, keine Webfonts von außen, pdf.js-Worker lokal gebündelt). Ein Playwright-Test prüft das.
- **Keine Lerninhalte im Repository.** Echte Kartenpakete (`*.kartenpaket.json`), Schul-PDFs und
  Lernstände nie committen (`.gitignore` sperrt sie). Testdaten in `testdaten/` sind erfunden.
- Keine Eingabefelder für Patientendaten; Bearbeiten-Dialog zeigt „Keine Patientendaten eintragen.“
- Touch zuerst, Treffflächen ≥ 44 px, Hauptknöpfe in der unteren Bildschirmhälfte (Einhandbedienung).
- Tastatur: Leertaste = aufdecken, 1–4 = bewerten. Dunkelmodus (auto/an/aus).
- Layout: eine Spalte bis 899 px; ab 900 px zwei Spalten (Karte links, Quellfolie rechts).
- Nicht bauen (Phase 2/3): KI, Regel-Import aus PDF, Prüfungsmodus/-kalender, Bild-Verdecken,
  Volltextsuche, Statistik, Server-Sync. Datenmodell (`herkunft: 'regel' | 'hand' | 'ki'`) lässt sie zu.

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

## Meilensteine (Bauauftrag §9)

| Nr. | Inhalt | Fertig, wenn | Stand |
| --- | --- | --- | --- |
| M1 | Gerüst, PWA, Dexie-Schema, Routing, Layout 1/2-spaltig, Dunkelmodus, Deployment (GitHub Actions → Pages) | installierbar + offline öffnen (E2E: Service Worker, Offline-Reload) | erledigt |
| M2 | Kartenpaket-Import (zod), Lernpfad-Ansicht, PDF-Import + -Ansicht | Beispielpaket importiert, Stationen sichtbar, Folie 18 öffnet | erledigt |
| M3 | Prüf-Warteschlange, Bearbeiten, Konfliktanzeige | annehmen, ändern, verwerfen | erledigt |
| M4 | Lernen mit FSRS, fünf Kartentypen, Melden, Tastenkürzel, 5-Minuten-Modus | Sitzung mit allen Typen läuft durch | erledigt |
| M5 | Heute-Bildschirm, Tagesziel, Serie mit Jokern, neue pro Tag, Hinweise | Zahlen stimmen mit Testdatensatz | erledigt |
| M6 | Lernstand-Export/-Import, Speicherstatus, Alles löschen | Abgleich zweier Browser ohne Verlust/Doppelungen | erledigt |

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
