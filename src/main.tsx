import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import { db } from './db/db';
import { fordereDauerhaftBeimErstenStart } from './domain/speicher';
import { raeumeAufnahmenAuf } from './domain/fall';
import { ladeWissenAutomatisch } from './ui/dienste/wissen';
import { neueVersionBereit, setzeUpdatePruefer } from './ui/update';
import './ui/stil.css';

// Fehlt ein nachgeladener Teil (z. B. nach einem Update aus einer älteren Sitzung), einmal neu laden statt leerer Seite.
// Höchstens einmal je Minute, damit es offline ohne passenden Teil keine Neulade-Schleife gibt.
window.addEventListener('vite:preloadError', (e) => {
  const zuletzt = Number(sessionStorage.getItem('ota-nachladen') ?? 0);
  if (Date.now() - zuletzt < 60_000) return;
  sessionStorage.setItem('ota-nachladen', String(Date.now()));
  e.preventDefault();
  location.reload();
});

const aktualisiereSW = registerSW({
  immediate: true,
  // Neue Version wartet; der Nutzer entscheidet über den Hinweis, wann neu geladen wird.
  onNeedRefresh: () => neueVersionBereit(aktiviereNeueVersion),
  // Auch ohne Neustart nach Updates suchen: beim Zurückkehren in die App und stündlich.
  onRegisteredSW: (_url, registrierung) => {
    if (!registrierung) return;
    const pruefe = async () => { await registrierung.update(); };
    setzeUpdatePruefer(pruefe);
    const leise = () => { if (navigator.onLine !== false) pruefe().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') leise(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) leise(); });
    setInterval(leise, 60 * 60 * 1000);
  },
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
// Eingebaute Wissenspakete landen beim ersten Start (und nach einer neuen Fassung) in „Prüfen“
void ladeWissenAutomatisch().catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
