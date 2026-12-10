# Testanleitung: iPad-Test mit einer zweiten Person

Ziel: die App auf einem **fremden iPad** (Safari) so erleben, wie ein neuer Nutzer sie erlebt, und dabei die iPad-Punkte der
Gerätecheckliste (`docs/GERAETETEST.md`, Spalte „iPad Air“) abhaken. Dauer: etwa 60 Minuten. Alle Beispieldaten sind erfunden.

Ergänzt `docs/TEST_LERNGRUPPE.md` (Ablauf, Fragebogen, Befund-Format gelten weiter). Hier steht nur, was am iPad anders ist.

## Vorbereitung (Kilian, vorher, ca. 10 Minuten)

1. Den aktuellen Pull Request mergen und ca. 5 Minuten warten (GitHub › Actions › „Deploy“ grün).
2. Am eigenen iPhone: App öffnen, ggf. „Neu laden“; unter **Mehr › Einstellungen › Gerät** muss bei „App-Version“ das
   heutige Datum stehen.
3. Am eigenen iPhone einen kleinen Lernpfad mit **eigenen** Karten bereithalten (für Teil C, Teilen per AirDrop).
4. Mitbringen: Apple Pencil (falls vorhanden), Kopfhörer optional, ein ruhiger Raum für die Mikrofon-Aufnahme.
5. Am iPad: Safari aktuell (Einstellungen › Allgemein › Softwareupdate). Kein Privat-Tab – dort speichert Safari nichts dauerhaft.

## Teil A – Einrichten und erster Eindruck (ca. 15 Minuten, iPad allein)

| Schritt | Aufgabe | Darauf achten | Checkliste |
| --- | --- | --- | --- |
| A1 | Link in Safari öffnen, **Teilen-Symbol (oben rechts) → Zum Home-Bildschirm**, dann von dort starten | Verschwindet der gelbe Hinweis auf „Heute“? | Nr. 1 |
| A2 | **„Rundgang starten“**, im 2. Schritt „Beispiel laden“, den ganzen Rundgang durchtippen (quer und hoch) | Verständlich? Verdeckt das Feld etwas Wichtiges? Zu lang? | – |
| A3 | Karten einer Station ansehen und „Station komplett annehmen“ | Verständlich, warum erst alle angesehen werden müssen? | – |
| A4 | **Quer halten**, Heute → Lernen, aufdecken, bewerten | Rechts erscheint nach dem Aufdecken die Quellfolie. Bewertungsknöpfe gut erreichbar? | Nr. 5, 6 |
| A5 | **Hoch halten**, weiterlernen, „Quelle“ antippen | Folie öffnet sich als Fenster, „Schließen“ unten | Nr. 6 |
| A6 | Mit Tastatur (falls vorhanden): Leertaste = aufdecken, 1–4 = bewerten | – | Nr. 5 |
| A7 | Sitzung beenden, Ende-Bildschirm und „Heute“ ansehen | Serie, Wochenpunkte, Konfetti: motiviert oder stört? | – |

## Teil B – iPad-Stärken (ca. 20 Minuten)

| Schritt | Aufgabe | Darauf achten | Checkliste |
| --- | --- | --- | --- |
| B1 | **Glossar** (Mehr › Glossar): Eintrag „Speiseröhre – Ösophagus“ ist da (aus der angenommenen Karte). „Eintrag hinzufügen“ (erfundenes Paar), bearbeiten, löschen | Formular und Knöpfe verständlich? Tastatur verdeckt nichts? | – |
| B2 | Bibliothek › Beispiel-PDF öffnen › „Neue Karte“ › auf der Folie Text markieren → „→ Vorderseite“ / „→ Rückseite“ → Speichern | Markieren mit Finger bzw. Pencil, Auswahl bleibt erhalten? | Nr. 7 |
| B3 | Im Karten-Editor „Bild-Verdecken-Karte anlegen →“: 3 Rechtecke mit dem **Apple Pencil** ziehen, dabei die **Hand auflegen** | Zeichnet nur der Stift, nicht der Handballen? | Nr. 8 |
| B4 | **Mündliche Prüfung** (Mehr › Mündliche Prüfung) starten, bei einer Frage **Aufnahme** an, sprechen, weiter, am Ende abhaken | Mikrofon-Erlaubnis kommt; Aufnahme in der Auswertung abspielbar und löschbar | Nr. 13 |
| B5 | Während der Simulation das iPad 2 Minuten sperren, dann zurück | Restzeit stimmt; Bildschirm ging währenddessen nicht von selbst aus | Nr. 14 |
| B6 | Antwortfeld mit **Diktat** (Mikrofon-Taste der Bildschirmtastatur) füllen | Nur fiktive Fälle! | Nr. 18 |
| B7 | Einstellungen: Dunkelmodus an, Schriftgröße „groß“, einmal durch alle Hauptseiten | Nichts überlappt, alles lesbar | Nr. 17 |

## Teil C – Zwischen iPhone und iPad (ca. 10 Minuten)

1. **iPhone (Kilian):** Mehr › Karten › „Ganzen Lernpfad teilen“ → „Teilen“ → **AirDrop** → iPad.
2. **iPad:** AirDrop annehmen, Datei landet in „Dateien“ (Downloads). App → Bibliothek › „Kartenpaket importieren“ → Datei
   wählen. In „Prüfen“ stehen die Karten mit „von …“. *(Checkliste Nr. 4, 12)*
3. **iPad:** Mehr › Einstellungen › „Lernstand exportieren“ → „Teilen“ → AirDrop ans iPhone. **Nicht** am iPhone importieren,
   wenn dort echte Daten liegen – nur prüfen, dass die Datei ankommt und der Name Gerät und Uhrzeit enthält. *(Nr. 10)*
4. **Offline:** Flugmodus an, App **ganz schließen** (vom unteren Rand nach oben wischen, App wegschieben), neu öffnen:
   Karten und Beispiel-PDF sind da. *(Nr. 2)*

## Teil D – Abschluss (ca. 5 Minuten)

- Fragebogen aus `docs/TEST_LERNGRUPPE.md` ausfüllen lassen.
- Zusätzlich: „Würdest du lieber am iPad oder am Handy lernen – und wofür jeweils?“
- Aufräumen auf dem iPad: Bibliothek › „Beispiel entfernen“; geteilte Pakete über „Entfernen“. Wer die App ganz
  loswerden will: Einstellungen › „Alles löschen“, dann das Symbol vom Home-Bildschirm entfernen.

## Befunde festhalten

Format wie in `docs/TEST_LERNGRUPPE.md`: **Gerät · Bildschirm · was getan → was passiert → was erwartet**, gern mit
Bildschirmfoto (keine echten Unterlagen, keine Patientendaten). Die Checkliste-Nummern dazuschreiben (z. B. „Nr. 8“).
Alles danach in den Chat mit Claude kopieren; die Kreuze trage ich in `docs/GERAETETEST.md` ein.
