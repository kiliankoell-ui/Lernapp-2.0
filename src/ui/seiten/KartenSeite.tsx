import { useLiveQuery } from 'dexie-react-hooks';
import { useDeferredValue, useMemo, useState } from 'react';
import { db } from '../../db/db';
import type { Herkunft, Karte, Kartentyp, Status } from '../../db/typen';
import { clozeKlartext } from '../../domain/cloze';
import { filtereKarten, karteSuchtext, stationAendern, zurueckInWarteschlange, type KartenFilter } from '../../domain/karten';
import { verwerfen } from '../../domain/pruefen';
import { link } from '../../router';
import { TYP_NAME } from '../komponenten/KartenVorschau';
import { stationsTeile, StationsWahl } from '../komponenten/StationsWahl';
import { TeilenBereich } from '../komponenten/TeilenBereich';

const SEITE = 50;
const STATUS_NAME: Record<Status, string> = { vorgeschlagen: 'vorgeschlagen', geprueft: 'angenommen', verworfen: 'verworfen', gemeldet: 'gemeldet' };
const HERKUNFT_NAME: Record<Herkunft, string> = { kartenpaket: 'Kartenpaket', regel: 'Regel', hand: 'von Hand', ki: 'KI' };

export function KartenSeite() {
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const lernpfade = useLiveQuery(() => db.lernpfade.filter((lp) => !lp.zusammengelegtIn).toArray(), [], []);
  const [filter, setFilter] = useState<KartenFilter>({});
  const [suche, setSuche] = useState('');
  const verzoegert = useDeferredValue(suche);
  const [anzahl, setAnzahl] = useState(SEITE);
  const [auswahl, setAuswahl] = useState<Set<string>>(new Set());
  const [zielStation, setZielStation] = useState('');
  const [meldung, setMeldung] = useState('');
  // Teilen (M21): ausgewählte Karten oder ein ganzer Lernpfad
  const [teilen, setTeilen] = useState<{ ids: string[]; titel: string } | null>(null);
  const [teilPfad, setTeilPfad] = useState('');

  // Suchtext je Karte einmal berechnen (flüssig auch bei 5.000 Karten)
  const suchtexte = useMemo(() => new Map((karten ?? []).map((k) => [k.id, karteSuchtext(k)])), [karten]);
  const treffer = useMemo(
    () => (karten ? filtereKarten(karten, { ...filter, suche: verzoegert }, (k) => suchtexte.get(k.id) ?? '') : []),
    [karten, filter, verzoegert, suchtexte],
  );
  const stationName = useMemo(() => {
    const m = new Map<string, string>();
    for (const lp of lernpfade) for (const s of lp.stationen) m.set(`${lp.id}/${s.id}`, `${lp.titel} › ${s.titel}`);
    return m;
  }, [lernpfade]);

  if (!karten) return <section><h1>Karten</h1></section>;
  const ziel = zielStation || `${lernpfade[0]?.id ?? 'eigene'}/${lernpfade[0]?.stationen[0]?.id ?? 'allgemein'}`;
  const sichtbar = treffer.slice(0, anzahl);
  const gewaehlt = [...auswahl].filter((id) => treffer.some((k) => k.id === id));
  const setze = (teil: Partial<KartenFilter>) => { setFilter((f) => ({ ...f, ...teil })); setAnzahl(SEITE); };

  function umschalten(k: Karte) {
    setAuswahl((a) => { const n = new Set(a); if (n.has(k.id)) n.delete(k.id); else n.add(k.id); return n; });
  }

  async function sammel(aktion: 'station' | 'verwerfen' | 'zurueck') {
    if (!gewaehlt.length) return;
    const jetzt = new Date();
    if (aktion === 'station') {
      const { lernpfadId, stationId } = stationsTeile(ziel);
      await stationAendern(db, gewaehlt, lernpfadId, stationId, jetzt);
      setMeldung(`${gewaehlt.length} Karten verschoben.`);
    } else if (aktion === 'verwerfen') {
      await verwerfen(db, gewaehlt, jetzt);
      setMeldung(`${gewaehlt.length} Karten verworfen.`);
    } else {
      await zurueckInWarteschlange(db, gewaehlt, jetzt);
      setMeldung(`${gewaehlt.length} Karten zurück in der Prüf-Warteschlange.`);
    }
    setAuswahl(new Set());
  }

  return (
    <section className="stapel">
      <div className="pdf-leiste" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>Karten</h1>
        <a className="knopf primaer" href={link('karte', 'neu')}>Neue Karte</a>
      </div>

      <label className="beschriftung">Im Kartentext suchen
        <input type="search" value={suche} onChange={(e) => { setSuche(e.target.value); setAnzahl(SEITE); }} placeholder="z. B. oesophagus" />
      </label>
      <div className="filter-raster">
        <label className="beschriftung">Station
          <select value={filter.station ?? ''} onChange={(e) => setze({ station: e.target.value || undefined })}>
            <option value="">alle</option>
            {lernpfade.map((lp) => (
              <optgroup key={lp.id} label={lp.titel}>
                {lp.stationen.map((s) => <option key={s.id} value={`${lp.id}/${s.id}`}>{s.titel}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="beschriftung">Typ
          <select value={filter.typ ?? ''} onChange={(e) => setze({ typ: (e.target.value || undefined) as Kartentyp | undefined })}>
            <option value="">alle</option>
            {(Object.keys(TYP_NAME) as Kartentyp[]).map((t) => <option key={t} value={t}>{TYP_NAME[t]}</option>)}
          </select>
        </label>
        <label className="beschriftung">Status
          <select value={filter.status ?? ''} onChange={(e) => setze({ status: (e.target.value || undefined) as Status | undefined })}>
            <option value="">alle</option>
            {(Object.keys(STATUS_NAME) as Status[]).map((s) => <option key={s} value={s}>{STATUS_NAME[s]}</option>)}
          </select>
        </label>
        <label className="beschriftung">Herkunft
          <select value={filter.herkunft ?? ''} onChange={(e) => setze({ herkunft: (e.target.value || undefined) as Herkunft | undefined })}>
            <option value="">alle</option>
            {(Object.keys(HERKUNFT_NAME) as Herkunft[]).map((h) => <option key={h} value={h}>{HERKUNFT_NAME[h]}</option>)}
          </select>
        </label>
      </div>
      <div className="knopf-reihe">
        <label className="schalter"><input type="checkbox" checked={!!filter.konflikt} onChange={(e) => setze({ konflikt: e.target.checked || undefined })} />hat Widerspruch</label>
        <label className="schalter"><input type="checkbox" checked={!!filter.schwaeche} onChange={(e) => setze({ schwaeche: e.target.checked || undefined })} />Schwäche</label>
      </div>

      <div className="pdf-leiste" style={{ justifyContent: 'space-between' }}>
        <span className="leise" data-testid="treffer-anzahl" aria-live="polite">{treffer.length} von {karten.length} Karten</span>
        {treffer.length > 0 && (
          <button className="knopf" onClick={() => setAuswahl(gewaehlt.length === treffer.length ? new Set() : new Set(treffer.map((k) => k.id)))}>
            {gewaehlt.length === treffer.length ? 'Auswahl aufheben' : `Alle ${treffer.length} auswählen`}
          </button>
        )}
      </div>

      <ul className="liste gruppiert" data-testid="kartenliste">
        {sichtbar.map((k) => (
          <li key={k.id} data-testid="browser-karte" className="karten-zeile">
            <input type="checkbox" checked={auswahl.has(k.id)} onChange={() => umschalten(k)} aria-label={`Auswählen: ${k.vorne.slice(0, 60)}`} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div>{k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne}</div>
              <div className="leise" style={{ fontSize: '0.85rem' }}>
                <span className="marke">{TYP_NAME[k.typ]}</span> <span className="marke">{STATUS_NAME[k.status]}</span>{' '}
                <span className="marke">{HERKUNFT_NAME[k.herkunft]}</span> {k.konfliktIds?.length ? <span className="marke">Widerspruch</span> : null}{' '}
                {k.schwaeche ? <span className="marke">Schwäche</span> : null} {stationName.get(`${k.lernpfadId}/${k.stationId}`) ?? k.stationId}
              </div>
            </div>
            <a className="knopf" href={k.typ === 'bildverdecken' ? link('bildkarte', k.id) : link('karte', k.id)} aria-label={`Bearbeiten: ${k.vorne.slice(0, 60)}`}>Bearbeiten</a>
          </li>
        ))}
      </ul>
      {treffer.length > anzahl && <button className="knopf" onClick={() => setAnzahl((n) => n + SEITE)}>Weitere {Math.min(SEITE, treffer.length - anzahl)} anzeigen</button>}

      {gewaehlt.length > 0 && (
        <div className="flaeche stapel lern-aktionen" data-testid="sammelaktionen">
          <strong>{gewaehlt.length} ausgewählt</strong>
          <StationsWahl wert={ziel} onWert={setZielStation} label="Ziel-Station" />
          <div className="knopf-reihe">
            <button className="knopf" onClick={() => void sammel('station')}>Station ändern</button>
            <button className="knopf" onClick={() => void sammel('zurueck')}>Zurück in Warteschlange</button>
            <button className="knopf gefahr" onClick={() => void sammel('verwerfen')}>Verwerfen</button>
            <button className="knopf" onClick={() => setTeilen({ ids: gewaehlt, titel: 'Meine Karten' })}>Als Kartenpaket teilen</button>
          </div>
        </div>
      )}
      <details className="flaeche" data-testid="lernpfad-teilen">
        <summary>Ganzen Lernpfad teilen</summary>
        <div className="stapel" style={{ marginTop: '0.5rem' }}>
          <label className="beschriftung">Lernpfad
            <select value={teilPfad} onChange={(e) => setTeilPfad(e.target.value)}>
              <option value="">bitte wählen</option>
              {lernpfade.map((lp) => <option key={lp.id} value={lp.id}>{lp.titel}</option>)}
            </select>
          </label>
          <button className="knopf" disabled={!teilPfad} onClick={() => {
            const lp = lernpfade.find((x) => x.id === teilPfad);
            if (lp) setTeilen({ ids: karten.filter((k) => k.lernpfadId === lp.id && k.status !== 'verworfen').map((k) => k.id), titel: lp.titel });
          }}>Lernpfad als Kartenpaket teilen</button>
        </div>
      </details>
      {teilen && <TeilenBereich karteIds={teilen.ids} titelVorschlag={teilen.titel} onSchliessen={() => setTeilen(null)} />}
      {meldung && <p className="erfolg" role="status">{meldung}</p>}
    </section>
  );
}
