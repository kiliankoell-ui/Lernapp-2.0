import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Konflikt } from '../../db/typen';

// Zeigt widersprüchliche Aussagen der Unterlagen mit Seitenzahl.
export function KonfliktAnzeige({ ids, onSeite }: { ids?: string[]; onSeite?: (seite: number) => void }) {
  const konflikte = useLiveQuery(() => db.konflikte.bulkGet(ids ?? []), [ids?.join('|')], []);
  const vorhanden: Konflikt[] = [];
  for (const k of konflikte) if (k) vorhanden.push(k);
  if (!vorhanden.length) return null;
  return (
    <div className="hinweis stapel" data-testid="konflikt">
      {vorhanden.map((k) => (
        <div key={k.id}>
          <strong>Widerspruch in den Unterlagen: {k.thema}</strong>
          <ul>
            {k.aussagen.map((a, i) => (
              <li key={i}>
                „{a.text}“ –{' '}
                {onSeite ? <button className="knopf" style={{ minHeight: 36, padding: '0.2rem 0.6rem' }} onClick={() => onSeite(a.seite)}>Seite {a.seite}</button>
                  : <>Seite {a.seite}</>}
              </li>
            ))}
          </ul>
          {k.aufgeloest && <p>Geklärt: {k.aufgeloest}</p>}
        </div>
      ))}
    </div>
  );
}
