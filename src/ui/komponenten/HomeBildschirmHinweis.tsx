import { useLiveQuery } from 'dexie-react-hooks';
import { leseMeta, schreibeMeta } from '../../db/db';

/** Läuft die App als installierte App (Home-Bildschirm/Startmenü)? */
export function laeuftInstalliert(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
}

function istApple(): boolean {
  return /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/Edg|Chrome|CriOS/.test(navigator.userAgent);
}

/**
 * Hinweis auf „Heute“, wenn die App im Browser-Tab läuft (Phase 3, M17): Safari kann Website-Daten eines Tabs
 * eher löschen als die einer installierten App. Ausblendbar (`meta.homeHinweis = 'aus'`).
 */
export function HomeBildschirmHinweis() {
  const aus = useLiveQuery(async () => (await leseMeta<string>('homeHinweis')) === 'aus', [], true);
  if (aus || laeuftInstalliert()) return null;
  return (
    <div className="hinweis stapel" data-testid="hinweis-home" style={{ gap: '0.4rem' }}>
      <div>
        <strong>Als App installieren:</strong>{' '}
        {istApple()
          ? <>Tippe in Safari auf <strong>Teilen</strong> (Quadrat mit Pfeil) → <strong>Zum Home-Bildschirm</strong> und öffne die App dann von dort.</>
          : <>Im Browser-Menü <strong>App installieren</strong> wählen und die App dann aus dem Startmenü öffnen.</>}
        {' '}So bleiben deine Daten sicherer gespeichert und die App startet auch offline.
      </div>
      <button className="knopf" onClick={() => void schreibeMeta('homeHinweis', 'aus')}>Hinweis ausblenden</button>
    </div>
  );
}
