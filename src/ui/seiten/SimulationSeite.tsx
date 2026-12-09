import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../db/db';
import type { Aufnahme, Karte, Simulation, SimulationsFrage } from '../../db/typen';
import {
  MUENDLICHE_SP, PATIENTENDATEN_HINWEIS, SIMULATION_MIN, speichereAufnahme, speichereSimulation, waehleFaelle, werteSimulationAus,
} from '../../domain/fall';
import { kiBereit } from '../../domain/ki';
import { kiPrueferBewertung, kiRueckfrage } from '../../domain/kipruefer';
import { schwerpunkt } from '../../domain/schwerpunkte';
import { restMs, uhrText } from '../../domain/timer';
import { link, navigiere } from '../../router';
import { useKi } from '../komponenten/Ki';
import { spText } from '../komponenten/SpWahl';
import { useBildschirmAn, useJetzt } from '../zeit';

// Mündliche Prüfungssimulation (Phase 3, M19): Fälle mit Timer beantworten (frei sprechen, tippen oder diktieren),
// danach ohne Zeitdruck die genannten Erwartungspunkte abhaken. Aufnahmen bleiben auf dem Gerät.

const prozent = (a: number) => `${Math.round(a * 100)} %`;
/** vergangene Zeit, abgerundet auf Sekunden (uhrText rundet für Restzeiten auf) */
const dauer = (ms: number) => uhrText(Math.floor(ms / 1000) * 1000);

interface Schritt { karte: Karte; leitfrage: number }

interface Antwort {
  text: string;
  zeitMs: number;
  rueckfrage?: string;
  rueckantwort?: string;
  /** KI-Vorschlag der genannten Punkte (wird beim Abhaken vorausgewählt) */
  kiGenannt?: number[];
  kiFehler?: string;
}

interface Lauf {
  id: string;
  faelle: Karte[];
  schritte: Schritt[];
  sp: number[];
  dauerMin: number;
  startMs: number;
  endeMs: number;
  pruefungId?: string;
  kiPruefer: boolean;
}

const schluessel = (s: Schritt) => `${s.karte.id}#f${s.leitfrage + 1}`;

// ---------- Sprachaufnahme (MediaRecorder, falls vorhanden) ----------

export const kannAufnehmen = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

function useAufnahme(simulationId: string | undefined) {
  const rec = useRef<{ r: MediaRecorder; start: number; bezug: string } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');

  async function starte(bezug: string) {
    if (!simulationId || rec.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const teile: Blob[] = [];
      const start = Date.now();
      r.ondataavailable = (e) => { if (e.data.size) teile.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = r.mimeType || 'audio/webm';
        void new Blob(teile, { type: mime }).arrayBuffer().then((daten) => { if (daten.byteLength) return speichereAufnahme(db, {
          id: crypto.randomUUID(), simulationId, bezug, daten, mime, dauerMs: Date.now() - start, erstelltAm: new Date().toISOString(),
        }); });
      };
      r.start();
      rec.current = { r, start, bezug };
      setLaeuft(true);
      setFehler('');
    } catch {
      setFehler('Aufnahme nicht möglich (Mikrofon nicht erlaubt oder nicht vorhanden).');
    }
  }
  function stoppe() {
    rec.current?.r.stop();
    rec.current = null;
    setLaeuft(false);
  }
  useEffect(() => () => { rec.current?.r.stop(); }, []);
  return { laeuft, fehler, starte, stoppe };
}

// ---------- Seite ----------

export function SimulationSeite({ id, pruefungId }: { id?: string; pruefungId?: string | null }) {
  if (id) return <SimulationAuswertung id={id} />;
  return <SimulationStart pruefungId={pruefungId ?? undefined} />;
}

