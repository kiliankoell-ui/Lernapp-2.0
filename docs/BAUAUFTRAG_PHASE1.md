# Bauauftrag Phase 1: OTA-Lern-App (Prototyp)

Stand: 2026-12-08 · Auftraggeber: Kilian · Nutzer: sein Bruder (OTA-Ausbildung, 2. Ausbildungsjahr)
Konzept (Hintergrund, nicht nötig zum Bauen): https://claude.ai/artifact/Pa5owqPkwHNtzuG8PowVHB

## So startest du Claude Code

1. Leeres GitHub-Repository anlegen (z. B. `ota-lernapp`) und lokal klonen.
2. Diese Datei liegt bereits als `docs/BAUAUFTRAG_PHASE1.md` im Repository. Das Kartenpaket `gi-trakt.kartenpaket.json` **nicht** ins Repository legen (Inhalt der Schulunterlagen, siehe Abschnitt Recht).
3. Claude Code im Repository starten und diesen Satz eingeben:

> Lies docs/BAUAUFTRAG_PHASE1.md vollständig. Lege daraus eine CLAUDE.md an, plane die Meilensteine M1 bis M6 und setze sie nacheinander um. Nach jedem Meilenstein: Tests grün, kurzer Bericht, Commit. Frag mich, wenn eine Anforderung unklar ist, statt zu raten.

---

## 1. Ziel von Phase 1

Ein offline-fähiger Prototyp, der auf **Surface Pro 7 (Windows, Edge), iPad Air 2024 und iPhone 14 (Safari)** läuft und mit dem der Bruder **täglich Karteikarten zum Gastrointestinaltrakt lernen** kann. Die Karten kommen aus einem fertigen Kartenpaket (JSON-Datei), werden vor dem Lernen geprüft und sind mit der Folie der Originalunterlage verknüpft.

Prüfstein nach Phase 1: Lernt er zwei Wochen lang wirklich täglich damit?

### Nicht in Phase 1 (bewusst weggelassen)

KI jeder Art, automatische Kartenerzeugung aus PDFs (Regeln), Prüfungsmodus, Prüfungskalender, Bild-Verdecken-Karten, Volltextsuche, Statistik über den Tagesüberblick hinaus, Sync über einen Server. Die Architektur soll diese Dinge später zulassen, aber nicht vorwegnehmen.

## 2. Harte Rahmenbedingungen

- **Rein lokal.** Kein eigener Server, kein Konto, keine Analyse- oder Telemetrie-Dienste, keine externen Aufrufe zur Laufzeit. Nach der ersten Installation muss alles ohne Netz funktionieren.
- **Ein Code für drei Geräte** als installierbare Web-App (PWA). Installation über Edge („Als App installieren“) bzw. Safari („Zum Home-Bildschirm“).
- **Bedienung:** Touch zuerst, große Treffflächen (mind. 44 px), Tastatur am Surface (Leertaste = aufdecken, 1 bis 4 = bewerten), Dunkelmodus, Oberfläche auf Deutsch.
- **Layout:** iPhone eine Spalte (ab 375 px Breite); iPad und Surface zwei Spalten (Karte links, Quellfolie rechts) ab 900 px.
- **Hosting:** nur der Programmcode auf einer kostenlosen statischen Seite (GitHub Pages per GitHub Actions; bei privatem Repository ersatzweise Cloudflare Pages oder Netlify). Keine Lerninhalte im Repository.

## 3. Technik (verbindlich, außer es gibt einen guten Grund; dann fragen)

