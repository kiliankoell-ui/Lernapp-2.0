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
2. Veröffentlichen: GitHub › Actions › **Deploy (GitHub Pages)** › **Run workflow** › Version eintragen (z. B. `1.1.0`).
   Der Lauf prüft, dass die Version oben in `src/neuigkeiten.json` steht und ein Datum hat, baut und testet `main`,
   veröffentlicht und legt danach selbst Tag `v1.1.0` und den GitHub-Release mit denselben Punkten an.
3. Nach ~5 Minuten zeigen die Geräte „Neue Version verfügbar · Neu laden“ (oder Einstellungen › Gerät › „Nach Updates suchen“).
   Nach dem Neuladen steht auf „Heute“ einmal **„Neu in Version …“** mit den Punkten; alle Versionen unter
   Einstellungen › Gerät › „Was ist neu“.

Zurück auf eine ältere Version: Schritt 2 mit der älteren Version (der Lauf baut dann genau deren Tag; die Neuigkeiten-Karte erscheint dann nicht).

## Versionsnummern

`Haupt.Neben.Korrektur`: neue Funktionen → Nebenversion (1.1.0 → 1.2.0), nur Fehler behoben → Korrektur (1.1.0 → 1.1.1).