function SimulationStart({ pruefungId }: { pruefungId?: string }) {
  const ki = useKi();
  const karten = useLiveQuery(() => db.karten.filter((k) => k.typ === 'fall').toArray(), [], undefined);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), [], []);
  const pruefung = useLiveQuery(() => (pruefungId ? db.pruefungen.get(pruefungId) : undefined), [pruefungId]);
  const verlauf = useLiveQuery(() => db.simulationen.where('art').equals('muendlich').reverse().sortBy('beendetAm'), [], []);
  const [sp, setSp] = useState<number[] | null>(null);
  const [anzahl, setAnzahl] = useState(2);
  const [dauer, setDauer] = useState(SIMULATION_MIN.standard);
  const [kiPruefer, setKiPruefer] = useState(false);
  const [lauf, setLauf] = useState<Lauf | null>(null);

  // Vorgabe: SP der Prüfung (nur mündliche SP), sonst alle drei
  useEffect(() => {
    if (sp !== null || (pruefungId && pruefung === undefined)) return;
    const aus = (pruefung?.schwerpunkte ?? []).filter((n) => MUENDLICHE_SP.includes(n));
    setSp(aus.length ? aus : [...MUENDLICHE_SP]);
  }, [pruefung, pruefungId, sp]);

  const verfuegbar = useMemo(() => (karten && sp ? waehleFaelle(karten, lernpfade, sp, 1000, () => 0).length : 0), [karten, lernpfade, sp]);

  if (lauf) return <SimulationLauf lauf={lauf} onAbbruch={() => setLauf(null)} />;

  function starten() {
    const faelle = waehleFaelle(karten ?? [], lernpfade, sp ?? [], anzahl, Math.random);
    if (!faelle.length) return;
    const startMs = Date.now();
    setLauf({
      id: crypto.randomUUID(), faelle, sp: sp ?? [], dauerMin: dauer, startMs, endeMs: startMs + dauer * 60_000, pruefungId,
      schritte: faelle.flatMap((k) => (k.leitfragen ?? []).map((_, i) => ({ karte: k, leitfrage: i }))),
      kiPruefer: kiPruefer && kiBereit(ki),
    });
  }

  return (
    <section className="stapel">
      <h1>Mündliche Prüfung üben</h1>
      <p className="leise">Fallsimulation wie in der staatlichen Prüfung: Fälle lesen, frei antworten, danach die genannten Punkte des
        Erwartungshorizonts abhaken.{pruefung ? ` Für: ${pruefung.titel}.` : ''}</p>
      <p className="hinweis" role="note">{PATIENTENDATEN_HINWEIS}</p>
      <form className="stapel flaeche" onSubmit={(e) => { e.preventDefault(); starten(); }}>
        <fieldset className="feld" data-testid="sim-sp">
          <legend>Kompetenzschwerpunkte</legend>
          {MUENDLICHE_SP.map((n) => (
            <label key={n} className="schalter">
              <input type="checkbox" checked={!!sp?.includes(n)}
                     onChange={(e) => setSp((alt) => (e.target.checked ? [...(alt ?? []), n].sort() : (alt ?? []).filter((x) => x !== n)))} />
              <span><strong>SP {n}</strong> {schwerpunkt(n)?.kurztitel}</span>
            </label>
          ))}
        </fieldset>
        <label className="beschriftung">Anzahl Fälle
          <select value={anzahl} onChange={(e) => setAnzahl(Number(e.target.value))}>
            <option value={2}>2 Fälle</option><option value={3}>3 Fälle</option>
          </select>
        </label>
        <label className="beschriftung">Gesamtzeit
          <select value={dauer} onChange={(e) => setDauer(Number(e.target.value))}>
            {[30, 35, 40, 45].map((m) => <option key={m} value={m}>{m} Minuten</option>)}
          </select>
        </label>
        {kiBereit(ki) && (
          <label className="schalter"><input type="checkbox" checked={kiPruefer} onChange={(e) => setKiPruefer(e.target.checked)} />
            KI-Prüfer: stellt nach jeder Antwort eine Rückfrage und schlägt die genannten Punkte vor</label>
        )}
        <p className="leise" data-testid="sim-verfuegbar">
          {karten === undefined ? '…' : `${verfuegbar} passende Fälle verfügbar${verfuegbar < anzahl && verfuegbar > 0 ? ` – es werden ${verfuegbar} geübt` : ''}.`}
        </p>
        {karten !== undefined && verfuegbar === 0 && (
          <p>Keine angenommenen Fall-Karten für diese Schwerpunkte. <a href={link('karte', 'neu') + '?typ=fall'}>Fall anlegen</a> oder
            ein Kartenpaket mit Fällen importieren (Bibliothek). Vorgeschlagene Fälle zuerst in „Prüfen“ annehmen.</p>
        )}
        <div className="lern-aktionen">
          <button type="submit" className="knopf primaer gross" disabled={!verfuegbar}>Simulation starten</button>
        </div>
      </form>

      {verlauf.length > 0 && (
        <>
          <h2>Bisherige Simulationen</h2>
          <ul className="liste" data-testid="sim-verlauf">
            {verlauf.map((s) => (
              <li key={s.id}><a href={link('simulation', s.id)}>{new Date(s.beendetAm).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</a>
                {' '}<span className="leise">· {spText(s.schwerpunkte)} · {prozent(s.anteil)}</span></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// ---------- Ablauf mit Timer ----------

function SimulationLauf({ lauf, onAbbruch }: { lauf: Lauf; onAbbruch: () => void }) {
  const [phase, setPhase] = useState<'antworten' | 'abhaken'>('antworten');
  const [pos, setPos] = useState(0);
  const [antworten, setAntworten] = useState<Record<string, Antwort>>({});
  const [text, setText] = useState('');
  const [rueck, setRueck] = useState<{ frage?: string; antwort: string; laedt: boolean; fehler?: string } | null>(null);
  const frageStart = useRef(Date.now());
  const zeitBisher = useRef(0);
  const jetzt = useJetzt(phase === 'antworten');
  useBildschirmAn(phase === 'antworten');
  const aufnahme = useAufnahme(lauf.id);
  const rest = restMs(lauf.endeMs, jetzt);
  const schritt = lauf.schritte[pos];
  const nimmtAuf = kannAufnehmen();

  // Zeit um → Antworten beenden (die laufende Frage zählt mit ihrem Stand)
  useEffect(() => {
    if (phase === 'antworten' && rest <= 0) beendeFrage(true);
  }, [rest, phase]);

  function zeitJetzt() {
    return zeitBisher.current + (Date.now() - frageStart.current);
  }

  function beendeFrage(zeitUm = false) {
    if (!schritt) return;
    aufnahme.stoppe();
    const k = schluessel(schritt);
    const neu: Antwort = { ...antworten[k], text: antworten[k]?.text ?? text, zeitMs: zeitJetzt() };
    if (rueck?.frage) { neu.rueckfrage = rueck.frage; neu.rueckantwort = rueck.antwort; }
    const naechste = { ...antworten, [k]: neu };
    setAntworten(naechste);
    // KI-Vorschlag im Hintergrund (Nutzer bestätigt beim Abhaken)
    if (lauf.kiPruefer && rueck?.frage) {
      const s = schritt;
      void kiPrueferBewertung(db, s.karte, s.leitfrage, neu.text, rueck.frage, rueck.antwort, new Date()).then((r) =>
        setAntworten((a) => ({ ...a, [k]: { ...a[k]!, ...(r.ok ? { kiGenannt: r.genannt } : { kiFehler: r.meldung }) } })));
    }
    setText('');
    setRueck(null);
    zeitBisher.current = 0;
    frageStart.current = Date.now();
    if (zeitUm || pos + 1 >= lauf.schritte.length) setPhase('abhaken');
    else setPos(pos + 1);
  }

  async function antwortFertig() {
    if (!schritt) return;
    if (lauf.kiPruefer && !rueck) {
      // Rückfrage holen; die Zeit läuft weiter (gehört zur Frage)
      aufnahme.stoppe();
      setAntworten((a) => ({ ...a, [schluessel(schritt)]: { text, zeitMs: 0 } }));
      setRueck({ antwort: '', laedt: true });
      const r = await kiRueckfrage(db, schritt.karte, schritt.leitfrage, text, new Date());
      if (r.ok) setRueck({ frage: r.frage, antwort: '', laedt: false });
      else setRueck({ antwort: '', laedt: false, fehler: r.meldung });
      return;
    }
    beendeFrage();
  }

  async function abbrechen() {
    if (!confirm('Simulation abbrechen? Antworten und Aufnahmen dieser Simulation werden verworfen.')) return;
    aufnahme.stoppe();
    await db.aufnahmen.where('simulationId').equals(lauf.id).delete();
    onAbbruch();
  }

  if (phase === 'abhaken') return <Abhaken lauf={lauf} antworten={antworten} zeitUm={rest <= 0} />;
  if (!schritt) return null;

  const fallNr = lauf.faelle.indexOf(schritt.karte) + 1;
  const k = schluessel(schritt);
  return (
    <section className="stapel">
      <div className="pdf-leiste" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>Mündliche Prüfung</h1>
        <span className="zahl" role="timer" aria-label="Restzeit" data-testid="sim-restzeit">{uhrText(rest)}</span>
      </div>
      <p className="leise" style={{ margin: 0 }} data-testid="sim-position">
        Fall {fallNr} von {lauf.faelle.length} · Leitfrage {schritt.leitfrage + 1} von {schritt.karte.leitfragen?.length ?? 0}
      </p>
      <article className="flaeche lernkarte">
        <div className="vorne mehrzeilig" data-testid="fall-situation">{schritt.karte.vorne}</div>
        <hr className="trenner" />
        <div className="vorne" data-testid="fall-leitfrage"><strong>{schritt.karte.leitfragen?.[schritt.leitfrage]}</strong></div>
      </article>
      <label className="beschriftung">Deine Antwort (frei sprechen, diktieren oder tippen)
        <textarea rows={5} value={rueck ? antworten[k]?.text ?? '' : text} readOnly={!!rueck} onChange={(e) => setText(e.target.value)} />
        <span className="leise">{PATIENTENDATEN_HINWEIS}</span>
      </label>
      {rueck && (
        <div className="flaeche stapel" data-testid="ki-rueckfrage">
          {rueck.laedt && <p className="leise">Die Prüferin überlegt eine Rückfrage …</p>}
          {rueck.fehler && <p className="fehler" role="alert">{rueck.fehler}</p>}
          {rueck.frage && (
            <>
              <p className="ki-antwort"><span className="leise">Rückfrage (KI): </span><strong>{rueck.frage}</strong></p>
              <label className="beschriftung">Deine Antwort auf die Rückfrage
                <textarea rows={3} value={rueck.antwort} onChange={(e) => setRueck({ ...rueck, antwort: e.target.value })} />
                <span className="leise">{PATIENTENDATEN_HINWEIS}</span>
              </label>
            </>
          )}
        </div>
      )}
      {nimmtAuf && (
        <div className="knopf-reihe">
          {!aufnahme.laeuft
            ? <button type="button" className="knopf" onClick={() => void aufnahme.starte(k)}>Aufnahme starten</button>
            : <button type="button" className="knopf gefahr" onClick={aufnahme.stoppe}>Aufnahme beenden <span aria-hidden="true">●</span></button>}
          <span className="leise">Aufnahmen bleiben nur auf diesem Gerät.</span>
        </div>
      )}
      {aufnahme.fehler && <p className="fehler" role="alert">{aufnahme.fehler}</p>}
      <div className="lern-aktionen knopf-reihe">
        <button type="button" className="knopf" onClick={() => void abbrechen()}>Abbrechen</button>
        <button type="button" className="knopf primaer gross" disabled={rueck?.laedt} onClick={() => void antwortFertig()}>
          {lauf.kiPruefer && !rueck ? 'Antwort fertig' : pos + 1 >= lauf.schritte.length ? 'Fertig – abhaken' : 'Nächste Frage'}
        </button>
      </div>
    </section>
  );
}

// ---------- Abhaken (ohne Zeitdruck) ----------

function Abhaken({ lauf, antworten, zeitUm }: { lauf: Lauf; antworten: Record<string, Antwort>; zeitUm: boolean }) {
  const [genannt, setGenannt] = useState<Record<string, number[]>>({});
  const [gespeichert, setGespeichert] = useState(false);
  // KI-Vorschläge übernehmen, sobald sie da sind (nur solange nicht selbst geändert)
  const [selbst, setSelbst] = useState<Set<string>>(new Set());
  useEffect(() => {
    setGenannt((g) => {
      const n = { ...g };
      for (const [k, a] of Object.entries(antworten)) if (a.kiGenannt && !selbst.has(k)) n[k] = a.kiGenannt;
      return n;
    });
  }, [antworten, selbst]);

  async function speichern() {
    const jetzt = new Date().toISOString();
    const fragen: SimulationsFrage[] = lauf.schritte.map((s) => {
      const k = schluessel(s), a = antworten[k];
      return {
        karteId: s.karte.id, leitfrage: s.leitfrage + 1, genannt: [...(genannt[k] ?? [])].sort((x, y) => x - y),
        erwartungen: s.karte.erwartung?.[s.leitfrage]?.length ?? 0, zeitMs: a?.zeitMs ?? 0,
        ...(a?.text.trim() ? { antwort: a.text.trim() } : {}),
      };
    });
    const lernpfade = await db.lernpfade.toArray();
    const auswertung = werteSimulationAus(lauf.faelle, fragen, lernpfade);
    const sim: Simulation = {
      id: lauf.id, art: 'muendlich', titel: 'Mündliche Simulation', begonnenAm: new Date(lauf.startMs).toISOString(), beendetAm: jetzt,
      dauerMin: lauf.dauerMin, schwerpunkte: lauf.sp, fragen, anteil: auswertung.anteil, geaendertAm: jetzt,
      ...(lauf.pruefungId ? { pruefungId: lauf.pruefungId } : {}),
    };
    await speichereSimulation(db, sim, auswertung);
    setGespeichert(true);
    navigiere(link('simulation', sim.id));
  }

  return (
    <section className="stapel">
      <h1>Genannte Punkte abhaken</h1>
      {zeitUm && <p className="hinweis" role="status">Die Zeit ist um.</p>}
      <p className="leise">Hake je Leitfrage ab, was du genannt hast. Das zählt nicht mehr zur Prüfungszeit.</p>
      {lauf.faelle.map((karte, fi) => (
        <div key={karte.id} className="flaeche stapel" data-testid="sim-fall">
          <h2 style={{ margin: 0 }}>Fall {fi + 1}</h2>
          <p className="mehrzeilig" style={{ margin: 0 }}>{karte.vorne}</p>
          {(karte.leitfragen ?? []).map((l, i) => {
            const k = `${karte.id}#f${i + 1}`, a = antworten[k], g = genannt[k] ?? [];
            const punkte = karte.erwartung?.[i] ?? [];
            return (
              <fieldset key={k} className="feld stapel" data-testid="sim-leitfrage">
                <legend><strong>{l}</strong></legend>
                {a?.text.trim() ? <p className="mehrzeilig" style={{ margin: 0 }}><span className="leise">Deine Antwort: </span>{a.text}</p>
                  : <p className="leise" style={{ margin: 0 }}>{a ? 'Keine schriftliche Antwort.' : 'Nicht mehr beantwortet.'}</p>}
                {a?.rueckfrage && <p style={{ margin: 0 }}><span className="leise">Rückfrage: </span>{a.rueckfrage}<br />
                  <span className="leise">Deine Antwort: </span>{a.rueckantwort || '–'}</p>}
                {a?.kiGenannt && <p className="leise" style={{ margin: 0 }} data-testid="ki-vorschlag">KI-Vorschlag übernommen – bitte prüfen.</p>}
                {a?.kiFehler && <p className="fehler" style={{ margin: 0 }}>{a.kiFehler}</p>}
                {punkte.map((p, j) => (
                  <label key={j} className="schalter">
                    <input type="checkbox" checked={g.includes(j)} onChange={() => {
                      setSelbst((s) => new Set(s).add(k));
                      setGenannt((alt) => ({ ...alt, [k]: g.includes(j) ? g.filter((x) => x !== j) : [...g, j] }));
                    }} />{p}
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>
      ))}
      <div className="lern-aktionen">
        <button type="button" className="knopf primaer gross" disabled={gespeichert} onClick={() => void speichern()}>Auswerten</button>
      </div>
    </section>
  );
}

// ---------- Auswertung ----------

function AufnahmeAbspielen({ a }: { a: Aufnahme }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([a.daten], { type: a.mime })), [a]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <audio controls src={url} aria-label="Aufnahme abspielen" />;
}

function SimulationAuswertung({ id }: { id: string }) {
  const sim = useLiveQuery(async () => (await db.simulationen.get(id)) ?? null, [id]);
  const karten = useLiveQuery(async () => (sim ? (await db.karten.bulkGet([...new Set(sim.fragen.map((f) => f.karteId))])).filter((k): k is Karte => !!k) : []), [sim], []);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), [], []);
  const aufnahmen = useLiveQuery(() => db.aufnahmen.where('simulationId').equals(id).sortBy('erstelltAm'), [id], []);
  if (sim === undefined) return <section><h1>Auswertung</h1></section>;
  if (sim === null) return <section><h1>Auswertung</h1><p className="leise">Simulation nicht gefunden.</p></section>;
  const a = werteSimulationAus(karten, sim.fragen, lernpfade);
  const zeitJeFrage = (karteId: string, nr: number) => sim.fragen.find((f) => f.karteId === karteId && f.leitfrage === nr)?.zeitMs ?? 0;
  const gesamtZeit = sim.fragen.reduce((s, f) => s + f.zeitMs, 0);

  return (
    <section className="stapel">
      <h1>Auswertung: Mündliche Simulation</h1>
      <p className="leise">{new Date(sim.beendetAm).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} · {spText(sim.schwerpunkte)}
        {' '}· Antwortzeit {dauer(gesamtZeit)} von {sim.dauerMin}:00</p>
      <div className="flaeche mitte">
        <p className="zahl" data-testid="sim-anteil" style={{ margin: 0 }}>{prozent(sim.anteil)}</p>
        <p className="leise" style={{ margin: 0 }}>der Erwartungspunkte genannt</p>
      </div>
      {a.jeSp.length > 0 && (
        <table className="tabelle" data-testid="sim-je-sp">
          <caption className="leise">Je Kompetenzschwerpunkt</caption>
          <thead><tr><th scope="col">SP</th><th scope="col">genannt</th><th scope="col">Anteil</th></tr></thead>
          <tbody>{a.jeSp.map((s) => (
            <tr key={s.sp}><th scope="row">SP {s.sp} {schwerpunkt(s.sp)?.kurztitel}</th><td>{s.genannt} / {s.erwartungen}</td><td>{prozent(s.anteil)}</td></tr>
          ))}</tbody>
        </table>
      )}
      {a.faelle.map((f, i) => {
        const karte = karten.find((k) => k.id === f.karteId);
        return (
          <div key={f.karteId} className="flaeche stapel" data-testid="sim-fall-ergebnis">
            <h2 style={{ margin: 0 }}>Fall {i + 1}: {prozent(f.anteil)} <span className="leise">({f.genannt} / {f.erwartungen})</span></h2>
            <p className="leise" style={{ margin: 0 }}>{f.titel}</p>
            {f.anteil < 0.5 && <p className="marke" style={{ alignSelf: 'flex-start' }}>als Schwäche markiert</p>}
            <ul className="liste">
              {(karte?.leitfragen ?? []).map((l, j) => (
                <li key={j}>{l} <span className="leise">· {dauer(zeitJeFrage(f.karteId, j + 1))}</span></li>
              ))}
            </ul>
            {f.fehlend.length > 0 ? (
              <div data-testid="sim-fehlend">
                <strong>Fehlende Punkte</strong>
                {f.fehlend.map((x) => (
                  <div key={x.leitfrage}><span className="leise">{x.leitfrage}</span>
                    <ul>{x.punkte.map((p) => <li key={p}>{p}</li>)}</ul></div>
                ))}
              </div>
            ) : <p>Alle Punkte genannt.</p>}
          </div>
        );
      })}
      {aufnahmen.length > 0 && (
        <div className="flaeche stapel" data-testid="sim-aufnahmen">
          <h2 style={{ margin: 0 }}>Aufnahmen (nur auf diesem Gerät)</h2>
          <p className="leise" style={{ margin: 0 }}>Werden nach 30 Tagen automatisch gelöscht und nie exportiert.</p>
          {aufnahmen.map((x) => (
            <div key={x.id} className="knopf-reihe">
              <AufnahmeAbspielen a={x} />
              <span className="leise">{x.bezug.replace(/^.*#f/, 'Leitfrage ')} · {dauer(x.dauerMs)}</span>
              <button type="button" className="knopf" onClick={() => void db.aufnahmen.delete(x.id)}>Löschen</button>
            </div>
          ))}
          <button type="button" className="knopf gefahr" onClick={() => void db.aufnahmen.where('simulationId').equals(id).delete()}>Alle Aufnahmen löschen</button>
        </div>
      )}
      <div className="knopf-reihe lern-aktionen">
        <a className="knopf" href={link('simulation')}>Neue Simulation</a>
        <a className="knopf primaer" href={link('lernpfad')}>Schwächen üben</a>
      </div>
    </section>
  );
}
