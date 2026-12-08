import type { ReactNode } from 'react';
import { useBreit } from './hooks';

interface Props {
  links: ReactNode;
  /** Inhalt der rechten Spalte (Quellfolie). Auf schmalen Bildschirmen als Overlay. */
  rechts?: ReactNode;
  rechtsOffen: boolean;
  onSchliessen: () => void;
  rechtsTitel?: string;
}

// Ab 900 px: Karte links, Quelle rechts. Darunter: eine Spalte, Quelle als Overlay.
export function ZweiSpalten({ links, rechts, rechtsOffen, onSchliessen, rechtsTitel = 'Quelle' }: Props) {
  const breit = useBreit();
  if (breit) {
    return (
      <div className="zwei-spalten">
        <div className="spalte-links">{links}</div>
        <aside className="spalte-rechts" aria-label={rechtsTitel}>
          {rechtsOffen && rechts ? rechts : <p className="leise mitte">Hier erscheint die Quellfolie.</p>}
        </aside>
      </div>
    );
  }
  return (
    <>
      {links}
      {rechtsOffen && rechts && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={rechtsTitel}>
          <div className="overlay-inhalt">{rechts}</div>
          <div className="overlay-leiste">
            <button className="knopf gross" onClick={onSchliessen}>Schließen</button>
          </div>
        </div>
      )}
    </>
  );
}
