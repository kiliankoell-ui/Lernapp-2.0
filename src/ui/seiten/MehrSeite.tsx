import { link } from '../../router';

export const MEHR_SEITEN = [
  { id: 'ausbildung', text: 'Ausbildung', info: 'Die 8 Kompetenzschwerpunkte: Stand je SP, Lernpfade zuordnen' },
  { id: 'karten', text: 'Karten', info: 'Alle Karten durchsuchen, filtern, bearbeiten' },
  { id: 'pruefungen', text: 'Prüfungen', info: 'Termine, Countdown, Lernplan, Kalender-Export' },
  { id: 'probeklausur', text: 'Probeklausur', info: 'Schriftliche Prüfung mit Zeitlimit üben, Note und Schwächen' },
  { id: 'simulation', text: 'Mündliche Prüfung', info: 'Fallsimulation mit Timer, Erwartungshorizont abhaken, optional Aufnahme' },
  { id: 'praxis', text: 'Praktische Prüfung', info: 'Ablaufplan (90 Minuten), Fallvorstellung, Reflexionsgespräch' },
  { id: 'statistik', text: 'Statistik', info: 'Lernzeit, Prognose, Trefferquote, Bestand, Probeklausuren' },
  { id: 'tutor', text: 'Tutor', info: 'Frag die Unterlagen (KI) – Antworten mit Seitenangaben' },
  { id: 'glossar', text: 'Glossar', info: 'Fachbegriffe und deutsche Begriffe, alphabetisch' },
  { id: 'einstellungen', text: 'Einstellungen', info: 'Lernziel, Darstellung, KI, Lernstand übertragen' },
  { id: 'hilfe', text: 'Hilfe', info: 'Kurzanleitung: Prüfungsteile, Lernstand sichern, drei Geräte, Lerngruppe' },
];

// Weitere Bereiche, damit die untere Leiste am iPhone übersichtlich bleibt.
export function MehrSeite() {
  return (
    <section className="stapel">
      <h1>Mehr</h1>
      <ul className="liste mehr-liste">
        {MEHR_SEITEN.map((s) => (
          <li key={s.id}>
            <a href={link(s.id)}>
              <span><strong>{s.text}</strong><br /><span className="leise">{s.info}</span></span>
              <span aria-hidden="true">›</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
