import { useEffect, useRef, useState } from 'react';
import { db } from '../../db/db';
import type { Karte } from '../../db/typen';
import { bearbeiten, type KartenAenderung } from '../../domain/pruefen';
import { TYP_NAME } from './KartenVorschau';
import { PATIENTENDATEN_HINWEIS } from '../../domain/fall';

const zeilen = (t: string) => t.split('\n').map((z) => z.trim()).filter(Boolean);

export function BearbeitenDialog({ karte, onFertig }: { karte: Karte; onFertig: () => void }) {
  const [vorne, setVorne] = useState(karte.vorne);
  const [hinten, setHinten] = useState(karte.hinten ?? '');
  const [hinweis, setHinweis] = useState(karte.hinweis ?? '');
  const [seiten, setSeiten] = useState(karte.quelle.seiten.join(', '));
  const [optionen, setOptionen] = useState((karte.optionen ?? []).join('\n'));
  const [richtig, setRichtig] = useState<number[]>(karte.richtig ?? []);
  const [elemente, setElemente] = useState((karte.elemente ?? []).join('\n'));
  const [paare, setPaare] = useState((karte.paare ?? []).map((p) => `${p.element} = ${p.gruppe}`).join('\n'));
  const [fall, setFall] = useState((karte.leitfragen ?? []).map((l, i) => ({ frage: l, erwartung: (karte.erwartung?.[i] ?? []).join('\n') })));
  const [fehler, setFehler] = useState<string[]>([]);
  const erstes = useRef<HTMLTextAreaElement>(null);
  useEffect(() => erstes.current?.focus(), []);

  async function speichern() {
    const a: KartenAenderung = {
      vorne: vorne.trim(), hinten, hinweis,
      quelle: { ...karte.quelle, seiten: seiten.split(/[,\s]+/).filter(Boolean).map(Number) },
    };
    if (karte.typ === 'mc') { const o = zeilen(optionen); a.optionen = o; a.richtig = richtig.filter((r) => r < o.length).sort((x, y) => x - y); }
    if (karte.typ === 'reihenfolge') a.elemente = zeilen(elemente);
    if (karte.typ === 'zuordnung') {
      a.paare = zeilen(paare).map((z) => { const [e = '', g = ''] = z.split('='); return { element: e.trim(), gruppe: g.trim() }; });
    }
    if (karte.typ === 'fall') { a.leitfragen = fall.map((x) => x.frage.trim()); a.erwartung = fall.map((x) => zeilen(x.erwartung)); }
    const f = await bearbeiten(db, karte.id, a);
    if (f.length) setFehler(f); else onFertig();
  }

  const optionsListe = zeilen(optionen);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="bearbeiten-titel"
         onKeyDown={(e) => { if (e.key === 'Escape') onFertig(); }}>
      <div className="overlay-inhalt">
        <form className="stapel" style={{ maxWidth: 720, margin: '0 auto' }} onSubmit={(e) => { e.preventDefault(); void speichern(); }}>
          <h1 id="bearbeiten-titel">Karte bearbeiten <span className="leise">({TYP_NAME[karte.typ]})</span></h1>
          <p className="hinweis" role="note"><strong>Keine Patientendaten eintragen.</strong></p>
          <label className="beschriftung">{karte.typ === 'cloze' ? 'Lückentext (Lücken als {{c1::Antwort}})' : karte.typ === 'fall' ? 'Situation (fiktiver Fall)' : 'Vorderseite / Frage'}
            <textarea ref={erstes} value={vorne} onChange={(e) => setVorne(e.target.value)} />
            {karte.typ === 'fall' && <span className="leise">{PATIENTENDATEN_HINWEIS}</span>}
          </label>
          {karte.typ === 'fall' && fall.map((x, i) => (
            <fieldset key={i} className="feld stapel">
              <legend>Leitfrage {i + 1}</legend>
              <label className="beschriftung">Frage
                <input type="text" value={x.frage} onChange={(e) => setFall((f) => f.map((y, j) => (j === i ? { ...y, frage: e.target.value } : y)))} />
              </label>
              <label className="beschriftung">Erwartungshorizont (ein Punkt pro Zeile)
                <textarea value={x.erwartung} onChange={(e) => setFall((f) => f.map((y, j) => (j === i ? { ...y, erwartung: e.target.value } : y)))} />
                <span className="leise">{PATIENTENDATEN_HINWEIS}</span>
              </label>
            </fieldset>
          ))}
          {karte.typ === 'mc' && (
            <>
              <label className="beschriftung">Antwortmöglichkeiten (eine pro Zeile)
                <textarea value={optionen} onChange={(e) => setOptionen(e.target.value)} />
              </label>
              <fieldset className="feld"><legend>Richtig ist</legend>
                {optionsListe.map((o, i) => (
                  <label key={i} className="schalter">
                    <input type="checkbox" checked={richtig.includes(i)}
                           onChange={(e) => setRichtig((r) => e.target.checked ? [...r, i] : r.filter((x) => x !== i))} />{o}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {karte.typ === 'reihenfolge' && (
            <label className="beschriftung">Elemente in richtiger Reihenfolge (eins pro Zeile)
              <textarea value={elemente} onChange={(e) => setElemente(e.target.value)} />
            </label>
          )}
          {karte.typ === 'zuordnung' && (
            <label className="beschriftung">Paare (eine Zeile je „Element = Gruppe“)
              <textarea value={paare} onChange={(e) => setPaare(e.target.value)} />
            </label>
          )}
          {(karte.typ === 'basic' || karte.typ === 'cloze') && (
            <label className="beschriftung">{karte.typ === 'basic' ? 'Rückseite / Antwort' : 'Zusatz auf der Rückseite (optional)'}
              <textarea value={hinten} onChange={(e) => setHinten(e.target.value)} />
            </label>
          )}
          <label className="beschriftung">Hinweis (optional)
            <input type="text" value={hinweis} onChange={(e) => setHinweis(e.target.value)} />
          </label>
          <label className="beschriftung">Folie(n) in der Unterlage
            <input type="text" inputMode="numeric" value={seiten} onChange={(e) => setSeiten(e.target.value)} />
          </label>
          {fehler.length > 0 && <ul className="fehler" role="alert">{fehler.map((f) => <li key={f}>{f}</li>)}</ul>}
          <div className="knopf-reihe">
            <button type="button" className="knopf" onClick={onFertig}>Abbrechen</button>
            <button type="submit" className="knopf primaer">Speichern</button>
          </div>
        </form>
      </div>
    </div>
  );
}
