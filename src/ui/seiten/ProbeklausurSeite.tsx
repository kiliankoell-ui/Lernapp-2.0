import { useLiveQuery } from 'dexie-react-hooks';
import { KartenBild, zeigtBild } from '../komponenten/KartenBild';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db, ladeEinstellungen } from '../../db/db';
import type { Karte, Kartentyp, Lernpfad, Probeklausur } from '../../db/typen';
import { mische } from '../../domain/lernen';
import {
  bewerteAntwort, klausurCloze, KLAUSUR_TYPEN, speichereProbeklausur, standardZeitlimit, STANDARD_ANZAHL, stationsErgebnisse, waehleFragen,
  werteAus, type Antwort, type Ergebnis,
} from '../../domain/probeklausur';
import { alleStationen, mitSpStoff } from '../../domain/pruefungen';
import { link, navigiere } from '../../router';
import { MINI_KLAUSUR } from '../../domain/pruefungsmodus';
import { useFsrsZustaende } from '../daten';
import { TYP_NAME } from '../komponenten/KartenVorschau';
import { AntwortBewerten } from '../komponenten/Ki';
import { restMs, uhrText } from '../../domain/timer';
import { useBildschirmAn, useJetzt } from '../zeit';

const ERGEBNIS_TEXT: Record<Ergebnis, string> = { richtig: 'richtig', teilweise: 'teilweise', falsch: 'falsch' };

function stationsTitel(lernpfade: Lernpfad[], key: string): string {
  for (const lp of lernpfade) for (const s of lp.stationen) if (`${lp.id}/${s.id}` === key) return `${lp.titel} › ${s.titel}`;
  return key;
}

const uhr = uhrText;

// ---------- Fragen (ohne Quelle, ohne Hilfen; Antwort liegt außerhalb, damit Springen nichts verliert) ----------

interface FrageProps { karte: Karte; antwort?: Antwort; mischung: number[]; onAntwort: (a: Antwort) => void }