| Baustein | Wahl | Grund |
| --- | --- | --- |
| Gerüst | Vite + React + TypeScript (strict) | verbreitet, schnell |
| Offline/PWA | vite-plugin-pwa (Workbox), Precache aller Assets | Offline nach erstem Laden |
| Speicher | IndexedDB über Dexie | stabil in Safari und Edge; Blobs für PDFs |
| Dauerhafter Speicher | `navigator.storage.persist()` beim ersten Start anfordern, Status in Einstellungen anzeigen | Safari löscht sonst ggf. bei Platzmangel |
| Wiederholung | ts-fsrs, Ziel-Behaltensquote 0,90 | aktueller Standard (wie Anki) |
| PDF | pdfjs-dist; Original-PDF als Blob in IndexedDB; Seiten bei Bedarf rendern | Quellfolie anzeigen |
| Validierung | zod für Kartenpaket und Lernstand-Import | fehlerhafte Dateien sauber abweisen |
| IDs | `crypto.randomUUID()` | konfliktfreies Zusammenführen |
| Tests | Vitest + Testing Library; Playwright mit **Chromium und WebKit** | WebKit = Safari auf iPad/iPhone |
| Styling | CSS-Variablen oder Tailwind, eigene schlichte Komponenten | wenig Abhängigkeiten |

## 4. Datenmodell (IndexedDB-Tabellen)

```ts
type Herkunft = 'kartenpaket' | 'regel' | 'hand' | 'ki';
type Status = 'vorgeschlagen' | 'geprueft' | 'verworfen' | 'gemeldet';
type Kartentyp = 'basic' | 'cloze' | 'mc' | 'reihenfolge' | 'zuordnung';

interface Dokument {            // importierte Unterlage
  id: string; titel: string; dateiname: string; seiten: number;
  sha256: string; blob: Blob; importiertAm: string; herkunft: 'schule' | 'haus' | 'eigen';
}
interface Lernpfad {
  id: string; titel: string; schwerpunkte: string[];
  stationen: { id: string; titel: string; reihenfolge: number }[];
}
interface Karte {
  id: string; paketId?: string; lernpfadId: string; stationId: string;
  typ: Kartentyp; vorne: string; hinten?: string;
  optionen?: string[]; richtig?: number[];             // mc
  elemente?: string[];                                  // reihenfolge (richtige Reihenfolge)
  paare?: { element: string; gruppe: string }[];        // zuordnung
  quelle: { dokumentDateiname: string; seiten: number[] };
  hinweis?: string; konfliktIds?: string[];
  herkunft: Herkunft; status: Status; geaendertAm: string;
}
interface Lernereignis {        // unveränderlich, nur anhängen
  id: string; karteId: string; zeitpunkt: string; bewertung: 1 | 2 | 3 | 4;
  dauerMs: number; geraet: string;
}
interface FsrsZustand { karteId: string; /* Felder aus ts-fsrs Card */ }  // Cache, aus Ereignissen rekonstruierbar
interface Konflikt { id: string; thema: string; aussagen: { text: string; seite: number }[]; aufgeloest?: string; }
interface Einstellungen { tageszielMin: number; neueProTag: number; dunkel: 'auto' | 'an' | 'aus'; geraeteName: string; }
```

Wichtig: Der FSRS-Zustand einer Karte ist **nur ein Cache**. Die Wahrheit sind die Lernereignisse. Beim Import eines Lernstands werden Ereignisse per `id` vereinigt und der Zustand jeder betroffenen Karte durch Abspielen aller Ereignisse in zeitlicher Reihenfolge neu berechnet.

## 5. Kartenpaket-Format (Import)

Datei `*.kartenpaket.json`, Beispiel: `gi-trakt.kartenpaket.json` (liegt bei Kilian, 66 Karten, 11 Stationen, 4 markierte Widersprüche).

```json
{
  "format": "ota-lernapp-kartenpaket",
  "version": 1,
  "paket": { "id": "...", "titel": "...", "erstellt": "YYYY-MM-DD",
             "quelle": { "dokumentDateiname": "....pdf", "seiten": 267 } },
  "lernpfad": { "id": "...", "titel": "...", "schwerpunkte": ["..."],
                "stationen": [ { "id": "...", "titel": "...", "reihenfolge": 1 } ] },
  "konflikte": [ { "id": "...", "thema": "...", "aussagen": [ { "text": "...", "seite": 66 } ] } ],
  "karten": [ { "id": "...", "station": "...", "typ": "basic", "vorne": "...", "hinten": "...",
                "quelle": { "seiten": [18] }, "hinweis": "...", "konflikte": ["..."] } ]
}
```

