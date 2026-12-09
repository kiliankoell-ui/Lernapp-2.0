import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import { db } from './db/db';
import { fordereDauerhaftBeimErstenStart } from './domain/speicher';
import { raeumeAufnahmenAuf } from './domain/fall';
import { neueVersionBereit } from './ui/update';
import './ui/stil.css';

const aktualisiereSW = registerSW({
  immediate: true,
  // Neue Version wartet; der Nutzer entscheidet über den Hinweis, wann neu geladen wird.
  onNeedRefresh: () => neueVersionBereit(aktiviereNeueVersion),
});

/**
 * Wartende Version aktivieren und genau einmal neu laden, sobald sie die Seite übernimmt. Eigener
 * controllerchange-Hörer, weil workbox-window bei manchen Updates (als „extern“ erkannt) nicht neu lädt;
 * Rückfallebene nach 4 s, falls kein Wechsel gemeldet wird.
 */
function aktiviereNeueVersion(): void {
  let geladen = false;
  const neu = () => { if (!geladen) { geladen = true; window.location.reload(); } };
  navigator.serviceWorker?.addEventListener('controllerchange', neu, { once: true });
  setTimeout(neu, 4000);
  void aktualisiereSW(false);
}

void fordereDauerhaftBeimErstenStart(db);
// Sprachaufnahmen der Simulationen bleiben höchstens 30 Tage (Phase 3, M19)
void raeumeAufnahmenAuf(db, new Date()).catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
