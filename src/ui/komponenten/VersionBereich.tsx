import { useState } from 'react';
import { aktuelleVersion } from '../../domain/neuigkeiten';
import { link } from '../../router';
import { sucheUpdate, useNeueVersion, type UpdateErgebnis } from '../update';

const TEXTE: Record<UpdateErgebnis, string> = {
  neu: 'Neue Version gefunden. Tippe oben auf „Neu laden“.',
  aktuell: 'Du hast die neueste Version.',
  offline: 'Keine Verbindung – suche später noch einmal.',
  'nicht-verfuegbar': 'Updates werden hier nicht geprüft (Entwicklungsmodus oder Browser ohne Service Worker).',
};

/** App-Version und „Nach Updates suchen“ (Einstellungen › Gerät). */
export function VersionBereich() {
  const [laeuft, setLaeuft] = useState(false);
  const [ergebnis, setErgebnis] = useState<UpdateErgebnis | null>(null);
  const neueVersion = useNeueVersion();
  async function suchen() {
    setLaeuft(true);
    setErgebnis(null);
    setErgebnis(await sucheUpdate());
    setLaeuft(false);
  }
  return (
    <div className="stapel" data-testid="version-bereich">
      <p style={{ margin: 0 }}>App-Version: <strong data-testid="release-version">{aktuelleVersion()?.version ?? '–'}</strong>{' '}
        <span className="leise">· gebaut <span data-testid="app-version">{__APP_VERSION__}</span></span></p>
      <div className="knopf-reihe">
        <a className="knopf" href={link('neuigkeiten')}>Was ist neu</a>
        {neueVersion
          ? <button type="button" className="knopf primaer" onClick={() => void neueVersion()}>Neue Version laden</button>
          : <button type="button" className="knopf" disabled={laeuft} onClick={() => void suchen()}>
              {laeuft ? 'Suche …' : 'Nach Updates suchen'}
            </button>}
      </div>
      {ergebnis && <p className="leise" role="status" style={{ margin: 0 }}>{TEXTE[ergebnis]}</p>}
    </div>
  );
}
