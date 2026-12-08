import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../../db/db';
import { link, navigiere } from '../../router';
import { PdfSeite } from '../komponenten/PdfSeite';

export function DokumentSeite({ id, seite, suche }: { id: string; seite: number; suche?: string | null }) {
  const dokument = useLiveQuery(() => db.dokumente.get(id), [id]);
  const [eingabe, setEingabe] = useState(String(seite));
  useEffect(() => setEingabe(String(seite)), [seite]);

  if (!dokument) return <section><h1>Dokument</h1><p className="leise">Dokument nicht gefunden.</p></section>;
  const max = dokument.seiten;
  const nr = Math.min(Math.max(1, Number.isFinite(seite) ? seite : 1), max);
  const gehe = (n: number) => navigiere(link('dokument', id) + `?seite=${Math.min(Math.max(1, n), max)}`);

  return (
    <section>
      <h1>{dokument.titel}</h1>
      <div className="knopf-reihe">
        <a className="knopf" href={link('vorschlaege', dokument.id)}>Karten vorschlagen</a>
        <a className="knopf" href={link('karte', 'neu') + `?dok=${dokument.id}&seite=${nr}`}>Neue Karte</a>
        <a className="knopf" href={link('bildkarte', 'neu') + `?dok=${dokument.id}&seite=${nr}`}>Bild-Karte</a>
      </div>
      <form className="pdf-leiste" onSubmit={(e) => { e.preventDefault(); gehe(Number(eingabe)); }}>
        <button type="button" className="knopf" onClick={() => gehe(nr - 1)} disabled={nr <= 1} aria-label="Vorherige Seite">‹</button>
        <label>
          <span className="sr-only">Seite</span>
          <input type="number" inputMode="numeric" min={1} max={max} value={eingabe} aria-label="Seite"
                 onChange={(e) => setEingabe(e.target.value)} />
        </label>
        <button type="submit" className="knopf">Springen</button>
        <span className="leise">von {max}</span>
        <button type="button" className="knopf" onClick={() => gehe(nr + 1)} disabled={nr >= max} aria-label="Nächste Seite">›</button>
      </form>
      <p className="leise" aria-live="polite">Seite {nr} von {max}</p>
      <PdfSeite dokument={dokument} seite={nr} textebene markiere={suche ?? undefined} />
    </section>
  );
}