Regeln: Lückentext im Feld `vorne` mit `{{c1::Antwort}}` (mehrere Lücken `c1`, `c2` … ergeben je eine Abfrage). Alle importierten Karten bekommen `herkunft: 'kartenpaket'` und `status: 'vorgeschlagen'`. Ein erneuter Import desselben Pakets (`paket.id`) aktualisiert nur Karten, die der Nutzer nicht bearbeitet hat, und meldet die Anzahl neu / aktualisiert / übersprungen.

## 6. Bildschirme

1. **Heute (Start):** fällige Karten, neue Karten heute, Tagesziel in Minuten mit Fortschrittsring, Lern-Serie (2 Joker-Tage pro Woche brechen sie nicht), Knopf „Lernen“. Hinweis, wenn Karten in der Prüf-Warteschlange warten oder der letzte Export älter als 7 Tage ist.
2. **Lernen:** eine Karte, Aufdecken, vier Bewertungen (Nochmal, Schwer, Gut, Leicht) mit der nächsten Fälligkeit darunter. Nur Karten mit Status `geprueft`. Knopf „Quelle“ zeigt die Folie (zweite Spalte auf großen Bildschirmen, Overlay am iPhone). Knopf „Stimmt nicht“ setzt die Karte auf `gemeldet` und nimmt sie aus der Abfrage. 5-Minuten-Modus: Sitzung endet nach 5 Minuten.
3. **Kartentypen in der Abfrage:** basic (aufdecken), cloze (Lücke aufdecken), mc (antippen, dann Auflösung; Bewertung wird vorgeschlagen: richtig = Gut, falsch = Nochmal, änderbar), reihenfolge (Elemente in gemischter Reihenfolge per Antippen ordnen, dann Auflösung), zuordnung (Elemente per Antippen einer Gruppe zuweisen, dann Auflösung).
4. **Prüf-Warteschlange:** Liste der `vorgeschlagen`- und `gemeldet`-Karten nach Station; je Karte: Vorschau, Quellfolie daneben, Knöpfe Annehmen / Bearbeiten / Verwerfen, Sammel-Aktion „Station komplett annehmen“ erst nach Durchsicht. Karten mit Konflikt zeigen die widersprüchlichen Aussagen mit Seitenzahl.
5. **Lernpfad:** Stationen in Reihenfolge mit Fortschrittsbalken. Eine Karte gilt als „sicher“, wenn sie im FSRS-Zustand Review ist und ihre Abrufwahrscheinlichkeit ≥ 0,9 liegt. Station „geschafft“ ab 80 % sicheren Karten.
6. **Bibliothek:** PDFs importieren (Dateiauswahl, am Surface zusätzlich Drag-and-drop), Kartenpakete importieren, Liste der Dokumente; PDF-Ansicht mit Seitensprung. Ein Paket wird über `quelle.dokumentDateiname` mit dem PDF verknüpft; fehlt es, Angabe „Folie 18 (PDF nicht importiert)“ und Knopf „PDF zuordnen“.
7. **Einstellungen:** Tagesziel, neue Karten pro Tag (Standard 15), Dunkelmodus, Gerätename, Speicherstatus (dauerhaft ja/nein, belegter Platz), **Lernstand exportieren / importieren**, Alles löschen (mit Bestätigung durch Eintippen von „LÖSCHEN“).

## 7. Lernstand-Export und -Import (Abgleich ohne Server)

