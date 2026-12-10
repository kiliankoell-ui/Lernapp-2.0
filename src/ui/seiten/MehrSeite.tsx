import { link } from '../../router';

// Symbol und Farbe je Bereich wie in den iOS-Einstellungen (farbiges Quadrat, weißes Symbol)
export const MEHR_SEITEN = [
  { id: 'erfolge', text: 'Erfolge', info: 'Level, Ringe, Tagesaufgaben und Abzeichen', symbol: '🏆', farbe: '#c2410c' },
  { id: 'ausbildung', text: 'Ausbildung', info: 'Die 8 Kompetenzschwerpunkte: Stand je SP, Lernpfade zuordnen', symbol: '🎓', farbe: '#4f46e5' },
  { id: 'karten', text: 'Karten', info: 'Alle Karten durchsuchen, filtern, bearbeiten', symbol: '🗂️', farbe: '#0369a1' },
  { id: 'pruefungen', text: 'Prüfungen', info: 'Termine, Countdown, Lernplan, Kalender-Export', symbol: '📅', farbe: '#b91c1c' },
  { id: 'probeklausur', text: 'Probeklausur', info: 'Schriftliche Prüfung mit Zeitlimit üben, Note und Schwächen', symbol: '📝', farbe: '#a16207' },
  { id: 'simulation', text: 'Mündliche Prüfung', info: 'Fallsimulation mit Timer, Erwartungshorizont abhaken, optional Aufnahme', symbol: '🎤', farbe: '#7e22ce' },
  { id: 'praxis', text: 'Praktische Prüfung', info: 'Ablaufplan (90 Minuten), Fallvorstellung, Reflexionsgespräch', symbol: '🩺', farbe: '#0f766e' },
  { id: 'statistik', text: 'Statistik', info: 'Lernzeit, Prognose, Trefferquote, Bestand, Probeklausuren', symbol: '📊', farbe: '#15803d' },
  { id: 'tutor', text: 'Tutor', info: 'Frag die Unterlagen (KI) – Antworten mit Seitenangaben', symbol: '💬', farbe: '#0e7490' },
  { id: 'glossar', text: 'Glossar', info: 'Fachbegriffe und deutsche Begriffe, alphabetisch', symbol: '🔤', farbe: '#be185d' },
  { id: 'verwechslungen', text: 'Verwechslungsgefahr', info: 'Ähnliche Begriffe gegenüberstellen (Ileum ↔ Ilium)', symbol: '🔀', farbe: '#9d174d' },
  { id: 'einstellungen', text: 'Einstellungen', info: 'Lernziel, Darstellung, KI, Lernstand übertragen', symbol: '⚙️', farbe: '#52525b' },
  { id: 'hilfe', text: 'Hilfe', info: 'Kurzanleitung, Rundgang, Prüfungsteile, Lernstand sichern', symbol: '❓', farbe: '#1d4ed8' },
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
              <span className="app-symbol" style={{ background: s.farbe }} aria-hidden="true">{s.symbol}</span>
              <span className="mehr-text"><strong>{s.text}</strong><br /><span className="leise">{s.info}</span></span>
              <span aria-hidden="true" className="chevron">›</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
