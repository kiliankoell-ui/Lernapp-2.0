import { useState } from 'react';
import { useNeueVersion } from '../update';

/** Unaufdringlicher Hinweis oben: neue Version liegt bereit, Neuladen nur auf Wunsch. */
export function UpdateHinweis() {
  const aktualisieren = useNeueVersion();
  const [laedt, setLaedt] = useState(false);
  if (!aktualisieren) return null;
  return (
    <div className="update-hinweis" role="status">
      <span>Neue Version verfügbar.</span>
      <button className="knopf" disabled={laedt} onClick={() => { setLaedt(true); void aktualisieren(); }}>
        {laedt ? 'Lädt …' : 'Neu laden'}
      </button>
    </div>
  );
}