- Export erzeugt `lernstand-<geraet>-<datum>.json` mit Lernpfaden, Karten (inkl. Bearbeitungen und Status), Lernereignissen, Konflikten und Einstellungen. PDFs optional mit einpacken (Schalter, da groß); als ZIP, wenn PDFs dabei sind.
- Teilen über die Web-Share-API, wenn verfügbar (AirDrop auf iPad/iPhone), sonst Download.
- Import ist **idempotent**: zweimal importieren ändert nichts. Lernereignisse werden per `id` vereinigt; bei Karten gewinnt die jüngere Änderung (`geaendertAm`); FSRS-Zustände werden aus den Ereignissen neu berechnet.

## 8. Recht und Datenschutz

- Kartenpakete und PDFs enthalten Schulmaterial und Abbildungen aus Lehrbüchern: **nie ins Repository, nie öffentlich hosten.** Testdaten im Repository sind erfundene Beispielkarten.
- Keine Eingabefelder, die nach Patientendaten fragen. Hinweis im Bearbeiten-Dialog: „Keine Patientendaten eintragen.“

## 9. Meilensteine

| Nr. | Inhalt | Fertig, wenn |
| --- | --- | --- |
| M1 | Gerüst, PWA, Dexie-Schema, Routing, Layout ein-/zweispaltig, Dunkelmodus, Deployment per GitHub Actions | App lässt sich auf allen drei Geräten installieren und offline öffnen |
| M2 | Kartenpaket-Import mit zod, Lernpfad-Ansicht, PDF-Import und PDF-Ansicht | Beispielpaket importiert, Stationen sichtbar, Folie 18 lässt sich öffnen |
| M3 | Prüf-Warteschlange mit Bearbeiten und Konfliktanzeige | Karten lassen sich annehmen, ändern, verwerfen |
| M4 | Lernen mit FSRS und allen fünf Kartentypen, Melden-Knopf, Tastenkürzel | Eine Lernsitzung mit allen Kartentypen läuft durch |
| M5 | Heute-Bildschirm, Tagesziel, Serie mit Jokern, neue Karten pro Tag | Zahlen auf dem Startbildschirm stimmen mit dem Testdatensatz |
| M6 | Lernstand-Export und -Import, Speicherstatus, Alles löschen | Abgleich zwischen zwei Browsern ohne Verlust und ohne Doppelungen |

## 10. Abnahmekriterien

1. Nach erstem Laden und Installation startet die App im Flugmodus auf iPhone, iPad und Surface und zeigt den Lernstand.
2. Das Kartenpaket `gi-trakt.kartenpaket.json` importiert ohne Fehler; eine absichtlich kaputte Datei wird mit verständlicher Meldung abgewiesen.
3. Nur angenommene Karten erscheinen in der Abfrage; gemeldete Karten verschwinden sofort daraus.
4. Jede Karte zeigt auf Knopfdruck die richtige Seite des importierten PDFs.
5. Die nächste Fälligkeit nach einer Bewertung entspricht dem Ergebnis von ts-fsrs für dieselbe Eingabe (Unit-Test).
6. Lernstand von Gerät A exportieren, auf Gerät B importieren, dort lernen, zurück auf A importieren: keine verlorenen und keine doppelten Lernereignisse; zweiter Import ändert nichts (Unit- und E2E-Test).
7. Alle Playwright-Tests laufen in Chromium **und** WebKit.
8. Keine Netzwerkaufrufe außer zum eigenen Hosting (prüfen im Playwright-Test über Request-Abfangen).
9. Bedienbar mit einer Hand am iPhone 14 (Hauptknöpfe in der unteren Bildschirmhälfte).

## 11. Ausblick (nicht bauen, nur nicht verbauen)

Phase 2: Regel-Import aus PDF-Text (Vokabeln „A → B“, „Begriff (Fachbegriff)“, Steckbrief-Felder, Aufzählungen, Fragen), optionaler KI-Knopf mit eigenem API-Schlüssel und Monatsdeckel 5 €, Prüfungskalender, schriftlicher Prüfungsmodus, Bild-Verdecken. Phase 3: Tutor, mündliche Fallsimulation, Schwächen-Pfad.
