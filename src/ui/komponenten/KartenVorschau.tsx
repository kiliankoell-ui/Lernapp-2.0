import { Wissen } from './LernKarte';
import { Fragment } from 'react';
import type { Karte, Kartentyp } from '../../db/typen';
import { BildFlaeche } from './BildFlaeche';
import { KartenBild } from './KartenBild';

export const TYP_NAME: Record<Kartentyp, string> = {
  basic: 'Frage', cloze: 'Lückentext', mc: 'Auswahl', reihenfolge: 'Reihenfolge', zuordnung: 'Zuordnung',
  bildverdecken: 'Bild verdecken', fall: 'Fall',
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
export function KartenVorschau({ karte, bildUrl }: { karte: Karte; /** Editor: noch nicht gespeichertes Bild */ bildUrl?: string }) {
  return (
    <div className="stapel">
      <div className="leise"><span className="marke">{TYP_NAME[karte.typ]}</span> · Folie {karte.quelle.seiten.join(', ')}
        {karte.status === 'gemeldet' && <> · <span className="marke" style={{ color: 'var(--gefahr)' }}>gemeldet</span></>}
        {karte.bearbeitet && <> · <span className="marke">bearbeitet</span></>}</div>
      {karte.typ !== 'bildverdecken' && (karte.bildId || bildUrl) && (
        <div>{karte.bildHinten && <div className="leise">Bild erst nach dem Aufdecken:</div>}<KartenBild key={bildUrl ?? karte.bildId} bildId={karte.bildId} url={bildUrl} /></div>
      )}
      <div className="vorne">{karte.typ === 'cloze' ? <ClozeVorschau text={karte.vorne} /> : karte.vorne}</div>
      {karte.typ === 'mc' && (
        <ul>{karte.optionen?.map((o, i) => (
          <li key={i}>{karte.richtig?.includes(i) ? <strong>✓ {o}</strong> : o}</li>
        ))}</ul>
      )}
      {karte.typ === 'reihenfolge' && <ol>{karte.elemente?.map((e, i) => <li key={i}>{e}</li>)}</ol>}
      {karte.typ === 'bildverdecken' && (
        <>
          <BildFlaeche bildId={karte.bildId} verdeckungen={karte.verdeckungen ?? []} alt={karte.vorne}
            rechteck={(_v, nr) => <div className="deckel rahmen"><span className="nr">{nr}</span></div>} />
          <ol>{karte.verdeckungen?.map((v) => <li key={v.id}>{v.text || <span className="leise">(ohne Text)</span>}</li>)}</ol>
          <div className="leise">{karte.modus === 'alle' ? 'Alle verdecken, eins abfragen' : 'Eins verdecken, Rest sichtbar'}</div>
        </>
      )}
      {karte.typ === 'fall' && (
        <ol data-testid="fall-vorschau">{karte.leitfragen?.map((l, i) => (
          <li key={i}><strong>{l}</strong>
            <ul>{(karte.erwartung?.[i] ?? []).map((e, j) => <li key={j}>{e}</li>)}</ul>
          </li>
        ))}</ol>
      )}
      {karte.typ === 'fall' && (karte.fallArt === 'reflexion' || !!karte.schwerpunkte?.length) && (
        <div className="leise">{[karte.fallArt === 'reflexion' ? 'Reflexionsgespräch' : '', karte.schwerpunkte?.length ? `SP ${karte.schwerpunkte.join(', ')}` : ''].filter(Boolean).join(' · ')}</div>
      )}
      {karte.typ === 'zuordnung' && <ul>{karte.paare?.map((p, i) => <li key={i}>{p.element} → <strong>{p.gruppe}</strong></li>)}</ul>}
      {karte.hinten && <div><span className="leise">{karte.typ === 'basic' ? 'Antwort: ' : 'Zusatz: '}</span><strong className="mehrzeilig">{karte.hinten}</strong></div>}
      {karte.hinweis && <div className="leise">Hinweis: {karte.hinweis}</div>}
      {karte.stufe === 'vertiefung' && <span className="marke vertiefung">Vertiefung · Medizinstudium</span>}
      <Wissen karte={karte} />
    </div>
  );
}
