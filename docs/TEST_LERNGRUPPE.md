# Testanleitung: erster Test mit einer zweiten Person

Ziel: herausfinden, wo jemand, der die App **nicht** kennt, stockt – und ob Teilen zwischen zwei Handys klappt.
Dauer: etwa 45 Minuten. Alle Beispieldaten sind erfunden; es werden keine echten Unterlagen gebraucht.

## Vorbereitung (Kilian, morgens, ca. 10 Minuten)

1. Pull Request auf GitHub mergen (enthält „Beispiel ausprobieren“). Danach ca. 5 Minuten warten, bis GitHub Pages neu
   gebaut ist (Reiter „Actions“ → „Deploy“ grün).
2. Eigene App öffnen: <https://kiliankoell-ui.github.io/Lernapp-2.0/>. Kommt „Neue Version verfügbar“ → „Neu laden“.
   Unter **Mehr › Einstellungen › Gerät** muss bei „App-Version“ das heutige Datum stehen.
3. Eigene Karten bereithalten, die geteilt werden sollen (ein Lernpfad mit ein paar angenommenen Karten genügt).
   **Nur eigene Karten teilen**, keine Folientexte aus Schulunterlagen weitergeben, die nicht geteilt werden dürfen.
4. Link an den Bruder schicken. Er braucht kein Konto und keine Anmeldung.

Geräte: iPhone/iPad mit Safari oder Android mit Chrome, Laptop mit Edge/Chrome – alles geht.

## Regeln für den Test

- Der Bruder bedient allein und **denkt laut** („Ich suche jetzt …“, „Ich verstehe nicht, was …“).
- Kilian hilft erst, wenn er mehr als eine Minute festhängt – und notiert die Stelle.
- Nichts erklären, was die App selbst erklären sollte. Genau diese Stellen sind die wertvollsten Befunde.

## Teil A – Erster Eindruck (Bruder allein, ca. 15 Minuten)

| Schritt | Aufgabe an den Bruder | Darauf achten |
| --- | --- | --- |
| A1 | „Öffne den Link und leg die App auf den Home-Bildschirm.“ | Findet er den Hinweis unten auf „Heute“? |
| A2 | „Probier die App mit Beispielkarten aus.“ | Findet er „Beispiel ausprobieren“? Versteht er „Prüfen“? |
| A3 | „Schau dir die Karten einer Station an und nimm sie an.“ | Versteht er, warum Karten erst geprüft werden? Findet er „Station komplett annehmen“ (erst nach Ansehen aller Karten aktiv)? |
| A4 | „Lern jetzt 5 Minuten.“ (Heute → Lernen) | Aufdecken, Bewerten (Nochmal/Schwer/Gut/Leicht) klar? Quellfolie gefunden? |
| A5 | „Was sagt dir der Bildschirm am Ende?“ | Zusammenfassung, Serie, Konfetti – motiviert es oder nervt es? |
| A6 | „Schau dir ‚Heute‘ und ‚Lernpfad‘ an. Was bedeutet was?“ | Flamme, Wochenpunkte, Joker, „als Nächstes“ verständlich? |

## Teil B – Karten teilen (zusammen, ca. 10 Minuten)

1. **Kilian:** Mehr › Karten → oben „Ganzen Lernpfad teilen“ (oder einzelne Karten wählen → „Als Kartenpaket teilen“) →
   Autor prüfen → „Teilen“ (AirDrop, WhatsApp, Mail) oder „Als Datei speichern“.
2. **Bruder:** Datei auf dem Handy speichern (iPhone: „In Dateien sichern“ bzw. „In ‚Dateien‘ sichern“) → App → **Bibliothek** → „Kartenpaket importieren“
   → Datei wählen.
3. **Bruder:** **Prüfen** öffnen. Erwartet: die Karten stehen in der Warteschlange mit „von Kilian“ (bzw. dem Autornamen).
4. Gegenprobe: Beim Bruder darf **kein Lernfortschritt** von Kilian auftauchen (Heute zeigt seine eigenen Zahlen).

Falls die Datei nicht ankommt: Dateiname und Gerät notieren (z. B. „WhatsApp auf iPhone, .zip wurde nicht angeboten“).

## Teil C – Prüfungsmodi (optional, ca. 15 Minuten)

- **Mündliche Prüfung:** Mehr › Mündliche Prüfung → Kompetenzschwerpunkte lassen → Starten. Der Bruder spielt den Prüfer und
  liest die Situation vor, Kilian antwortet. Danach gemeinsam abhaken. Frage: Ist der Ablauf (erst antworten, dann abhaken) klar?
- **Probeklausur:** Mehr › Probeklausur → mit den Vorgaben starten. Frage: Ist die Auswertung verständlich?
- Hinweis: In Freitextfelder nur **fiktive Fälle**, keine Patientendaten.

## Teil D – Sichern (ca. 3 Minuten)

Bruder: Mehr › Einstellungen › „Lernstand exportieren“ → „Als Datei speichern“. Findet er das allein? Versteht er, wozu?

## Fragebogen danach (2 Minuten, ehrlich antworten lassen)

Skala 1 (gar nicht) bis 5 (voll):

1. Ich wusste nach dem Öffnen sofort, was ich tun soll.
2. Das Lernen (Aufdecken, Bewerten) war einfach.
3. Die App sieht modern und ansprechend aus.
4. Serie, Wochenpunkte und „richtig in Folge“ motivieren mich.
5. Ich würde die App eine Woche lang täglich nutzen.

Offene Fragen:

- Was hat dich am meisten verwirrt?
- Was hat dir am besten gefallen?
- Was hast du vermisst?

## Befunde festhalten

Je Befund eine Zeile, gern mit Bildschirmfoto:

> **Gerät** · **Bildschirm** · was getan → was passiert → was erwartet

Beispiel: „iPhone 14 · Prüfen · auf ‚Annehmen‘ getippt → Karte verschwand ohne Rückmeldung → hätte eine Bestätigung erwartet“.

Die Liste danach einfach in den Chat mit Claude kopieren (Bildschirmfotos dürfen dabei sein, solange keine echten
Unterlagen oder Patientendaten darauf zu sehen sind). Gerätespezifisches gehört zusätzlich in `docs/GERAETETEST.md`.

## Danach aufräumen

Beispielkarten wieder loswerden: **Bibliothek › „Beispiel entfernen“** (entfernt Beispielkarten, ihren Lernverlauf und das
Beispiel-PDF; eigene Karten bleiben). Ein einzelnes geteiltes Paket entfernt „Entfernen“ unter dem Paket in der Bibliothek.
