import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../../db/db';
import type { Karte } from '../../db/typen';
import { link } from '../../router';
import { PdfSeite } from './PdfSeite';
import { PdfZuordnen } from './PdfZuordnen';

// Zeigt die Quellfolie(n) einer Karte. Fehlt das PDF: Hinweis und „PDF zuordnen“.
export function QuellAnsicht({ quelle }: { quelle: Karte['quelle'] }) {
  const dokument = useLiveQuery(
    () => db.dokumente.where('dateiname').equals(quelle.dokumentDateiname).first(),
    [quelle.dokumentDateiname],
  );
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [quelle]);
  const seite = quelle.seiten[index] ?? quelle.seiten[0] ?? 1;

  if (dokument === undefined) {
    return (
      <div className="stapel" data-testid="quelle">
        <p><strong>Folie {quelle.seiten.join(', ')}</strong> (PDF nicht importiert)</p>
        <p className="leise">Erwartet: {quelle.dokumentDateiname}</p>
        <PdfZuordnen dateiname={quelle.dokumentDateiname} />
      </div>
    );
  }
  return (
    <div className="stapel" data-testid="quelle">
      <div className="pdf-leiste">
        <strong>Folie {seite}</strong>
        {quelle.seiten.length > 1 && quelle.seiten.map((s, i) => (
          <button key={s} className={'knopf' + (i === index ? ' primaer' : '')} onClick={() => setIndex(i)}
                  aria-pressed={i === index}>{s}</button>
        ))}
        <a className="knopf" href={link('dokument', dokument.id) + `?seite=${seite}`}>Im PDF öffnen</a>
      </div>
      <PdfSeite dokument={dokument} seite={seite} />
    </div>
  );
}
