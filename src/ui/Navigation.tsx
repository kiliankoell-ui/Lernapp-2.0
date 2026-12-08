import { link } from '../router';

const EINTRAEGE = [
  { id: 'heute', text: 'Heute', symbol: '☀' },
  { id: 'lernpfad', text: 'Lernpfad', symbol: '➜' },
  { id: 'pruefen', text: 'Prüfen', symbol: '✓' },
  { id: 'bibliothek', text: 'Bibliothek', symbol: '▤' },
  { id: 'einstellungen', text: 'Einstellungen', symbol: '⚙' },
];

// Untere Leiste: mit dem Daumen erreichbar (Einhandbedienung am iPhone).
export function Navigation({ aktiv }: { aktiv: string }) {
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
