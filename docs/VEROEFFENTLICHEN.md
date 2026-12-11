# Neue Version veröffentlichen

Seit 2026-12-11 (Kilian, Konstantin lernt mit der App): **Ein Merge nach `main` veröffentlicht nichts.** Die App unter
https://kiliankoell-ui.github.io/Lernapp-2.0/ ändert sich nur, wenn Kilian eine Version freigibt.

## Laufend (bei jeder Änderung)

Was Nutzer merken, kommt als kurzer, verständlicher Punkt in `src/neuigkeiten.json`, in den obersten Eintrag mit
`"datum": null` (= noch nicht veröffentlicht). Fehlt so ein Eintrag, einen neuen oben anlegen (nächste Versionsnummer).
Unveröffentlichte Punkte zeigt die App nicht.

## Veröffentlichen (nur auf Kilians Wort, z. B. „veröffentliche 1.1.0“)

1. In `src/neuigkeiten.json` beim obersten Eintrag das Datum setzen (`"datum": "JJJJ-MM-TT"`), Punkte noch einmal lesen.
   Commit + Merge nach `main` (veröffentlicht noch nichts).
2. GitHub-Release anlegen: Tag `v<version>` auf dem Merge-Commit, Titel „Version <version>“, Text =
   `node scripts/release.mjs notiz v<version>` (dieselben Punkte wie in der App).
3. Veröffentlichen: GitHub › Actions › **Deploy (GitHub Pages)** › **Run workflow** › Tag eintragen (z. B. `v1.1.0`).
   Der Lauf prüft zuerst, dass die Version oben in `src/neuigkeiten.json` steht und ein Datum hat, dann Tests und Build.
4. Nach ~5 Minuten zeigen die Geräte „Neue Version verfügbar · Neu laden“ (oder Einstellungen › Gerät › „Nach Updates suchen“).
   Nach dem Neuladen steht auf „Heute“ einmal **„Neu in Version …“** mit den Punkten; alle Versionen unter
   Einstellungen › Gerät › „Was ist neu“.

Zurück auf eine ältere Version: Schritt 3 mit dem älteren Tag (die Neuigkeiten-Karte erscheint dann nicht).

## Versionsnummern

`Haupt.Neben.Korrektur`: neue Funktionen → Nebenversion (1.1.0 → 1.2.0), nur Fehler behoben → Korrektur (1.1.0 → 1.1.1).
