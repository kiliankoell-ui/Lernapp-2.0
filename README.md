# OTA-Lern-App (Phase 1)

Offline-fähige Karteikarten-App (PWA) für die OTA-Ausbildung. Läuft rein lokal im Browser
(Edge am Surface, Safari am iPad/iPhone), ohne Konto, ohne Server, ohne Telemetrie.

- Bauauftrag: [`docs/BAUAUFTRAG_PHASE1.md`](docs/BAUAUFTRAG_PHASE1.md)
- Arbeitsnotizen und Entscheidungen: [`CLAUDE.md`](CLAUDE.md)

## Entwickeln

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Unit- und Komponententests (Vitest)
npm run test:e2e   # Playwright in Chromium und WebKit
```

## Veröffentlichen

Push auf `main` baut die App und veröffentlicht sie per GitHub Actions auf GitHub Pages.
Einmalig nötig: im Repository unter *Settings → Pages → Build and deployment* als Quelle
**GitHub Actions** wählen.

## Installieren

- **Surface (Edge):** Seite öffnen → Menü „…“ → *Apps* → *Diese Website als App installieren*.
- **iPad/iPhone (Safari):** Seite öffnen → Teilen → *Zum Home-Bildschirm*.

Nach dem ersten Öffnen funktioniert alles offline.

## Lernstand zwischen Geräten abgleichen

Einstellungen → *Lernstand übertragen*: auf Gerät A exportieren, Datei per AirDrop/Teilen oder als
Datei auf Gerät B bringen und dort importieren. Ein Import ist idempotent: Lernereignisse werden
vereinigt, bei Karten gewinnt die jüngere Änderung, nichts wird doppelt.

## Daten

Kartenpakete und PDFs der Schule werden **nur** auf dem Gerät gespeichert (IndexedDB) und gehören
nie ins Repository. `testdaten/` enthält ausschließlich erfundene Beispielkarten.
