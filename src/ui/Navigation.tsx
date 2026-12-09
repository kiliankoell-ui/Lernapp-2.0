import { link } from '../router';
import { MEHR_SEITEN } from './seiten/MehrSeite';

const EINTRAEGE = [
  { id: 'heute', text: 'Heute', symbol: '☀' },
  { id: 'lernpfad', text: 'Lernpfad', symbol: '➜' },
  { id: 'pruefen', text: 'Prüfen', symbol: '✓' },
  { id: 'bibliothek', text: 'Bibliothek', symbol: '▤' },
  { id: 'mehr', text: 'Mehr', symbol: '☰' },
];

/** Unterseiten, bei denen „Mehr“ als aktiv gilt. */
const UNTER_MEHR = new Set(['mehr', 'karte', 'bildkarte', 'pruefung', ...MEHR_SEITEN.map((s) => s.id)]);

// Untere Leiste: mit dem Daumen erreichbar (Einhandbedienung am iPhone).
export function Navigation({ aktiv: seite }: { aktiv: string }) {
  const aktiv = UNTER_MEHR.has(seite) ? 'mehr' : seite === 'dokument' || seite === 'vorschlaege' ? 'bibliothek' : seite;
  return (
    <nav className="navigation" aria-label="Hauptnavigation">
      {EINTRAEGE.map((e) => (
        <a key={e.id} href={link(e.id)} className={'nav-eintrag' + (aktiv === e.id ? ' aktiv' : '')}
           aria-current={aktiv === e.id ? 'page' : undefined}>
          <span aria-hidden="true" className="nav-symbol">{e.symbol}</span>
          <span className="nav-text">{e.text}</span>
        </a>
      ))}
    </nav>
  );
}
