import { VorlesenKnopf } from '../komponenten/Vorlesen';
import { vorleseText } from '../../domain/vorlesen';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Card } from 'ts-fsrs';
import { db, ladeEinstellungen } from '../../db/db';
import type { Bewertung, Karte } from '../../db/typen';
import type { Abfrage } from '../../domain/abfragen';
import { normalisiereCard, vorschau } from '../../domain/fsrs';
import { baueWarteschlange, bewerteAbfrage, intervallText, ladeWarteschlangenEingabe, naechsteAbfrage, storniereEreignis, vorschlag } from '../../domain/lernen';
import { FOLGE_AB, sitzungsZusammenfassung, trefferInFolge, type SitzungsBewertung } from '../../domain/sitzung';
import { Konfetti, SerieNachSitzung } from '../komponenten/Belohnung';
import { SitzungsErfolge, useErfolge } from '../komponenten/Spiel';
import { xpFuerBewertung, type Erfolge } from '../../domain/erfolge';
import { melden } from '../../domain/pruefen';
import { link } from '../../router';
import { useBreit } from '../hooks';
import { istInteraktiv, LernKarte } from '../komponenten/LernKarte';
import { QuellAnsicht } from '../komponenten/QuellAnsicht';
import { ZweiSpalten } from '../ZweiSpalten';
import { effektiveNeueProTag, mitSpStoff, naechstePruefung } from '../../domain/pruefungen';
import { stationsSitzung, stoffWiederholung } from '../../domain/pruefungsmodus';
import { naechsteSchwaeche } from '../../domain/probeklausur';
import { bewertungAusErgebnis } from '../../domain/kifunktionen';
import { kiBereit } from '../../domain/ki';
import { vergleicheAntwort } from '../../domain/text';
import { AntwortBewerten, ErklaerKnopf, useKi } from '../komponenten/Ki';
import { useJetzt } from '../zeit';

const FUENF_MINUTEN = 5 * 60 * 1000;
const BEWERTUNGEN: { wert: Bewertung; text: string }[] = [
  { wert: 1, text: 'Nochmal' }, { wert: 2, text: 'Schwer' }, { wert: 3, text: 'Gut' }, { wert: 4, text: 'Leicht' },
];

interface Aktuell {
  abfrage: Abfrage;
  karte: Karte;
  card?: Card;
  gezeigtUm: number;
  durchgang: number;
}

