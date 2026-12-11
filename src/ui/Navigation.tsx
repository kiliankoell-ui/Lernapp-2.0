import type { ReactElement } from 'react';
import { link } from '../router';
import { MEHR_SEITEN } from './seiten/MehrSeite';

// Symbole als Linienzeichnungen (24 × 24), angelehnt an iOS-Tab-Leisten
const SYMBOLE: Record<string, ReactElement> = {
  heute: <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></>,
  lernpfad: <><circle cx="6" cy="5.5" r="2.3" /><circle cx="18" cy="18.5" r="2.3" /><path d="M8.3 5.5H15a3.5 3.5 0 0 1 0 7H9a3.5 3.5 0 0 0 0 7h6.7" /></>,
  pruefen: <><path d="M4 13.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4.5" /><path d="M4 13.5 6.5 5.4A2 2 0 0 1 8.4 4h7.2a2 2 0 0 1 1.9 1.4l2.5 8.1h-4.6a3.4 3.4 0 0 1-6.8 0z" /><path d="m9.6 9.3 1.7 1.7 3.2-3.4" /></>,
  bibliothek: <><rect x="3.5" y="4" width="4.5" height="16" rx="1" /><rect x="9.5" y="4" width="4.5" height="16" rx="1" /><path d="m15.6 5.2 4.3-1.1 3.4 15.4-4.3 1z" transform="translate(-1.6 0)" /></>,
  mehr: <><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></>,
};

const EINTRAEGE = [
  { id: 'heute', text: 'Heute' },
  { id: 'lernpfad', text: 'Lernpfad' },
  { id: 'pruefen', text: 'Prüfen' },
  { id: 'bibliothek', text: 'Bibliothek' },
  { id: 'mehr', text: 'Mehr' },
];

/** Unterseiten, bei denen „Mehr“ als aktiv gilt. */
const UNTER_MEHR = new Set(['mehr', 'karte', 'bildkarte', 'pruefung', ...MEHR_SEITEN.map((s) => s.id)]);

// Untere Leiste: mit dem Daumen erreichbar (Einhandbedienung am iPhone).
export function Navigation({ aktiv: seite }: { aktiv: string }) {
  const aktiv = UNTER_MEHR.has(seite) ? 'mehr' : seite === 'dokument' || seite === 'vorschlaege' ? 'bibliothek' : seite === 'thema' ? 'lernpfad' : seite;
  return (
    <nav className="navigation" aria-label="Hauptnavigation">
      {EINTRAEGE.map((e) => (
        <a key={e.id} href={link(e.id)} className={'nav-eintrag' + (aktiv === e.id ? ' aktiv' : '')}
           aria-current={aktiv === e.id ? 'page' : undefined}>
          <span aria-hidden="true" className="nav-symbol">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{SYMBOLE[e.id]}</svg>
          </span>
          <span className="nav-text">{e.text}</span>
        </a>
      ))}
    </nav>
  );
}
