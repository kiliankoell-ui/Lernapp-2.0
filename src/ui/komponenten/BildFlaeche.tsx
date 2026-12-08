import type { ReactNode } from 'react';
import type { Verdeckung } from '../../db/typen';
import { useBildUrl } from '../daten';

interface Props {
  bildId?: string;
  /** Direkt übergebene Bild-URL (Editor vor dem Speichern) */
  url?: string;
  verdeckungen: Verdeckung[];
  rechteck: (v: Verdeckung, nr: number) => ReactNode;
  alt: string;
  kinder?: ReactNode;
  flaecheProps?: React.HTMLAttributes<HTMLDivElement>;
  flaecheRef?: React.Ref<HTMLDivElement>;
}

// Bild mit relativ positionierten Rechtecken (0–1). Rechtecke skalieren mit dem Bild.
export function BildFlaeche({ bildId, url, verdeckungen, rechteck, alt, kinder, flaecheProps, flaecheRef }: Props) {
  const gespeichert = useBildUrl(url ? undefined : bildId);
  const src = url ?? gespeichert;
  return (
    <div className="bild-flaeche" ref={flaecheRef} {...flaecheProps}>
      {src ? <img src={src} alt={alt} draggable={false} data-testid="bild" /> : <div className="leise" style={{ padding: '2rem' }}>Bild wird geladen …</div>}
      {src && verdeckungen.map((v, i) => (
        <div key={v.id} className="verdeckung-rahmen" data-id={v.id}
             style={{ left: `${v.x * 100}%`, top: `${v.y * 100}%`, width: `${v.b * 100}%`, height: `${v.h * 100}%` }}>
          {rechteck(v, i + 1)}
        </div>
      ))}
      {kinder}
    </div>
  );
}