export function LernenSeite({ modus, station, thema }: { modus: string | null; station?: string | null; thema?: string | null }) {
  const fuenfMinuten = modus === '5min';
  const schwaechen = modus === 'schwaechen';
  /** Prüfungsmodus: „Prüfungsstoff wiederholen“ – feste Liste, jede Abfrage einmal, unsicherste zuerst */
  const stoffModus = modus === 'pruefung';
  /** Station gezielt lernen: ebenfalls eine feste Liste (fällige, neue, unsicherste der Station) */
  const stationModus = (modus === 'station' && !!station) || (modus === 'thema' && !!thema);
  const listenModus = stoffModus || stationModus;
  const [stationTitel, setStationTitel] = useState('');
  const stoffListe = useRef<{ liste: Abfrage[]; i: number } | null>(null);
  const [aktuell, setAktuell] = useState<Aktuell | null>(null);
  const [geladen, setGeladen] = useState(false);
  const [aufgedeckt, setAufgedeckt] = useState(false);
  const [vorgeschlagen, setVorgeschlagen] = useState<Bewertung | null>(null);
  const [quelleOffen, setQuelleOffen] = useState(false);
  /** Eigene Antwort (basic, optional) für „Antwort bewerten (KI)“ */
  const [eigeneAntwort, setEigeneAntwort] = useState('');
  const ki = useKi();
  /** Ohne KI: Antwortfeld zum Selbstvergleich, bleibt in der Sitzung offen, wenn einmal eingeschaltet. */
  const [tippen, setTippen] = useState(false);
  const [beendet, setBeendet] = useState(false);
  const [anzahl, setAnzahl] = useState(0);
  /** Noch offene Abfragen der Sitzung (einschließlich der gezeigten) für den Fortschrittsbalken. */
  const [rest, setRest] = useState<number | null>(null);
  /** Bewertungen dieser Sitzung für die Zusammenfassung. */
  const bewertungen = useRef<SitzungsBewertung[]>([]);
  // Uhr für den 5-Minuten-Modus (rechnet ab Sitzungsstart, auch nach dem Hintergrund richtig)
  const jetztMs = useJetzt(fuenfMinuten);
  /** Letzte Bewertung dieser Sitzung (für „Rückgängig“). */
  const [letztes, setLetztes] = useState<{ ereignisId: string; abfrage: Abfrage } | null>(null);
  const sitzungStart = useRef(Date.now());
  const durchgang = useRef(0);
  const beschaeftigt = useRef(false);
  const breit = useBreit();
  // Erfolge zu Beginn der Sitzung merken (für „+N XP“, Level-Aufstieg und neue Abzeichen am Ende)
  const erfolge = useErfolge();
  const startErfolge = useRef<Erfolge | null>(null);
  if (erfolge && !startErfolge.current) startErfolge.current = erfolge;
  const [xpPlus, setXpPlus] = useState<{ wert: number; nr: number } | null>(null);

  const zeige = useCallback(async (a: Abfrage | null) => {
    if (!a) { setAktuell(null); setGeladen(true); return; }
    const [karte, z] = await Promise.all([db.karten.get(a.karteId), db.fsrs.get(a.abfrageId)]);
    durchgang.current++;
    setAktuell(karte ? { abfrage: a, karte, card: z ? normalisiereCard(z.card) : undefined, gezeigtUm: Date.now(), durchgang: durchgang.current } : null);
    setAufgedeckt(false);
    setVorgeschlagen(null);
    setQuelleOffen(false);
    setEigeneAntwort('');
    setGeladen(true);
  }, []);

  const ladeNaechste = useCallback(async (zuletzt?: string) => {
    if (listenModus) {
      if (!stoffListe.current) {
        const [karten, lernpfade, pruefungen, fsrs] = await Promise.all([db.karten.where('status').equals('geprueft').toArray(), db.lernpfade.toArray(), db.pruefungen.toArray(), db.fsrs.toArray()]);
        const zustaende = new Map(fsrs.map((z) => [z.abfrageId, normalisiereCard(z.card)]));
        if (stationModus) {
          if (modus === 'thema') {
            // Module und Themen: ein ganzes Thema gezielt lernen (alle Stationen)
            setStationTitel(lernpfade.find((l) => l.id === thema)?.titel ?? 'Thema');
            stoffListe.current = { liste: stationsSitzung(karten, zustaende, (k) => k.lernpfadId === thema, new Date()), i: 0 };
          } else {
            // Lernpfad-IDs können „/“ enthalten (regel/<dok>, thema/<id>) → am letzten „/“ trennen
            const i = station!.lastIndexOf('/');
            const lpId = station!.slice(0, i), stId = station!.slice(i + 1);
            setStationTitel(lernpfade.find((l) => l.id === lpId)?.stationen.find((s) => s.id === stId)?.titel ?? 'Station');
            stoffListe.current = { liste: stationsSitzung(karten, zustaende, station!, new Date()), i: 0 };
          }
        } else {
          const p = naechstePruefung(pruefungen, new Date());
          const stoff = new Set(p ? mitSpStoff(p, lernpfade).stationIds : []);
          stoffListe.current = { liste: stoffWiederholung(karten, zustaende, stoff, new Date()), i: 0 };
        }
      }
      const l = stoffListe.current;
      setRest(l.liste.length - l.i);
      await zeige(l.liste[l.i++] ?? null);
      return;
    }
    if (schwaechen) {
      const [karten, fsrs] = await Promise.all([db.karten.where('status').equals('geprueft').toArray(), db.fsrs.toArray()]);
      setRest(null);
      await zeige(naechsteSchwaeche(karten, new Map(fsrs.map((z) => [z.abfrageId, normalisiereCard(z.card)])), zuletzt));
      return;
    }
    const e = await ladeEinstellungen();
    const eingabe = await ladeWarteschlangenEingabe(db, effektiveNeueProTag(e, new Date()), new Date(), zuletzt);
    const w = baueWarteschlange(eingabe);
    setRest(w.faellig.length + w.neu.length + w.baldFaellig.length);
    await zeige(naechsteAbfrage(eingabe));
  }, [zeige, schwaechen, stoffModus, listenModus, stationModus, station, thema, modus]);

  useEffect(() => { void ladeNaechste(); }, [ladeNaechste]);

  const aufdecken = useCallback(() => {
    if (!aktuell) return;
    setAufgedeckt(true);
    // Ohne KI: stimmt die getippte Antwort, ist „Gut“ der Vorschlag (immer änderbar)
    if (!kiBereit(ki) && aktuell.karte.typ === 'basic' && eigeneAntwort.trim() && vergleicheAntwort(eigeneAntwort, aktuell.karte.hinten ?? '').art === 'gleich') setVorgeschlagen(3);
  }, [aktuell, ki, eigeneAntwort]);

  const bewerte = useCallback(async (b: Bewertung) => {
    if (!aktuell || !aufgedeckt || beschaeftigt.current) return;
    beschaeftigt.current = true;
    try {
      const e = await ladeEinstellungen();
      const { ereignis } = await bewerteAbfrage(db, { abfrage: aktuell.abfrage, bewertung: b, dauerMs: Date.now() - aktuell.gezeigtUm, geraet: e.geraeteName, jetzt: new Date() });
      setLetztes({ ereignisId: ereignis.id, abfrage: aktuell.abfrage });
      bewertungen.current.push({ bewertung: b, dauerMs: ereignis.dauerMs });
      setXpPlus((x) => ({ wert: xpFuerBewertung(b, !aktuell.card), nr: (x?.nr ?? 0) + 1 }));
      setAnzahl((n) => n + 1);
      if (fuenfMinuten && Date.now() - sitzungStart.current >= FUENF_MINUTEN) { setBeendet(true); return; }
      await ladeNaechste(aktuell.abfrage.abfrageId);
    } finally {
      beschaeftigt.current = false;
    }
  }, [aktuell, aufgedeckt, fuenfMinuten, ladeNaechste]);

  async function rueckgaengig() {
    if (!letztes || beschaeftigt.current) return;
    beschaeftigt.current = true;
    try {
      const e = await ladeEinstellungen();
      await storniereEreignis(db, letztes.ereignisId, e.geraeteName, new Date());
      setAnzahl((n) => Math.max(0, n - 1));
      bewertungen.current.pop();
      setBeendet(false);
      const abfrage = letztes.abfrage;
      setLetztes(null);
      await zeige(abfrage);
    } finally {
      beschaeftigt.current = false;
    }
  }

  const rueckgaengigKnopf = letztes && (
    <button className="knopf" onClick={() => void rueckgaengig()} aria-label="Letzte Bewertung zurücknehmen">↶ Rückgängig</button>
  );

  async function stimmtNicht() {
    if (!aktuell) return;
    await melden(db, [aktuell.karte.id]);
    await ladeNaechste(aktuell.abfrage.abfrageId);
  }

  // Tastatur am Surface: Leertaste = aufdecken, 1–4 = bewerten.
  useEffect(() => {
    function taste(ev: KeyboardEvent) {
      const ziel = ev.target as HTMLElement | null;
      if (ziel && /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName)) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === ' ' || ev.code === 'Space') {
        ev.preventDefault();
        if (!aufgedeckt) aufdecken();
      } else if (/^[1-4]$/.test(ev.key) && aufgedeckt) {
        ev.preventDefault();
        void bewerte(Number(ev.key) as Bewertung);
      }
    }
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [aufdecken, aufgedeckt, bewerte]);

  const restMs = Math.max(0, FUENF_MINUTEN - (jetztMs - sitzungStart.current));
  const gesamt = rest === null ? null : anzahl + rest;
  const fortschritt = fuenfMinuten ? 1 - restMs / FUENF_MINUTEN : gesamt ? anzahl / gesamt : null;
  const folge = trefferInFolge(bewertungen.current);
  const kopf = (
    <div className="stapel lern-kopf" style={{ gap: '0.35rem' }}>
      <div className="pdf-leiste" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>{schwaechen ? 'Meine Schwächen' : stoffModus ? 'Prüfungsstoff' : stationModus ? (stationTitel || 'Station') : 'Lernen'}</h1>
        <span className="lern-zaehler">
          {xpPlus && !beendet && aktuell && (
            <span key={xpPlus.nr} className="xp-plus" aria-hidden="true" data-testid="xp-plus">+{xpPlus.wert} XP</span>
          )}
        <span className="leise" aria-live="off">
          {anzahl} bewertet{!fuenfMinuten && gesamt ? ` von ${gesamt}` : ''}{fuenfMinuten && ` · noch ${Math.floor(restMs / 60000)}:${String(Math.floor(restMs / 1000) % 60).padStart(2, '0')}`}
        </span>
        </span>
      </div>
      {fortschritt !== null && !beendet && aktuell && (
        <div className="balken" role="progressbar" aria-label="Fortschritt der Sitzung" aria-valuemin={0} aria-valuemax={100}
             aria-valuenow={Math.round(fortschritt * 100)} data-testid="sitzung-fortschritt">
          <span style={{ width: `${fortschritt * 100}%` }} />
        </div>
      )}
      <div className="folge-ort" aria-live="polite">
        {folge >= FOLGE_AB && !beendet && aktuell && (
          <span key={folge} className="folge" data-testid="folge"><span aria-hidden="true">🔥 </span>{folge} richtig in Folge</span>
        )}
      </div>
    </div>
  );

  if (beendet || (geladen && !aktuell)) {
    return (
      <section className="stapel">
        {kopf}
        <div className="flaeche stapel mitte sitzung-ende" data-testid="sitzung-ende">
          {anzahl > 0 && <Konfetti />}
          <p className="zahl">{beendet ? 'Zeit um!' : anzahl > 0 ? 'Geschafft!' : 'Gerade nichts zu lernen.'}</p>
          <p>{anzahl > 0 ? `${anzahl} Karten bewertet.` : stoffModus ? 'Nichts zum Wiederholen: Der Prüfungsstoff ist heute schon wiederholt oder noch nicht gelernt.' : stationModus ? `In ${modus === 'thema' ? 'diesem Thema' : 'dieser Station'} ist heute nichts mehr offen – alle angenommenen Karten sind wiederholt.` : 'Keine fälligen oder neuen Karten. Neue Karten erscheinen erst nach dem Annehmen in „Prüfen“.'}</p>
          {anzahl > 0 && (() => {
            const z = sitzungsZusammenfassung(bewertungen.current);
            return (
              <dl className="zusammenfassung" data-testid="sitzung-zusammenfassung">
                <div><dt>Lernzeit</dt><dd>{z.zeitText}</dd></div>
                <div><dt>Trefferquote</dt><dd>{z.quoteText}</dd></div>
                {z.besteFolge >= FOLGE_AB && <div><dt>Beste Folge</dt><dd>{z.besteFolge}</dd></div>}
                <div><dt>Nochmal / Schwer / Gut / Leicht</dt><dd>{z.verteilung.join(' / ')}</dd>
                  <span className="verteilung" aria-hidden="true">
                    {z.verteilung.map((n, i) => n > 0 && <span key={i} className={`b${i + 1}`} style={{ flexGrow: n }} />)}
                  </span>
                </div>
              </dl>
            );
          })()}
          {anzahl > 0 && startErfolge.current && erfolge && <SitzungsErfolge vorher={startErfolge.current} nachher={erfolge} />}
          {anzahl > 0 && <SerieNachSitzung />}
          <a className="knopf primaer gross" href={link('heute')}>Zur Übersicht</a>
          {rueckgaengigKnopf}
        </div>
      </section>
    );
  }
  if (!aktuell) return <section>{kopf}</section>;

  const faelligkeiten = vorschau(aktuell.card, new Date());
  const interaktiv = istInteraktiv(aktuell.karte);
  const links = (
    <section className="stapel">
      {kopf}
      <LernKarte karte={aktuell.karte} luecke={aktuell.abfrage.luecke} verdeckung={aktuell.abfrage.verdeckung} leitfrage={aktuell.abfrage.leitfrage} aufgedeckt={aufgedeckt}
                 durchgang={aktuell.durchgang} onErgebnis={(r) => setVorgeschlagen(vorschlag(r))} onVorschlag={setVorgeschlagen} />
      {kiBereit(ki) && aktuell.karte.typ === 'basic' && !aufgedeckt && (
        <label className="beschriftung">Deine Antwort (optional, tippen oder diktieren)
          <textarea rows={2} value={eigeneAntwort} onChange={(ev) => setEigeneAntwort(ev.target.value)} />
        </label>
      )}
      {!kiBereit(ki) && aktuell.karte.typ === 'basic' && !aufgedeckt && (tippen ? (
        <label className="beschriftung">Deine Antwort (tippen oder diktieren)
          <textarea rows={2} value={eigeneAntwort} onChange={(ev) => setEigeneAntwort(ev.target.value)} data-testid="antwort-tippen-feld" />
        </label>
      ) : (
        <button className="knopf" onClick={() => setTippen(true)} data-testid="antwort-tippen">Antwort tippen</button>
      ))}
      {aufgedeckt && (
        <>
          {eigeneAntwort.trim() && <p><span className="leise">Deine Antwort: </span>{eigeneAntwort}</p>}
          {!kiBereit(ki) && aktuell.karte.typ === 'basic' && eigeneAntwort.trim() && <AntwortVergleichZeile eigene={eigeneAntwort} muster={aktuell.karte.hinten ?? ''} />}
          <AntwortBewerten karte={aktuell.karte} antwort={eigeneAntwort} onErgebnis={(b) => setVorgeschlagen(bewertungAusErgebnis(b.ergebnis))} />
          <ErklaerKnopf karte={aktuell.karte} />
        </>
      )}
      <div className="knopf-reihe">
        <button className="knopf" onClick={() => setQuelleOffen((q) => !q)} aria-pressed={quelleOffen}>Quelle</button>
        <VorlesenKnopf text={vorleseText(aktuell.karte, aktuell.abfrage, aufgedeckt)} />
        <button className="knopf gefahr" onClick={() => void stimmtNicht()}>Stimmt nicht</button>
        {rueckgaengigKnopf}
      </div>
      <div className="lern-aktionen">
        {!aufgedeckt ? (
          <button className="knopf primaer gross" onClick={aufdecken}>{interaktiv ? 'Auflösen' : 'Aufdecken'}</button>
        ) : (
          <div className="bewertungen" role="group" aria-label="Bewertung">
            {BEWERTUNGEN.map((b) => (
              <button key={b.wert} className={`knopf bewertung b${b.wert}` + (vorgeschlagen === b.wert ? ' vorschlag' : '')}
                      onClick={() => void bewerte(b.wert)}
                      data-vorschlag={vorgeschlagen === b.wert || undefined}>
                {b.text}{' '}
                <small>{intervallText(new Date(), faelligkeiten[b.wert])}</small>
              </button>
            ))}
          </div>
        )}
        {breit && <p className="leise mitte" style={{ margin: '0.4rem 0 0' }}>Leertaste = {interaktiv ? 'auflösen' : 'aufdecken'} · 1–4 = bewerten</p>}
      </div>
    </section>
  );

  return (
    <ZweiSpalten links={links} rechts={<QuellAnsicht quelle={aktuell.karte.quelle} station={`${aktuell.karte.lernpfadId}/${aktuell.karte.stationId}`} />}
                 rechtsOffen={quelleOffen || (breit && aufgedeckt && !!aktuell.karte.quelle.dokumentDateiname)}
                 platzhalter={aktuell.karte.quelle.dokumentDateiname ? 'Die Quellfolie erscheint nach dem Aufdecken.' : 'Diese Karte hat keine Quellfolie.'}
                 onSchliessen={() => setQuelleOffen(false)} />
  );
}

function AntwortVergleichZeile({ eigene, muster }: { eigene: string; muster: string }) {
  const v = vergleicheAntwort(eigene, muster);
  const text = v.art === 'gleich' ? '✓ Stimmt mit der Antwort überein.'
    : v.art === 'teilweise' ? `Teilweise: ${v.treffer} von ${v.von} Kernbegriffen gefunden – vergleiche selbst.`
    : v.von > 0 ? `Kaum Übereinstimmung (${v.treffer} von ${v.von} Kernbegriffen) – vergleiche selbst.` : 'Weicht ab – vergleiche selbst.';
  return <p className="leise" data-testid="antwort-vergleich" role="status">{text}</p>;
}