function KlausurFrage({ karte, antwort, mischung, onAntwort }: FrageProps) {
  if (karte.typ === 'basic') {
    return (
      <>
        <div className="vorne">{karte.vorne}</div>
        <label className="beschriftung">Deine Antwort (wird nach der Abgabe mit der Musterantwort verglichen)
          <textarea value={antwort?.typ === 'basic' ? antwort.text : ''} onChange={(e) => onAntwort({ typ: 'basic', text: e.target.value })} />
        </label>
      </>
    );
  }
  if (karte.typ === 'cloze') {
    const luecken = antwort?.typ === 'cloze' ? antwort.luecken : {};
    let n = -1;
    return (
      <div className="vorne" style={{ lineHeight: 2.4 }}>
        {klausurCloze(karte.vorne).map((t, i) => {
          if (t.art === 'text') return <Fragment key={i}>{t.text}</Fragment>;
          const nr = ++n;
          return (
            <input key={i} type="text" className="luecke-eingabe" aria-label={`Lücke ${nr + 1}`} placeholder={t.tipp ?? '…'}
                   value={luecken[nr] ?? ''} onChange={(e) => onAntwort({ typ: 'cloze', luecken: { ...luecken, [nr]: e.target.value } })} />
          );
        })}
      </div>
    );
  }
  if (karte.typ === 'mc') {
    const gewaehlt = antwort?.typ === 'mc' ? antwort.gewaehlt : [];
    const mehrfach = (karte.richtig?.length ?? 0) > 1;
    return (
      <>
        <div className="vorne">{karte.vorne}</div>
        <p className="leise">{mehrfach ? 'Mehrere Antworten sind richtig.' : 'Eine Antwort ist richtig.'}</p>
        <div className="antwort-optionen" role="group" aria-label="Antwortmöglichkeiten">
          {karte.optionen?.map((o, i) => {
            const gew = gewaehlt.includes(i);
            return (
              <button key={i} type="button" className={'knopf option' + (gew ? ' gewaehlt' : '')} aria-pressed={gew}
                      onClick={() => onAntwort({ typ: 'mc', gewaehlt: gew ? gewaehlt.filter((x) => x !== i) : mehrfach ? [...gewaehlt, i] : [i] })}>{o}</button>
            );
          })}
        </div>
      </>
    );
  }
  if (karte.typ === 'reihenfolge') {
    const el = karte.elemente ?? [];
    const folge = antwort?.typ === 'reihenfolge' ? antwort.folge : [];
    const rest = mischung.filter((i) => !folge.includes(i));
    return (
      <>
        <div className="vorne">{karte.vorne}</div>
        <ol className="stapel" aria-label="Deine Reihenfolge" style={{ paddingLeft: '1.5rem' }}>
          {folge.map((i) => (
            <li key={i}><button type="button" className="knopf option gewaehlt" aria-label={`${el[i]} entfernen`}
                                onClick={() => onAntwort({ typ: 'reihenfolge', folge: folge.filter((x) => x !== i) })}>{el[i]}</button></li>
          ))}
        </ol>
        {rest.length > 0 && (
          <div className="antwort-optionen" role="group" aria-label="Noch einzuordnen">
            {rest.map((i) => <button key={i} type="button" className="knopf option" onClick={() => onAntwort({ typ: 'reihenfolge', folge: [...folge, i] })}>{el[i]}</button>)}
          </div>
        )}
      </>
    );
  }
  if (karte.typ === 'zuordnung') {
    const paare = karte.paare ?? [];
    const gruppen = [...new Set(paare.map((p) => p.gruppe))];
    const g = antwort?.typ === 'zuordnung' ? antwort.gruppen : {};
    return (
      <>
        <div className="vorne">{karte.vorne}</div>
        <ul className="liste">
          {mischung.map((i) => (
            <li key={i} className="stapel">
              <strong>{paare[i]!.element}</strong>
              <div className="knopf-reihe" role="group" aria-label={`Gruppe für ${paare[i]!.element}`}>
                {gruppen.map((gr) => (
                  <button key={gr} type="button" className={'knopf' + (g[i] === gr ? ' gewaehlt' : '')} aria-pressed={g[i] === gr}
                          onClick={() => onAntwort({ typ: 'zuordnung', gruppen: { ...g, [i]: gr } })}>{gr}</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return null;
}

const beantwortet = (a?: Antwort) => {
  if (!a) return false;
  switch (a.typ) {
    case 'basic': return a.text.trim() !== '';
    case 'cloze': return Object.values(a.luecken).some((x) => x.trim());
    case 'mc': return a.gewaehlt.length > 0;
    case 'reihenfolge': return a.folge.length > 0;
    case 'zuordnung': return Object.keys(a.gruppen).length > 0;
  }
};

function Musterantwort({ karte }: { karte: Karte }) {
  if (karte.typ === 'basic') return <div className="antwort">{karte.hinten}</div>;
  if (karte.typ === 'cloze') return <div>{klausurCloze(karte.vorne).map((t, i) => (t.art === 'text' ? <Fragment key={i}>{t.text}</Fragment> : <strong key={i}>{t.antwort}</strong>))}</div>;
  if (karte.typ === 'mc') return <ul>{karte.richtig?.map((i) => <li key={i}>{karte.optionen?.[i]}</li>)}</ul>;
  if (karte.typ === 'reihenfolge') return <ol>{karte.elemente?.map((e, i) => <li key={i}>{e}</li>)}</ol>;
  if (karte.typ === 'zuordnung') return <ul>{karte.paare?.map((p, i) => <li key={i}>{p.element} → {p.gruppe}</li>)}</ul>;
  return null;
}

// ---------- Ablauf ----------

interface Lauf {
  titel: string;
  pruefungId?: string;
  karten: Karte[];
  mischung: number[][];
  antworten: (Antwort | undefined)[];
  markiert: boolean[];
  begonnen: number;
  ende: number;
  zeitlimitMin: number;
}

function Klausur({ lauf, setLauf, onAbgabe }: { lauf: Lauf; setLauf: (l: Lauf) => void; onAbgabe: () => void }) {
  const [nr, setNr] = useState(0);
  const [uebersicht, setUebersicht] = useState(false);
  const abgegeben = useRef(false);
  const abgeben = useCallback(() => { if (!abgegeben.current) { abgegeben.current = true; onAbgabe(); } }, [onAbgabe]);
  // Restzeit ab fester Endzeit (stimmt auch nach dem Hintergrund); Bildschirm bleibt an
  const rest = restMs(lauf.ende, useJetzt());
  useBildschirmAn(true);
  useEffect(() => { if (rest <= 0) abgeben(); }, [rest, abgeben]);

  const karte = lauf.karten[nr]!;
  const n = lauf.karten.length;
  const offen = lauf.antworten.filter((a) => !beantwortet(a)).length;
  const setzeAntwort = (a: Antwort) => setLauf({ ...lauf, antworten: lauf.antworten.map((x, i) => (i === nr ? a : x)) });
  const markieren = () => setLauf({ ...lauf, markiert: lauf.markiert.map((x, i) => (i === nr ? !x : x)) });
  function abgabeFragen() {
    if (confirm(offen ? `${offen} ${offen === 1 ? 'Frage ist' : 'Fragen sind'} unbeantwortet. Trotzdem abgeben?` : 'Klausur abgeben?')) abgeben();
  }

  return (
    <section className="stapel">
      <div className="knopf-reihe" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>{lauf.titel}</h1>
        <span className={'zeit' + (rest < 5 * 60_000 ? ' knapp' : '')} data-testid="restzeit" role="timer" aria-label="Restzeit">⏱ {uhr(rest)}</span>
      </div>
      {uebersicht ? (
        <div className="stapel">
          <h2>Übersicht</h2>
          <p className="leise">{n - offen} von {n} beantwortet · {lauf.markiert.filter(Boolean).length} markiert</p>
          <div className="frage-raster" data-testid="uebersicht">
            {lauf.karten.map((_, i) => (
              <button key={i} type="button" className={'knopf' + (beantwortet(lauf.antworten[i]) ? ' gewaehlt' : '') + (lauf.markiert[i] ? ' markiert' : '')}
                      aria-label={`Frage ${i + 1}${beantwortet(lauf.antworten[i]) ? ', beantwortet' : ', offen'}${lauf.markiert[i] ? ', markiert' : ''}`}
                      onClick={() => { setNr(i); setUebersicht(false); }}>{i + 1}{lauf.markiert[i] ? ' ⚑' : ''}</button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <p className="leise" style={{ margin: 0 }} data-testid="frage-nr">Frage {nr + 1} von {n} · {TYP_NAME[karte.typ]}{lauf.markiert[nr] ? ' · ⚑ markiert' : ''}</p>
          <article className="flaeche lernkarte" data-testid="klausur-frage">
            {zeigtBild(karte, false) && <KartenBild key={`b${nr}`} bildId={karte.bildId} />}
            <KlausurFrage key={nr} karte={karte} antwort={lauf.antworten[nr]} mischung={lauf.mischung[nr]!} onAntwort={setzeAntwort} />
          </article>
        </>
      )}
      <div className="lern-aktionen stapel">
        {!uebersicht && (
          <div className="knopf-reihe">
            <button type="button" className="knopf" disabled={nr === 0} onClick={() => setNr(nr - 1)}>‹ Zurück</button>
            <button type="button" className="knopf" aria-pressed={lauf.markiert[nr]} onClick={markieren}>{lauf.markiert[nr] ? 'Markierung entfernen' : '⚑ Markieren'}</button>
            <button type="button" className="knopf primaer" onClick={() => (nr < n - 1 ? setNr(nr + 1) : setUebersicht(true))}>
              {beantwortet(lauf.antworten[nr]) ? 'Weiter ›' : 'Überspringen ›'}
            </button>
          </div>
        )}
        <div className="knopf-reihe">
          <button type="button" className="knopf" onClick={() => setUebersicht(!uebersicht)}>{uebersicht ? 'Zurück zur Frage' : 'Übersicht'}</button>
          <button type="button" className="knopf" onClick={abgabeFragen}>Abgeben</button>
        </div>
      </div>
    </section>
  );
}

/** Nach der Abgabe: basic-Fragen selbst bewerten. */
function Selbstbewertung({ lauf, ergebnisse, setErgebnisse, onFertig }: {
  lauf: Lauf; ergebnisse: (Ergebnis | null)[]; setErgebnisse: (f: (alt: (Ergebnis | null)[]) => (Ergebnis | null)[]) => void; onFertig: () => void;
}) {
  const offen = ergebnisse.filter((e) => e === null).length;
  return (
    <section className="stapel">
      <h1>Selbstbewertung</h1>
      <p className="leise">Vergleiche deine Antworten mit der Musterantwort.</p>
      <ol className="liste">
        {lauf.karten.map((k, i) => (k.typ !== 'basic' ? null : (
          <li key={i} className="stapel" data-testid="selbstbewertung">
            <strong>{k.vorne}</strong>
            <div><span className="leise">Deine Antwort: </span>{lauf.antworten[i]?.typ === 'basic' && lauf.antworten[i]!.text.trim() ? (lauf.antworten[i] as { text: string }).text : <em className="leise">keine</em>}</div>
            <div><span className="leise">Musterantwort: </span><Musterantwort karte={k} /></div>
            <AntwortBewerten karte={k} antwort={lauf.antworten[i]?.typ === 'basic' ? (lauf.antworten[i] as { text: string }).text : ''}
                             onErgebnis={(b) => setErgebnisse((alt) => alt.map((x, j) => (j === i ? b.ergebnis : x)))} />
            <div className="segment" role="radiogroup" aria-label={`Bewertung Frage ${i + 1}`}>
              {(['richtig', 'teilweise', 'falsch'] as const).map((e) => (
                <label key={e} className={'segment-teil' + (ergebnisse[i] === e ? ' aktiv' : '')}>
                  <input type="radio" name={`selbst-${i}`} checked={ergebnisse[i] === e} onChange={() => setErgebnisse((alt) => alt.map((x, j) => (j === i ? e : x)))} />
                  {ERGEBNIS_TEXT[e]}
                </label>
              ))}
            </div>
          </li>
        )))}
      </ol>
      <div className="lern-aktionen">
        <button type="button" className="knopf primaer gross" disabled={offen > 0} onClick={onFertig}>
          {offen > 0 ? `Noch ${offen} zu bewerten` : 'Auswertung anzeigen'}
        </button>
      </div>
    </section>
  );
}

// ---------- Start ----------

export function ProbeklausurSeite({ id, pruefungId, mini = false }: { id?: string; pruefungId: string | null; mini?: boolean }) {
  if (id) return <ProbeklausurErgebnis id={id} />;
  return <ProbeklausurStart pruefungId={pruefungId} mini={mini} />;
}

function ProbeklausurStart({ pruefungId, mini }: { pruefungId: string | null; mini: boolean }) {
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const pruefung = useLiveQuery(async () => (pruefungId ? (await db.pruefungen.get(pruefungId)) ?? null : null), [pruefungId]);
  const verlauf = useLiveQuery(() => db.probeklausuren.orderBy('abgegebenAm').reverse().toArray(), []);
  const zustaende = useFsrsZustaende();
  const [stationen, setStationen] = useState<string[] | null>(null);
  // Prüfungsmodus: „Mini-Probeklausur“ mit 10 Fragen in 10 Minuten (änderbar)
  const [anzahl, setAnzahl] = useState<number>(mini ? MINI_KLAUSUR.anzahl : STANDARD_ANZAHL);
  const [zeit, setZeit] = useState<number | null>(null);
  const [typen, setTypen] = useState<Kartentyp[]>(KLAUSUR_TYPEN);
  const [lauf, setLauf] = useState<Lauf | null>(null);
  const [ergebnisse, setErgebnisse] = useState<(Ergebnis | null)[] | null>(null);

  useEffect(() => {
    if (stationen === null && pruefung !== undefined && lernpfade) {
      setStationen(pruefung ? mitSpStoff(pruefung, lernpfade).stationIds : lernpfade.flatMap(alleStationen));
      setZeit(mini ? MINI_KLAUSUR.minuten : standardZeitlimit(pruefung?.art));
    }
  }, [pruefung, lernpfade, stationen, mini]);

  const pool = useMemo(() => {
    if (!karten || !stationen) return 0;
    const s = new Set(stationen);
    return karten.filter((k) => k.status === 'geprueft' && typen.includes(k.typ) && s.has(`${k.lernpfadId}/${k.stationId}`)).length;
  }, [karten, stationen, typen]);

  async function auswerten(l: Lauf, erg: (Ergebnis | null)[]) {
    const e = await ladeEinstellungen();
    const pk = werteAus({ titel: l.titel, pruefungId: l.pruefungId, begonnenAm: new Date(l.begonnen), zeitlimitMin: l.zeitlimitMin, karten: l.karten,
      ergebnisse: erg.map((x) => x ?? 'falsch'), markiert: l.markiert, schluessel: e.notenSchluessel }, new Date());
    await speichereProbeklausur(db, pk);
    navigiere(link('probeklausur', pk.id));
  }

  const laufRef = useRef<Lauf | null>(null);
  laufRef.current = lauf;
  const abgabe = useCallback(() => {
    const l = laufRef.current;
    if (!l) return;
    const erg = l.karten.map((k, i) => bewerteAntwort(k, l.antworten[i]));
    if (erg.every((x) => x !== null)) void auswerten(l, erg);
    else setErgebnisse(erg);
  }, []);

  if (lauf && ergebnisse) return <Selbstbewertung lauf={lauf} ergebnisse={ergebnisse} setErgebnisse={(f) => setErgebnisse((alt) => (alt ? f(alt) : alt))} onFertig={() => void auswerten(lauf, ergebnisse)} />;
  if (lauf) return <Klausur lauf={lauf} setLauf={setLauf} onAbgabe={abgabe} />;
  if (!lernpfade || !karten || !zustaende || stationen === null || zeit === null || !verlauf) return <section><h1>Probeklausur</h1></section>;

  function starten() {
    const auswahl = waehleFragen(karten!, zustaende!, { stationKeys: stationen!, anzahl, typen }, new Date());
    if (!auswahl.length) return;
    const jetzt = Date.now();
    setLauf({
      titel: pruefung ? `Probeklausur: ${pruefung.titel}` : 'Probeklausur', pruefungId: pruefung?.id, karten: auswahl,
      mischung: auswahl.map((k) => {
        const n = k.typ === 'reihenfolge' ? (k.elemente?.length ?? 0) : k.typ === 'zuordnung' ? (k.paare?.length ?? 0) : 0;
        let m = mische([...Array(n).keys()]);
        for (let v = 0; v < 10 && k.typ === 'reihenfolge' && n > 1 && m.every((x, i) => x === i); v++) m = mische(m);
        return m;
      }),
      antworten: auswahl.map(() => undefined), markiert: auswahl.map(() => false), begonnen: jetzt, ende: jetzt + zeit! * 60_000, zeitlimitMin: zeit!,
    });
  }

  const gewaehlt = new Set(stationen);
  const schalte = (ids: string[], an: boolean) => setStationen(an ? [...new Set([...stationen, ...ids])] : stationen.filter((s) => !ids.includes(s)));
  const eigenerVerlauf = verlauf.filter((v) => (pruefung ? v.pruefungId === pruefung.id : true));

  return (
    <section className="stapel" style={{ maxWidth: 760 }}>
      <h1>Probeklausur{pruefung ? `: ${pruefung.titel}` : ''}</h1>
      <p className="leise" style={{ margin: 0 }}>Wie in der Prüfung: keine Quelle, keine Hilfen. Fragen überspringen und markieren, am Ende abgeben. Die Ergebnisse zählen nicht als Lernbewertung; falsche Karten landen in „Meine Schwächen“.</p>
      {!pruefung && (
        <fieldset className="feld gruppe" data-testid="klausur-stoff">
          <legend>Stoff</legend>
          {lernpfade.map((lp) => {
            const alle = alleStationen(lp);
            return (
              <div key={lp.id} className="stapel" style={{ gap: '0.25rem' }}>
                <label className="schalter"><input type="checkbox" checked={alle.every((s) => gewaehlt.has(s))} onChange={(e) => schalte(alle, e.target.checked)} /><strong>{lp.titel}</strong></label>
                {lp.stationen.map((s) => {
                  const k = `${lp.id}/${s.id}`;
                  return <label key={k} className="schalter" style={{ paddingLeft: '1.5rem' }}><input type="checkbox" checked={gewaehlt.has(k)} onChange={(e) => schalte([k], e.target.checked)} />{s.titel}</label>;
                })}
              </div>
            );
          })}
        </fieldset>
      )}
      <div className="knopf-reihe">
        <label className="beschriftung" style={{ flex: '1 1 8rem' }}>Anzahl Fragen
          <input type="number" min={1} max={200} value={anzahl} onChange={(e) => setAnzahl(Math.max(1, Number(e.target.value) || 1))} />
        </label>
        <label className="beschriftung" style={{ flex: '1 1 8rem' }}>Zeitlimit (Minuten)
          <input type="number" min={1} max={600} value={zeit} onChange={(e) => setZeit(Math.max(1, Number(e.target.value) || 1))} />
        </label>
      </div>
      <fieldset className="feld gruppe">
        <legend>Kartentypen</legend>
        {KLAUSUR_TYPEN.map((t) => (
          <label key={t} className="schalter">
            <input type="checkbox" checked={typen.includes(t)} onChange={(e) => setTypen(e.target.checked ? [...typen, t] : typen.filter((x) => x !== t))} />{TYP_NAME[t]}
          </label>
        ))}
      </fieldset>
      <p className="leise" data-testid="pool">{pool} passende angenommene Karten{pool < anzahl ? ` – die Klausur hat ${pool} Fragen` : ''}.</p>
      <div className="lern-aktionen">
        <button type="button" className="knopf primaer gross" disabled={pool === 0} onClick={starten}>Probeklausur starten</button>
      </div>
      {eigenerVerlauf.length > 0 && (
        <>
          <h2>Verlauf</h2>
          <ul className="liste gruppiert" data-testid="verlauf">
            {eigenerVerlauf.map((v) => (
              <li key={v.id}><a href={link('probeklausur', v.id)}>{new Date(v.abgegebenAm).toLocaleDateString('de-DE')} · {v.titel} · Note {v.note} ({String(v.prozent).replace('.', ',')} %)</a></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// ---------- Auswertung ----------

function ProbeklausurErgebnis({ id }: { id: string }) {
  const pk = useLiveQuery(async (): Promise<Probeklausur | null> => (await db.probeklausuren.get(id)) ?? null, [id]);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), [], []);
  const karten = useLiveQuery(async () => (pk ? db.karten.bulkGet(pk.fragen.map((f) => f.karteId)) : []), [pk]);
  if (pk === null) return <section><h1>Probeklausur</h1><p className="leise">Nicht gefunden.</p></section>;
  if (!pk || !karten) return <section><h1>Probeklausur</h1></section>;
  const stationen = stationsErgebnisse(pk.fragen);
  const falsch = pk.fragen.map((f, i) => ({ f, k: karten[i] })).filter((x) => x.f.ergebnis !== 'richtig');
  const zahl = (x: number) => String(x).replace('.', ',');

  return (
    <section className="stapel">
      <h1>{pk.titel}</h1>
      <div className="heute-raster" data-testid="auswertung">
        <div className="flaeche"><div className="zahl" data-testid="note">Note {pk.note}</div><div className="leise">nach Notenschlüssel</div></div>
        <div className="flaeche"><div className="zahl" data-testid="prozent">{zahl(pk.prozent)} %</div><div className="leise">{zahl(pk.punkte)} von {pk.maxPunkte} Punkten</div></div>
      </div>
      <h2>Ergebnis je Station</h2>
      <ul className="liste" data-testid="stationen">
        {stationen.map((s) => (
          <li key={s.stationKey} className="stapel" style={{ gap: '0.25rem' }}>
            <span>{stationsTitel(lernpfade, s.stationKey)} <span className="leise">· {zahl(s.punkte)} / {s.max}</span></span>
            <div className="balken" role="progressbar" aria-label={`Ergebnis ${stationsTitel(lernpfade, s.stationKey)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.anteil * 100)}>
              <span style={{ width: `${Math.round(s.anteil * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <h2>Nicht richtig beantwortet ({falsch.length})</h2>
      {falsch.length === 0 ? <p>Alles richtig – stark!</p> : (
        <>
          <p className="leise">Diese Karten sind jetzt im Pfad „Meine Schwächen“.</p>
          <ol className="liste" data-testid="falsche-fragen">
            {falsch.map(({ f, k }, i) => (
              <li key={i} className="stapel" style={{ gap: '0.25rem' }}>
                <span><strong>{k ? (k.typ === 'cloze' ? klausurCloze(k.vorne).map((t) => (t.art === 'text' ? t.text : '___')).join('') : k.vorne) : '(Karte gelöscht)'}</strong> <span className="leise">· {ERGEBNIS_TEXT[f.ergebnis]}{f.markiert ? ' · ⚑' : ''}</span></span>
                {k && <div className="leise"><Musterantwort karte={k} /></div>}
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="knopf-reihe lern-aktionen">
        <a className="knopf" href={link('probeklausur') + (pk.pruefungId ? `?pruefung=${pk.pruefungId}` : '')}>Neue Probeklausur</a>
        {falsch.length > 0 && <a className="knopf primaer" href={link('lernen') + '?modus=schwaechen'}>Schwächen üben</a>}
      </div>
    </section>
  );
}
