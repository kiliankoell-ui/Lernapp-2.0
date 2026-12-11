import { Fragment, useEffect, useMemo, useState } from 'react';
import type { Karte } from '../../db/typen';
import { zerlegeCloze } from '../../domain/cloze';
import { mcRichtig, mische, reihenfolgeRichtig, zuordnungRichtig } from '../../domain/lernen';
import { BildFlaeche } from './BildFlaeche';
import { KartenBild, zeigtBild } from './KartenBild';
import { fallBewertungsVorschlag, PATIENTENDATEN_HINWEIS } from '../../domain/fall';

interface Props {
  karte: Karte;
  luecke?: number;
  /** Bild-Verdecken: abgefragtes Rechteck */
  verdeckung?: string;
  /** Fall: abgefragte Leitfrage (1-basiert) */
  leitfrage?: number;
  /** Fall: Bewertungsvorschlag aus den abgehakten Erwartungspunkten */
  onVorschlag?: (b: 1 | 2 | 3) => void;
  aufgedeckt: boolean;
  /** Interaktive Typen melden nach dem Auflösen, ob die Antwort richtig war. */
  onErgebnis: (richtig: boolean) => void;
  /** Ändert sich je Anzeige, damit neu gemischt wird. */
  durchgang: number;
}

export const istInteraktiv = (k: Pick<Karte, 'typ'>) => k.typ === 'mc' || k.typ === 'reihenfolge' || k.typ === 'zuordnung';

export function LernKarte(p: Props) {
  return (
    <article className="flaeche lernkarte" data-testid="lernkarte" data-typ={p.karte.typ} aria-live="polite">
      {p.karte.stufe === 'vertiefung' && <span className="marke vertiefung" data-testid="marke-vertiefung">Vertiefung · Medizinstudium</span>}
      {zeigtBild(p.karte, false) && <KartenBild key={p.karte.bildId} bildId={p.karte.bildId} />}
      {p.karte.typ === 'basic' && <Basic {...p} />}
      {p.karte.typ === 'cloze' && <Cloze {...p} />}
      {p.karte.typ === 'mc' && <Auswahl {...p} />}
      {p.karte.typ === 'reihenfolge' && <Reihenfolge {...p} />}
      {p.karte.typ === 'zuordnung' && <Zuordnung {...p} />}
      {p.karte.typ === 'bildverdecken' && <BildVerdecken {...p} />}
      {p.karte.typ === 'fall' && <Fall {...p} />}
      {!zeigtBild(p.karte, false) && zeigtBild(p.karte, p.aufgedeckt) && <><hr className="trenner" /><KartenBild key={p.karte.bildId} bildId={p.karte.bildId} /></>}
      {p.aufgedeckt && p.karte.hinweis && <p className="leise">Hinweis: {p.karte.hinweis}</p>}
      {p.aufgedeckt && <Wissen karte={p.karte} />}
    </article>
  );
}

