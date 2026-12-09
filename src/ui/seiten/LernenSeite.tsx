import { useCallback, useEffect, useRef, useState } from 'react';
import type { Card } from 'ts-fsrs';
import { db, ladeEinstellungen } from '../../db/db';
import type { Bewertung, Karte } from '../../db/typen';
import type { Abfrage } from '../../domain/abfragen';
import { normalisiereCard, vorschau } from '../../domain/fsrs';
import { bewerteAbfrage, intervallText, ladeWarteschlangenEingabe, naechsteAbfrage, storniereEreignis, vorschlag } from '../../domain/lernen';
import { melden } from '../../domain/pruefen';
import { link } from '../../router';
import { useBreit } from '../hooks';
import { istInteraktiv, LernKarte } from '../komponenten/LernKarte';
import { QuellAnsicht } from '../komponenten/QuellAnsicht';
import { ZweiSpalten } from '../ZweiSpalten';
import { effektiveNeueProTag } from '../../domain/pruefungen';
import { naechsteSchwaeche } from '../../domain/probeklausur';
import { bewertungAusErgebnis } from '../../domain/kifunktionen';
import { kiBereit } from '../../domain/ki';
import { AntwortBewerten, ErklaerKnopf, useKi } from '../komponenten/Ki';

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

export function LernenSeite({ modus }: { modus: string | null }) {
  const fuenfMinuten = modus === '5min';
  const schwaechen = modus === 'schwaechen';
  const [aktuell, setAktuell] = useState<Aktuell | null>(null);
  const [geladen, setGeladen] = useState(false);
  const [aufgedeckt, setAufgedeckt] = useState(false);
  const [vorgeschlagen, setVorgeschlagen] = useState<Bewertung | null>(null);
  const [quelleOffen, setQuelleOffen] = useState(false);
  /** Eigene Antwort (basic, optional) für „Antwort bewerten (KI)“ */
  const [eigeneAntwort, setEigeneAntwort] = useState('');
  const ki = useKi();
  const [beendet, setBeendet] = useState(false);
  const [anzahl, setAnzahl] = useState(0);
  const [jetztMs, setJetztMs] = useState(() => Date.now());
  /** Letzte Bewertung dieser Sitzung (für „Rückgängig“). */
  const [letztes, setLetztes] = useState<{ ereignisId: string; abfrage: Abfrage } | null>(null);
  const sitzungStart = useRef(Date.now());
  const durchgang = useRef(0);
  const beschaeftigt = useRef(false);
  const breit = useBreit();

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
    if (schwaechen) {
      const [karten, fsrs] = await Promise.all([db.karten.where('status').equals('geprueft').toArray(), db.fsrs.toArray()]);
      await zeige(naechsteSchwaeche(karten, new Map(fsrs.map((z) => [z.abfrageId, normalisiereCard(z.card)])), zuletzt));
      return;
    }
    const e = await ladeEinstellungen();
    await zeige(naechsteAbfrage(await ladeWarteschlangenEingabe(db, effektiveNeueProTag(e, new Date()), new Date(), zuletzt)));
  }, [zeige, schwaechen]);

  useEffect(() => { void ladeNaechste(); }, [ladeNaechste]);

  // Uhr für den 5-Minuten-Modus
  useEffect(() => {
    if (!fuenfMinuten) return;
    const t = setInterval(() => setJetztMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [fuenfMinuten]);

  const aufdecken = useCallback(() => { if (aktuell) setAufgedeckt(true); }, [aktuell]);

  const bewerte = useCallback(async (b: Bewertung) => {
    if (!aktuell || !aufgedeckt || beschaeftigt.current) return;
    beschaeftigt.current = true;
    try {
      const e = await ladeEinstellungen();
      const { ereignis } = await bewerteAbfrage(db, { abfrage: aktuell.abfrage, bewertung: b, dauerMs: Date.now() - aktuell.gezeigtUm, geraet: e.geraeteName, jetzt: new Date() });
      setLetztes({ ereignisId: ereignis.id, abfrage: aktuell.abfrage });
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
  const kopf = (
    <div className="pdf-leiste" style={{ justifyContent: 'space-between' }}>
      <h1 style={{ margin: 0 }}>{schwaechen ? 'Meine Schwächen' : 'Lernen'}</h1>
      <span className="leise" aria-live="off">
        {anzahl} bewertet{fuenfMinuten && ` · noch ${Math.floor(restMs / 60000)}:${String(Math.floor(restMs / 1000) % 60).padStart(2, '0')}`}
      </span>
    </div>
  );

  if (beendet || (geladen && !aktuell)) {
    return (
      <section className="stapel">
        {kopf}
        <div className="flaeche stapel mitte" data-testid="sitzung-ende">
          <p className="zahl">{beendet ? 'Zeit um!' : anzahl > 0 ? 'Geschafft!' : 'Gerade nichts zu lernen.'}</p>
          <p>{anzahl > 0 ? `${anzahl} Karten bewertet.` : 'Keine fälligen oder neuen Karten. Neue Karten erscheinen erst nach dem Annehmen in „Prüfen“.'}</p>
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
      <LernKarte karte={aktuell.karte} luecke={aktuell.abfrage.luecke} verdeckung={aktuell.abfrage.verdeckung} aufgedeckt={aufgedeckt}
                 durchgang={aktuell.durchgang} onErgebnis={(r) => setVorgeschlagen(vorschlag(r))} />
      {kiBereit(ki) && aktuell.karte.typ === 'basic' && !aufgedeckt && (
        <label className="beschriftung">Deine Antwort (optional, tippen oder diktieren)
          <textarea rows={2} value={eigeneAntwort} onChange={(ev) => setEigeneAntwort(ev.target.value)} />
        </label>
      )}
      {aufgedeckt && (
        <>
          {eigeneAntwort.trim() && <p><span className="leise">Deine Antwort: </span>{eigeneAntwort}</p>}
          <AntwortBewerten karte={aktuell.karte} antwort={eigeneAntwort} onErgebnis={(b) => setVorgeschlagen(bewertungAusErgebnis(b.ergebnis))} />
          <ErklaerKnopf karte={aktuell.karte} />
        </>
      )}
      <div className="knopf-reihe">
        <button className="knopf" onClick={() => setQuelleOffen((q) => !q)} aria-pressed={quelleOffen}>Quelle</button>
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
                      onClick={() => void bewerte(b.wert)} aria-label={`${b.text} (${intervallText(new Date(), faelligkeiten[b.wert])})`}
                      data-vorschlag={vorgeschlagen === b.wert || undefined}>
                {b.text}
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
                 rechtsOffen={quelleOffen} onSchliessen={() => setQuelleOffen(false)} />
  );
}
