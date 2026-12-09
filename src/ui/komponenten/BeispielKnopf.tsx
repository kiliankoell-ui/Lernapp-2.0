import { useState } from 'react';
import { link } from '../../router';
import { ladeBeispiel } from '../dienste/beispiel';

/** „Beispiel ausprobieren“: lädt erfundene Beispielkarten samt PDF – zum Kennenlernen ohne eigene Unterlagen. */
export function BeispielKnopf({ primaer = false }: { primaer?: boolean }) {
  const [stand, setStand] = useState<{ art: 'laeuft' } | { art: 'ok'; karten: number } | { art: 'fehler'; text: string } | null>(null);
  async function laden() {
    setStand({ art: 'laeuft' });
    try {
      const r = await ladeBeispiel();
      setStand({ art: 'ok', karten: r.karten });
      // Weiter zur Durchsicht: dort beginnt jeder Kartenimport (Heute/Bibliothek wechseln ohnehin die Ansicht)
      window.location.hash = link('pruefen');
    } catch (e) {
      setStand({ art: 'fehler', text: (e as Error).message });
    }
  }
  return (
    <div className="stapel" style={{ gap: '0.5rem' }} data-testid="beispiel">
      <button type="button" className={'knopf' + (primaer ? ' primaer gross' : '')} disabled={stand?.art === 'laeuft'} onClick={() => void laden()}>
        {stand?.art === 'laeuft' ? 'Beispiel wird geladen …' : 'Beispiel ausprobieren'}
      </button>
      <div role="status">
        {stand?.art === 'fehler' && <p className="hinweis fehler" style={{ margin: 0 }}>Beispiel konnte nicht geladen werden: {stand.text}</p>}
      </div>
    </div>
  );
}
