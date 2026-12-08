import { Fragment } from 'react';
import type { Karte, Kartentyp } from '../../db/typen';

export const TYP_NAME: Record<Kartentyp, string> = {
  basic: 'Frage', cloze: 'Lückentext', mc: 'Auswahl', reihenfolge: 'Reihenfolge', zuordnung: 'Zuordnung',
  bildverdecken: 'Bild verdecken',
};

/** Lückentext mit hervorgehobenen Antworten. */
function ClozeVorschau({ text }: { text: string }) {
  const teile = text.split(/(\{\{c\d+::.*?\}\})/g);
  return (
    <>
      {teile.map((t, i) => {
        const m = /^\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}$/.exec(t);
        return m ? <span key={i} className="luecke" title={`Lücke ${m[1]}`}>{m[2]}</span> : <Fragment key={i}>{t}</Fragment>;
      })}
    </>
  );
}

// Vollständige Vorschau einer Karte inkl. Lösung (für Prüfen und Bearbeiten).
export function KartenVorschau({ karte }: { karte: Karte }) {
  return (
    <div className="stapel">
      <div className="leise"><span className="marke">{TYP_NAME[karte.typ]}</span> · Folie {karte.quelle.seiten.join(', ')}
        {karte.status === 'gemeldet' && <> · <span className="marke" style={{ color: 'var(--gefahr)' }}>gemeldet</span></>}
        {karte.bearbeitet && <> · <span className="marke">bearbeitet</span></>}</div>
      <div className="vorne">{karte.typ === 'cloze' ? <ClozeVorschau text={karte.vorne} /> : karte.vorne}</div>
      {karte.typ === 'mc' && (
        <ul>{karte.optionen?.map((o, i) => (
          <li key={i}>{karte.richtig?.includes(i) ? <strong>✓ {o}</strong> : o}</li>
        ))}</ul>
      )}
      {karte.typ === 'reihenfolge' && <ol>{karte.elemente?.map((e, i) => <li key={i}>{e}</li>)}</ol>}
      {karte.typ === 'zuordnung' && <ul>{karte.paare?.map((p, i) => <li key={i}>{p.element} → <strong>{p.gruppe}</strong></li>)}</ul>}
      {karte.hinten && <div><span className="leise">{karte.typ === 'basic' ? 'Antwort: ' : 'Zusatz: '}</span><strong className="mehrzeilig">{karte.hinten}</strong></div>}
      {karte.hinweis && <div className="leise">Hinweis: {karte.hinweis}</div>}
    </div>
  );
}
