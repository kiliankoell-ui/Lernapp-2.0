import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { wirksameEreignisse } from '../../domain/fsrs';
import { berechneSerie } from '../../domain/heute';
import { lerntagSchluessel } from '../../domain/zeit';

// Kleine Belohnungen beim Lernen (spielerisch, aber ruhig): Konfetti am Sitzungsende und der Stand der Lern-Serie.
// Bewegung nur ohne „Bewegung reduzieren“ (CSS); alles rein dekorativ, Inhalte stehen zusätzlich als Text da.

const FARBEN = 6;

/** Einmaliges Konfetti aus 24 Streifen, rein per CSS animiert. Feste Positionen statt Zufall (gleiches Bild bei jedem Test). */
export function Konfetti() {
  return (
    <div className="konfetti" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => (
        <span key={i} className={`f${i % FARBEN}`}
              style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 6) * 70}ms`, animationDuration: `${1100 + ((i * 7) % 5) * 180}ms`,
                       ['--dreh' as string]: `${(i % 2 ? 1 : -1) * (180 + i * 23)}deg`, ['--weit' as string]: `${((i * 13) % 9 - 4) * 12}px` }} />
      ))}
    </div>
  );
}

/** „Lern-Serie: n Tage“ nach der Sitzung – zeigt, dass sich das Lernen heute gelohnt hat. */
export function SerieNachSitzung() {
  const serie = useLiveQuery(async () => {
    const ereignisse = await db.lernereignisse.toArray();
    const tage = new Set(wirksameEreignisse(ereignisse).map((e) => lerntagSchluessel(new Date(e.zeitpunkt))));
    return berechneSerie(tage, new Date());
  }, []);
  if (!serie || !serie.heuteGelernt) return null;
  return (
    <p className="serie-belohnung" data-testid="serie-belohnung">
      <span aria-hidden="true">🔥</span> Lern-Serie: <strong>{serie.tage} {serie.tage === 1 ? 'Tag' : 'Tage'}</strong>
    </p>
  );
}
