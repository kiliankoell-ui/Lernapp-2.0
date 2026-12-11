import { link } from '../../router';
import { starteRundgang } from '../komponenten/Rundgang';

// Kurzanleitung (Phase 3, M22): je Prüfungsteil, Lernstand sichern, drei Geräte, Lerngruppe.
export function HilfeSeite() {
  return (
    <section className="stapel hilfe" style={{ maxWidth: 720 }}>
      <h1>Hilfe</h1>
      <p className="leise">Kurzanleitung: So übst du mit der App für die staatliche Prüfung. Alles bleibt auf deinem Gerät.</p>
      <div><button type="button" className="knopf primaer" onClick={starteRundgang}>Rundgang durch die App starten</button></div>

      <h2 id="taeglich">Jeden Tag</h2>
      <p>Auf <a href={link('heute')}>Heute</a> „Lernen“ tippen. Die App zeigt fällige Wiederholungen und ein paar neue Karten.
        Antwort überlegen, aufdecken, ehrlich bewerten (Nochmal · Schwer · Gut · Leicht). Neue Karten aus Kartenpaketen, Regeln
        oder der KI kommen erst nach deiner Durchsicht in <a href={link('pruefen')}>Prüfen</a> ins Lernen.</p>
      <p>Vor einer Unterrichtsstunde oder für ein bestimmtes Thema: Auf dem <a href={link('lernpfad')}>Lernpfad</a> bei einem Thema
        (oder in einem Thema bei einer Station) „Lernen“ tippen – dann kommen nur dessen Karten (fällige, ein paar neue, dann die unsichersten).
        „Heute“ mischt dagegen alle Themen.</p>
      <h2 id="module">Module und Themen</h2>
      <p>Auf dem <a href={link('lernpfad')}>Lernpfad</a> legst du unten Module an (z. B. „Modul 4 – Verdauung“). In einem Modul liegen Themen,
        zu jedem Thema gehören ein oder mehrere PDFs. Nach dem PDF-Import (oder in der <a href={link('bibliothek')}>Bibliothek</a> mit „Zuordnen“)
        wählst du Modul und Thema; „Karten vorschlagen“ legt die Karten dann in dieses Thema, die Abschnitte der PDFs werden seine Stationen.
        Ältere Lernpfade stehen unter „Ohne Modul“: im Thema über „Thema bearbeiten“ einem Modul zuordnen, umbenennen oder mit einem anderen
        Thema zusammenlegen – dein Lernstand bleibt dabei erhalten. Für eine Prüfung wählst du ganze Themen oder ein ganzes Modul als Stoff.</p>
      <p>Mit „Antwort tippen“ schreibst du deine Antwort erst auf; nach dem Aufdecken vergleicht die App sie mit der richtigen Antwort und schlägt bei Übereinstimmung „Gut“ vor.</p>
      <p>„Vorlesen“ beim Lernen liest die Karte mit der Stimme deines Geräts vor (nach dem Aufdecken mit Antwort) – gut für unterwegs.
        Der Knopf erscheint nur, wenn das Gerät eine deutsche Stimme mitbringt; der Text verlässt das Gerät nicht.
        Kein Ton? iPhone/iPad nicht auf lautlos (Schalter bzw. Kontrollzentrum › Glocke) und Lautstärke hoch. Kein Knopf? Einstellungen › Bedienungshilfen ›
        Gesprochene Inhalte › Stimmen › Deutsch: eine Stimme laden.
        Unter <a href={link('erfolge')}>Erfolge</a> zeigt der Lernkalender deine Lerntage der letzten 26 Wochen.</p>

      <h2 id="schriftlich">Schriftliche Prüfung</h2>
      <p>Lege unter <a href={link('pruefungen')}>Prüfungen</a> einen Termin „staatlich schriftlich“ an – die App legt alle drei
        Klausuren an und ordnet die Kompetenzschwerpunkte zu (Klausur 1: SP 1, Klausur 2: SP 2, Klausur 3: SP 5 und 8).
        „Lernplan übernehmen“ verteilt die neuen Karten bis zum Termin. Kurz vorher: <a href={link('probeklausur')}>Probeklausur</a> mit
        Zeitlimit schreiben; was nicht ganz richtig war, übst du danach unter „Schwächen üben“ auf dem Lernpfad.
        Unter <a href={link('ausbildung')}>Ausbildung</a> siehst du, wie sicher du in jedem Schwerpunkt bist.</p>
      <p>Ab 7 Tagen vor dem nächsten Termin schaltet sich auf „Heute“ der <strong>Prüfungsmodus</strong> ein: Neue Karten kommen nur
        noch aus dem Prüfungsstoff (am Tag davor und am Prüfungstag gar keine mehr), fällige Wiederholungen des Stoffs zuerst.
        „Prüfungsstoff wiederholen“ nimmt dir die unsichersten Karten des Stoffs vor, die „Mini-Probeklausur“ (10 Fragen, 10 Minuten)
        eignet sich für jeden Tag. Brauchst du ihn nicht, schaltest du ihn für diesen Termin aus.</p>

      <h2 id="muendlich">Mündliche Prüfung</h2>
      <p>Die mündliche Prüfung fragt Fälle aus SP 3, 4 und 6. Fall-Karten bekommst du als Kartenpaket, schreibst sie selbst
        (Karten → Neue Karte → Typ „Fall“) oder lässt sie dir aus einer Unterlage vorschlagen (KI). Beim täglichen Lernen kommt je
        Leitfrage eine Abfrage. Für den Ernstfall: <a href={link('simulation')}>Mündliche Prüfung</a> – 2 oder 3 Fälle mit Timer, frei
        antworten (gern laut, mit Aufnahme), danach in Ruhe abhaken, was du genannt hast. Mit KI stellt ein Prüfer Rückfragen.</p>

      <h2 id="praktisch">Praktische Prüfung</h2>
      <p>Unter <a href={link('praxis')}>Praktische Prüfung</a> schreibst du Ablaufpläne (prä-, intra-, postoperativ, Hygiene,
        Risiken). Einen guten Plan als „Muster“ markieren und dann „90 Minuten üben“: aus dem Kopf aufschreiben, die App vergleicht
        mit dem Muster und zeigt, was fehlt. „Reihenfolge üben“ macht aus jedem Abschnitt eine Karte. Die Fallvorstellung übst du
        mit „Vortragen“ (20 Minuten, Hinweise bei 5 und 1 Minute), das Reflexionsgespräch als eigene Simulation. Pläne lassen sich drucken.</p>
      <p className="hinweis" role="note">Nur fiktive Fälle, keine Patientendaten.</p>

      <h2 id="sichern">So sicherst du deinen Lernstand</h2>
      <ul>
        <li>Die App speichert alles im Browser des Geräts. Damit iPhone und iPad nichts wegräumen: App zum Home-Bildschirm hinzufügen
          (Safari: Teilen → „Zum Home-Bildschirm“) und unter <a href={link('einstellungen')}>Einstellungen</a> → Speicher dauerhaften
          Speicher anfordern.</li>
        <li>Regelmäßig <strong>Einstellungen → Lernstand übertragen → „Lernstand exportieren“</strong> und die Datei sichern
          („Als Datei speichern“ in Dateien/OneDrive/iCloud). Auf „Heute“ erinnert die App, wenn die letzte Sicherung älter als 7 Tage
          ist oder seitdem viel gelernt wurde – dort reicht ein Tipp auf <strong>„Jetzt sichern“</strong> (am iPhone/iPad im
          Teilen-Menü „In Dateien sichern“ wählen, z. B. iCloud Drive).</li>
        <li>Mit „PDFs mit einpacken“ sind auch die Unterlagen dabei (größere ZIP-Datei). Aufnahmen und der KI-Schlüssel kommen nie in
          die Sicherung.</li>
        <li>Zurückholen: dieselbe Seite, „Lernstand importieren“. Nichts wird doppelt, auch wenn du zweimal importierst.</li>
      </ul>

      <h2 id="geraete">So nutzt du die App auf drei Geräten</h2>
      <ul>
        <li>Gib jedem Gerät unter Einstellungen → Gerät einen eigenen Namen (z. B. „iPhone“, „iPad“, „Surface“).</li>
        <li>Nach dem Lernen auf Gerät A: Lernstand exportieren → „Teilen“ (z. B. AirDrop) oder als Datei speichern. Auf Gerät B:
          Lernstand importieren. Die App führt beide Stände zusammen – Lernereignisse gehen nicht verloren, bei Karten gewinnt die
          jüngere Änderung.</li>
        <li>Importierst du versehentlich einen älteren Stand desselben Geräts, warnt die App. Schaden entsteht nicht.</li>
        <li>PDFs einmal je Gerät in der <a href={link('bibliothek')}>Bibliothek</a> importieren oder einmal mit einpacken. Die KI
          (Schlüssel, Monatsdeckel) richtest du auf jedem Gerät selbst ein.</li>
      </ul>

      <h2 id="lerngruppe">Lerngruppe</h2>
      <p>Eigene Karten teilen: <a href={link('karten')}>Karten</a> auswählen (oder „Ganzen Lernpfad teilen“) → „Als Kartenpaket
        teilen“. Das Paket enthält nur Karten, nie deinen Lernstand. Die anderen importieren es in der Bibliothek; die Karten warten
        dann mit deinem Namen in „Prüfen“. Nur eigene Karten teilen – Folieninhalte der Schule nicht weitergeben, wenn das nicht erlaubt ist.</p>
      <p>Gemeinsames Wochenziel: unter <a href={link('erfolge')}>Erfolge</a> eine Gruppe gründen und „Meinen Stand teilen“ – die kleine
        Datei ist zugleich die Einladung. Die anderen öffnen sie mit „Einladung öffnen“ bzw. „Stand einlesen“. Die App zählt alle Karten
        der Woche zusammen; es gibt keine Rangliste, geteilt werden nur Name, Woche, Anzahl Karten und Minuten.</p>
    </section>
  );
}