/** Hintergrundwissen nach dem Aufdecken: Wortherkunft, kurzer Hintergrund, Quellen (nur https-Links, öffnen erst beim Antippen). */
export function Wissen({ karte }: { karte: Karte }) {
  const quellen = (karte.quellen ?? []).filter((q) => /^https:\/\//.test(q.url));
  if (!karte.wortherkunft && !karte.hintergrund && !quellen.length) return null;
  return (
    <div className="wissen" data-testid="wissen">
      {karte.wortherkunft && <p className="wortherkunft"><span className="wissen-titel">Wortherkunft</span>{karte.wortherkunft}</p>}
      {karte.hintergrund && <p><span className="wissen-titel">Hintergrund</span>{karte.hintergrund}</p>}
      {quellen.length > 0 && (
        <p className="quellen leise"><span className="wissen-titel">Quellen</span>
          {quellen.map((q, i) => (
            <Fragment key={q.url}>{i > 0 && ' · '}<a href={q.url} target="_blank" rel="noopener noreferrer">{q.titel}</a></Fragment>
          ))}
        </p>
      )}
    </div>
  );
}

function Basic({ karte, aufgedeckt }: Props) {
  return (
    <>
      <div className="vorne">{karte.vorne}</div>
      {aufgedeckt && <><hr className="trenner" /><div className="antwort" data-testid="antwort">{karte.hinten}</div></>}
    </>
  );
}

function Cloze({ karte, luecke = 1, aufgedeckt }: Props) {
  const teile = zerlegeCloze(karte.vorne, luecke);
  return (
    <>
      <div className="vorne">
        {teile.map((t, i) => t.art === 'text' ? <Fragment key={i}>{t.text}</Fragment>
          : <span key={i} className="luecke" data-testid={aufgedeckt ? 'antwort' : 'luecke'}>{aufgedeckt ? t.antwort : `[${t.tipp ?? '…'}]`}</span>)}
      </div>
      {aufgedeckt && karte.hinten && <><hr className="trenner" /><div>{karte.hinten}</div></>}
    </>
  );
}

function useMelden(aufgedeckt: boolean, richtig: boolean, onErgebnis: (r: boolean) => void) {
  useEffect(() => {
    if (aufgedeckt) onErgebnis(richtig);
    // nur beim Auflösen melden
  }, [aufgedeckt]);
}

function Auswahl({ karte, aufgedeckt, onErgebnis, durchgang }: Props) {
  const [gewaehlt, setGewaehlt] = useState<number[]>([]);
  useEffect(() => setGewaehlt([]), [karte.id, durchgang]);
  const mehrfach = (karte.richtig?.length ?? 0) > 1;
  useMelden(aufgedeckt, mcRichtig(karte.richtig, gewaehlt), onErgebnis);

  function tippe(i: number) {
    if (aufgedeckt) return;
    setGewaehlt((g) => (g.includes(i) ? g.filter((x) => x !== i) : mehrfach ? [...g, i] : [i]));
  }
  return (
    <>
      <div className="vorne">{karte.vorne}</div>
      <p className="leise">{mehrfach ? 'Mehrere Antworten sind richtig.' : 'Eine Antwort ist richtig.'}</p>
      <div className="antwort-optionen" role="group" aria-label="Antwortmöglichkeiten">
        {karte.optionen?.map((o, i) => {
          const istRichtig = karte.richtig?.includes(i);
          const gew = gewaehlt.includes(i);
          const klasse = aufgedeckt ? (istRichtig ? ' richtig' : gew ? ' falsch' : '') : gew ? ' gewaehlt' : '';
          return (
            <button key={i} className={'knopf option' + klasse} aria-pressed={gew} onClick={() => tippe(i)} disabled={aufgedeckt && !gew && !istRichtig}>
              {o}
            </button>
          );
        })}
      </div>
    </>
  );
}

function Reihenfolge({ karte, aufgedeckt, onErgebnis, durchgang }: Props) {
  const elemente = useMemo(() => karte.elemente ?? [], [karte.elemente]);
  const gemischt = useMemo(() => {
    // Nie schon in der richtigen Reihenfolge anbieten.
    let m = mische(elemente.map((_, i) => i));
    for (let v = 0; v < 10 && elemente.length > 1 && m.every((x, i) => x === i); v++) m = mische(m);
    return m;
  }, [elemente, durchgang]); // durchgang: bei jeder Anzeige neu mischen
  const [antwort, setAntwort] = useState<number[]>([]);
  useEffect(() => setAntwort([]), [karte.id, durchgang]);
  useMelden(aufgedeckt, reihenfolgeRichtig(elemente, antwort.map((i) => elemente[i]!)), onErgebnis);
  const rest = gemischt.filter((i) => !antwort.includes(i));

  return (
    <>
      <div className="vorne">{karte.vorne}</div>
      <ol className="stapel" aria-label="Deine Reihenfolge" style={{ paddingLeft: '1.5rem' }}>
        {antwort.map((i, pos) => {
          const ok = elemente[pos] === elemente[i];
          return (
            <li key={i}>
              <button className={'knopf option' + (aufgedeckt ? (ok ? ' richtig' : ' falsch') : ' gesetzt')}
                      onClick={() => !aufgedeckt && setAntwort((a) => a.filter((x) => x !== i))} aria-label={`${elemente[i]} entfernen`}>
                {elemente[i]}
              </button>
            </li>
          );
        })}
      </ol>
      {!aufgedeckt && rest.length > 0 && (
        <>
          <p className="leise">Tippe die Elemente in der richtigen Reihenfolge an:</p>
          <div className="antwort-optionen" role="group" aria-label="Noch einzuordnen">
            {rest.map((i) => <button key={i} className="knopf option" onClick={() => setAntwort((a) => [...a, i])}>{elemente[i]}</button>)}
          </div>
        </>
      )}
      {aufgedeckt && (
        <div data-testid="antwort"><span className="leise">Richtig:</span>
          <ol>{elemente.map((e, i) => <li key={i}>{e}</li>)}</ol>
        </div>
      )}
    </>
  );
}

function Zuordnung({ karte, aufgedeckt, onErgebnis, durchgang }: Props) {
  const paare = useMemo(() => karte.paare ?? [], [karte.paare]);
  const gruppen = useMemo(() => [...new Set(paare.map((p) => p.gruppe))], [paare]);
  const reihenfolge = useMemo(() => mische(paare.map((_, i) => i)), [paare, durchgang]);
  const [antwort, setAntwort] = useState<Record<number, string>>({});
  useEffect(() => setAntwort({}), [karte.id, durchgang]);
  useMelden(aufgedeckt, zuordnungRichtig(paare, antwort), onErgebnis);

  return (
    <>
      <div className="vorne">{karte.vorne}</div>
      <ul className="liste">
        {reihenfolge.map((i) => {
          const p = paare[i]!;
          const ok = antwort[i] === p.gruppe;
          return (
            <li key={i} className="stapel" data-testid="zuordnung-element">
              <strong>{aufgedeckt ? (ok ? '✓ ' : '✗ ') : ''}{p.element}</strong>
              <div className="knopf-reihe" role="group" aria-label={`Gruppe für ${p.element}`}>
                {gruppen.map((g) => {
                  const gew = antwort[i] === g;
                  const klasse = aufgedeckt ? (g === p.gruppe ? ' richtig' : gew ? ' falsch' : '') : gew ? ' gewaehlt' : '';
                  return (
                    <button key={g} className={'knopf' + klasse} aria-pressed={gew} disabled={aufgedeckt}
                            onClick={() => setAntwort((a) => ({ ...a, [i]: g }))}>{g}</button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Modus „eins“: nur das abgefragte Rechteck ist verdeckt. Modus „alle“: alle verdeckt, eins wird abgefragt. */
function BildVerdecken({ karte, verdeckung, aufgedeckt }: Props) {
  const liste = karte.verdeckungen ?? [];
  const aktiv = verdeckung ?? liste[0]?.id;
  const gesucht = liste.find((v) => v.id === aktiv);
  return (
    <>
      <div className="vorne">{karte.vorne}</div>
      <BildFlaeche bildId={karte.bildId} verdeckungen={liste} alt={karte.vorne}
        rechteck={(v) => {
          if (v.id === aktiv) {
            return aufgedeckt
              ? <div className="deckel offen" data-testid="verdeckung-offen">{v.text}</div>
              : <div className="deckel frage" data-testid="verdeckung-frage" aria-label="Gesuchte Beschriftung">?</div>;
          }
          return karte.modus === 'alle' ? <div className="deckel zu" aria-hidden="true" /> : null;
        }} />
      {aufgedeckt && gesucht?.text && <div className="antwort" data-testid="antwort">{gesucht.text}</div>}
      {aufgedeckt && !gesucht?.text && <p className="leise" data-testid="antwort">Vergleiche mit der Beschriftung im Bild.</p>}
    </>
  );
}

/** Fall: Situation + eine Leitfrage; nach dem Aufdecken Erwartungspunkte zum Abhaken. */
function Fall({ karte, leitfrage = 1, aufgedeckt, durchgang, onVorschlag }: Props) {
  const fragen = karte.leitfragen ?? [];
  const punkte = karte.erwartung?.[leitfrage - 1] ?? [];
  const [antwort, setAntwort] = useState('');
  const [genannt, setGenannt] = useState<number[]>([]);
  useEffect(() => { setAntwort(''); setGenannt([]); }, [karte.id, leitfrage, durchgang]);
  useEffect(() => {
    if (aufgedeckt) onVorschlag?.(fallBewertungsVorschlag(genannt.length, punkte.length));
  }, [aufgedeckt, genannt.length, punkte.length]);
  return (
    <>
      <div className="vorne mehrzeilig" data-testid="fall-situation">{karte.vorne}</div>
      <hr className="trenner" />
      <p className="leise" style={{ margin: 0 }}>Leitfrage {leitfrage} von {fragen.length}</p>
      <div className="vorne" data-testid="fall-leitfrage"><strong>{fragen[leitfrage - 1]}</strong></div>
      {!aufgedeckt ? (
        <label className="beschriftung">Deine Antwort (optional, sprechen, diktieren oder tippen)
          <textarea rows={3} value={antwort} onChange={(e) => setAntwort(e.target.value)} />
          <span className="leise">{PATIENTENDATEN_HINWEIS}</span>
        </label>
      ) : (
        <>
          {antwort.trim() && <p><span className="leise">Deine Antwort: </span><span className="mehrzeilig">{antwort}</span></p>}
          <fieldset className="stapel" data-testid="antwort" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="leise">Erwartungshorizont – hake ab, was du genannt hast:</legend>
            {punkte.map((pkt, j) => (
              <label key={j} className="schalter">
                <input type="checkbox" checked={genannt.includes(j)}
                       onChange={() => setGenannt((g) => (g.includes(j) ? g.filter((x) => x !== j) : [...g, j]))} />
                {pkt}
              </label>
            ))}
            <p className="leise" data-testid="fall-anteil" style={{ margin: 0 }}>{genannt.length} von {punkte.length} genannt</p>
          </fieldset>
        </>
      )}
    </>
  );
}
