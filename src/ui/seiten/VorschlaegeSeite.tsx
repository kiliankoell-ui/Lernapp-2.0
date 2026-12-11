import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db, speichereEinstellungen } from '../../db/db';
import { clozeKlartext } from '../../domain/cloze';
import { normalisiere, REGEL_TITEL, schlageKartenVor, type RegelName, type Vorschlag } from '../../domain/regelimport';
import { feedbackId, schlechteMuster } from '../../domain/regelfeedback';
import { regelKarteId, uebernehmeVorschlaege, type StationsZiel } from '../../domain/regeluebernahme';
import { ladeSeitenInhalte } from '../../domain/seitentexte';
import { link } from '../../router';
import { liesTextAus } from '../dienste/pdfImport';
import { useEinstellungen } from '../hooks';
import { euro, kiBereit } from '../../domain/ki';
import { kiKartenVorschlagen, type KiVorschlagBericht } from '../../domain/kifunktionen';
import { FALL_MAX_SEITEN, kiFaelleVorschlagen, type KiFallBericht } from '../../domain/kipruefer';
import type { Dokument } from '../../db/typen';
import { KiAusHinweis, useKi } from '../komponenten/Ki';
import { spNummern } from '../../domain/schwerpunkte';
import { SpWahl } from '../komponenten/SpWahl';
import { dokumentThemaId, sichtbareThemen } from '../../domain/module';

/** „Karten vorschlagen (KI)“ für den gewählten Seitenbereich (Bauauftrag §3.8). */
function KiVorschlagBlock({ dokument, von, bis }: { dokument: Dokument; von: number; bis: number }) {
  const ki = useKi();
  const [erzwingen, setErzwingen] = useState(false);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [bericht, setBericht] = useState<KiVorschlagBericht | null>(null);
  const ausgewertet = useLiveQuery(async () => (await db.seitentexte.where('dokumentId').equals(dokument.id).toArray())
    .filter((s) => s.kiAusgewertet && s.seite >= von && s.seite <= bis).length, [dokument.id, von, bis], 0);
  if (!kiBereit(ki)) return <KiAusHinweis was="„Karten vorschlagen (KI)“" />;

  async function starten() {
    setBericht(null);
    setLaeuft('KI liest die Folien …');
    const b = await kiKartenVorschlagen(db, dokument, { von, bis, erzwingen }, new Date(), undefined,
      (fertig, gesamt) => setLaeuft(`KI liest die Folien … Teil ${Math.min(fertig + 1, gesamt)} von ${gesamt}`));
    setLaeuft(null);
    setBericht(b);
  }
  return (
    <div className="flaeche stapel" data-testid="ki-vorschlag">
      <p className="leise">Die KI liest den bereinigten Text der Seiten {von}–{bis} (ohne Bilder, höchstens 5 Seiten je Aufruf) und
        schlägt Karten vor. Sie landen als „KI“ in der Prüf-Warteschlange. Jede Seite wird nur einmal ausgewertet.</p>
      {ausgewertet > 0 && (
        <label className="schalter">
          <input type="checkbox" checked={erzwingen} onChange={(e) => setErzwingen(e.target.checked)} />
          {ausgewertet} schon ausgewertete {ausgewertet === 1 ? 'Seite' : 'Seiten'} erneut auswerten
        </label>
      )}
      <button className="knopf primaer" onClick={() => void starten()} disabled={!!laeuft}>Karten vorschlagen (KI)</button>
      {laeuft && <p role="status">{laeuft}</p>}
      {bericht && (
        <div role="status" data-testid="ki-bericht" className="stapel">
          <p>
            <strong className={bericht.neu ? 'erfolg' : undefined}>{bericht.neu} {bericht.neu === 1 ? 'neue Karte' : 'neue Karten'} in der Prüf-Warteschlange.</strong>
            {bericht.verworfen > 0 && ` ${bericht.verworfen} ungültige verworfen.`}
            {bericht.vorhanden > 0 && ` ${bericht.vorhanden} gab es schon.`}
            {bericht.aufrufe > 0 && ` Kosten: ${euro(bericht.euro)}.`}
            {bericht.aufrufe === 0 && !bericht.fehler && bericht.uebersprungen.length > 0 && ' Alle Seiten waren schon ausgewertet.'}
          </p>
          {bericht.fehler && <p className="fehler" role="alert">{bericht.fehler}</p>}
          {bericht.neu > 0 && <a href={link('pruefen')}>Jetzt prüfen →</a>}
        </div>
      )}
    </div>
  );
}

/** „Fall vorschlagen (KI)“ (Phase 3, M19): fiktive Fälle aus höchstens 5 Seiten, Erwartungspunkte nur aus dem Text. */
function KiFallBlock({ dokument, von, bis }: { dokument: Dokument; von: number; bis: number }) {
  const ki = useKi();
  const [laeuft, setLaeuft] = useState(false);
  const [bericht, setBericht] = useState<KiFallBericht | null>(null);
  if (!kiBereit(ki)) return null;
  const bisWirklich = Math.min(bis, von + FALL_MAX_SEITEN - 1);
  async function starten() {
    setBericht(null);
    setLaeuft(true);
    setBericht(await kiFaelleVorschlagen(db, dokument, { von, bis }, new Date()));
    setLaeuft(false);
  }
  return (
    <div className="flaeche stapel" data-testid="ki-fall">
      <p className="leise">Die KI entwirft fiktive Fälle für die mündliche Prüfung aus den Seiten {von}–{bisWirklich}
        {bisWirklich < bis ? ` (höchstens ${FALL_MAX_SEITEN} Seiten)` : ''}. Erwartungspunkte, die nicht im Text stehen, werden verworfen.</p>
      <button className="knopf" onClick={() => void starten()} disabled={laeuft}>{laeuft ? 'KI entwirft Fälle …' : 'Fall vorschlagen (KI)'}</button>
      {bericht && (
        <div role="status" data-testid="ki-fall-bericht">
          <p><strong className={bericht.neu ? 'erfolg' : undefined}>{bericht.neu} {bericht.neu === 1 ? 'neuer Fall' : 'neue Fälle'} in der Prüf-Warteschlange.</strong>
            {bericht.verworfen > 0 && ` ${bericht.verworfen} ungültige verworfen.`}
            {bericht.punkteVerworfen > 0 && ` ${bericht.punkteVerworfen} Erwartungspunkte ohne Beleg im Text entfernt.`}
            {bericht.vorhanden > 0 && ` ${bericht.vorhanden} gab es schon.`}</p>
          {bericht.fehler && <p className="fehler" role="alert">{bericht.fehler}</p>}
          {bericht.neu > 0 && <a href={link('pruefen')}>Jetzt prüfen →</a>}
        </div>
      )}
    </div>
  );
}

const REGELN = Object.keys(REGEL_TITEL) as RegelName[];

/** Lückentext-Vorschlag: Frage fett, Lückeninhalt als Lösung hervorgehoben. */
function ClozeVorschau({ text }: { text: string }) {
  const teile = text.split(/(\{\{c\d+::[^}]*?(?:::[^}]*)?\}\})/);
  return (
    <span>{teile.map((t, i) => {
      const m = /^\{\{c\d+::([^}]*?)(?:::[^}]*)?\}\}$/.exec(t);
      return m ? <span key={i} className="vorschlag-loesung">{m[1]}</span> : <strong key={i}>{clozeKlartext(t)}</strong>;
    })}</span>
  );
}

function VorschlagText({ v }: { v: Vorschlag }) {
  return (
    <span>
      {v.typ === 'cloze' ? <ClozeVorschau text={v.vorne} /> : <strong>{v.vorne}</strong>}
      {v.hinten && <span style={{ whiteSpace: 'pre-line' }}> → <span className="vorschlag-loesung">{v.hinten.replace(/\n/g, ' · ')}</span></span>}
      {v.elemente && <span> → {v.elemente.join(' → ')}</span>}
      {v.hinweis && <span className="leise"> ({v.hinweis})</span>}
      <span className="leise"> · S. {v.seiten.join(', ')}</span>
      {v.kennzeichen && <span className="marke"> {v.kennzeichen}</span>}
    </span>
  );
}

/** „Warum?“: Regel und Quellzeile(n) eines Vorschlags (Bauauftrag Phase 3 §3.1). */
function Warum({ v }: { v: Vorschlag }) {
  return (
    <details className="warum" data-testid="warum">
      <summary>Warum?</summary>
      <p className="leise" style={{ margin: '0.25rem 0' }}>Regel: {REGEL_TITEL[v.regel]}{v.kennzeichen ? ` · ${v.kennzeichen}` : ''}</p>
      <ul className="leise" style={{ margin: 0 }}>{v.quellzeilen.map((z, i) => <li key={i}>„{z}“</li>)}</ul>
    </details>
  );
}

export function VorschlaegeSeite({ dokumentId }: { dokumentId: string }) {
  const dokument = useLiveQuery(() => db.dokumente.get(dokumentId), [dokumentId]);
  const seiten = useLiveQuery(() => ladeSeitenInhalte(db, dokumentId), [dokumentId]);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), [], []);
  const einstellungen = useEinstellungen();
  const [von, setVon] = useState(1);
  const [bis, setBis] = useState(1);
  const [starts, setStarts] = useState<number[] | null>(null);
  const [neuerStart, setNeuerStart] = useState('');
  // Auswahl: ohne Eintrag gilt „gewählt“, außer das Muster wurde oft verworfen (Regel-Feedback)
  const [wahl, setWahl] = useState<Map<string, boolean>>(new Map());
  const [lernpfadId, setLernpfadId] = useState('');
  const [stationArt, setStationArt] = useState<'abschnitt' | 'vorhanden' | 'neu'>('abschnitt');
  const [stationId, setStationId] = useState('');
  const [stationTitel, setStationTitel] = useState('');
  const [meldung, setMeldung] = useState<string | null>(null);
  const [liest, setLiest] = useState<string | null>(null);
  /** Kompetenzschwerpunkte für den Ziel-Lernpfad (null = Vorgabe aus Lernpfad bzw. PDF) */
  const [spWahl, setSpWahl] = useState<number[] | null>(null);

  useEffect(() => { if (dokument) { setVon(1); setBis(dokument.seiten); } }, [dokument?.id, dokument?.seiten]);
  const eigenerPfad = dokument ? dokumentThemaId(dokument) : `regel/${dokumentId}`;
  const pfadWahl = lernpfadId || eigenerPfad;

  const glossarEintraege = useLiveQuery(() => db.glossar.filter((g) => !g.geloescht).toArray(), []);
  const feedback = useLiveQuery(() => db.regelfeedback.toArray(), [], []);
  const schlecht = useMemo(() => schlechteMuster(feedback), [feedback]);
  const ergebnis = useMemo(() => {
    if (!seiten?.length || !glossarEintraege) return null;
    const glossar = { fach: new Set(glossarEintraege.map((g) => normalisiere(g.fachbegriff))), deutsch: new Set(glossarEintraege.map((g) => normalisiere(g.deutsch))) };
    return schlageKartenVor(seiten, { umgekehrt: einstellungen.regelUmgekehrt, von, bis, abschnittStarts: starts ?? undefined, glossar });
  }, [seiten, glossarEintraege, einstellungen.regelUmgekehrt, von, bis, starts]);

  const vorhandeneIds = useLiveQuery(async () => {
    if (!ergebnis) return new Set<string>();
    const ids = ergebnis.vorschlaege.map((v) => regelKarteId(dokumentId, v.schluessel));
    const k = await db.karten.bulkGet(ids);
    return new Set(ids.filter((_, i) => k[i]));
  }, [ergebnis, dokumentId], new Set<string>());

  if (!dokument) return <section><h1>Karten vorschlagen</h1><p className="leise">Dokument nicht gefunden.</p></section>;

  const istVorhanden = (v: Vorschlag) => vorhandeneIds.has(regelKarteId(dokumentId, v.schluessel));
  const oftVerworfen = (v: Vorschlag) => schlecht.has(feedbackId(v.regel, v.muster));
  const gewaehlt = (v: Vorschlag) => wahl.get(v.schluessel) ?? !oftVerworfen(v);
  const offene = ergebnis?.vorschlaege.filter((v) => !istVorhanden(v)) ?? [];
  const ausgewaehlt = offene.filter(gewaehlt);
  const ohneLage = !!seiten?.length && seiten.every((s) => !s.layout || s.bild === undefined);
  const pfad = lernpfade.find((l) => l.id === pfadWahl);
  const spVorgabe = pfad ? spNummern(pfad.schwerpunkte) : dokument.schwerpunkte ?? [];
  const sp = spWahl ?? spVorgabe;

  async function textAuslesen() {
    setLiest('Text wird ausgelesen …');
    const n = await liesTextAus(dokumentId, (s, g) => setLiest(`Text wird ausgelesen … Seite ${s} von ${g}`));
    setLiest(n ? null : 'Aus diesem PDF ließ sich kein Text auslesen (vielleicht eingescannte Bilder).');
  }

  async function uebernehmen(liste: Vorschlag[]) {
    if (!ergebnis || !liste.length || !dokument) return;
    let station: StationsZiel = { art: 'abschnitt' };
    if (stationArt === 'vorhanden' && stationId) station = { art: 'vorhanden', stationId };
    if (stationArt === 'neu') {
      if (!stationTitel.trim()) { setMeldung('Bitte einen Namen für die neue Station eingeben.'); return; }
      station = { art: 'neu', titel: stationTitel };
    }
    const b = await uebernehmeVorschlaege(db, dokument, liste, ergebnis,
      { lernpfadId: pfadWahl, lernpfadTitel: dokument.titel, station,
        schwerpunkte: !pfad || sp.join() !== spVorgabe.join() ? sp : undefined }, new Date());
    setMeldung(`${b.neu} ${b.neu === 1 ? 'Karte' : 'Karten'} in die Prüf-Warteschlange gelegt.`
      + (b.konflikte ? ` ${b.konflikte} Widerspruch markiert.` : '') + (b.glossar ? ` ${b.glossar} Begriffe im Glossar.` : ''));
  }

  function setze(liste: Vorschlag[], wert: boolean) {
    setWahl((a) => { const n = new Map(a); for (const v of liste) n.set(v.schluessel, wert); return n; });
  }

  /** „Ähnliche verwerfen“: alle offenen Vorschläge derselben Regel aus demselben Abschnitt abwählen. */
  function aehnlicheVerwerfen(v: Vorschlag) {
    setze(offene.filter((x) => x.regel === v.regel && x.abschnitt === v.abschnitt), false);
  }

  function verschiebe(alt: number, neu: number) {
    if (!ergebnis) return;
    const liste = ergebnis.abschnittStarts.map((s) => (s === alt ? neu : s));
    setStarts([...new Set(liste)].sort((a, b) => a - b));
  }

  return (
    <section className="stapel" style={{ maxWidth: 900 }}>
      <h1>Karten vorschlagen</h1>
      <p className="leise">Aus dem Text von „{dokument.titel}“ schlägt die App Karten vor – ganz ohne KI. Alle Vorschläge
        landen zuerst in der Prüf-Warteschlange.</p>
      <a className="knopf" href={link('dokument', dokument.id)}>Zurück zum PDF</a>

      {seiten && seiten.length === 0 && (
        <div className="hinweis stapel">
          <p>Der Text dieses PDFs wurde noch nicht ausgelesen.</p>
          <button className="knopf primaer" onClick={() => void textAuslesen()} disabled={!!liest && liest.startsWith('Text wird')}>Text auslesen</button>
        </div>
      )}
      {liest && <p role="status">{liest}</p>}
      {ohneLage && !liest && (
        <div className="hinweis stapel" data-testid="ohne-lage">
          <p>Dieser Text wurde mit einer älteren App-Version ausgelesen. Neu auslesen verbessert die Erkennung (Folgezeilen, Spalten, Titelfolien, Seiten mit Abbildung).</p>
          <button className="knopf" onClick={() => void textAuslesen()}>Text neu auslesen</button>
        </div>
      )}

      {ergebnis && (
        <>
          <h2>Seitenbereich</h2>
          <div className="knopf-reihe" style={{ alignItems: 'end' }}>
            <label className="beschriftung" style={{ flex: 1 }}>Von Seite
              <input type="number" min={1} max={dokument.seiten} value={von} onChange={(e) => { setVon(Number(e.target.value) || 1); setStarts(null); }} />
            </label>
            <label className="beschriftung" style={{ flex: 1 }}>Bis Seite
              <input type="number" min={1} max={dokument.seiten} value={bis} onChange={(e) => { setBis(Number(e.target.value) || dokument.seiten); setStarts(null); }} />
            </label>
          </div>
          <label className="schalter">
            <input type="checkbox" checked={einstellungen.regelUmgekehrt} onChange={(e) => void speichereEinstellungen({ regelUmgekehrt: e.target.checked })} />
            Begriffspaare auch umgekehrt abfragen
          </label>

          <h2>Abschnitte (Vorschlag)</h2>
          <p className="leise">Erkannt an kurzen Titelfolien. Grenzen lassen sich verschieben; bei „je Abschnitt eine Station“ wird daraus je eine Station.</p>
          {ergebnis.foliensaetze.length > 1 && (
            <p className="leise" data-testid="foliensaetze">{ergebnis.foliensaetze.length} Foliensätze erkannt (an Titelfolien mit Kursangabe oder wechselnder Fußzeile).
              Gleichnamige Abschnitte aus verschiedenen Sätzen kommen in dieselbe Station.</p>
          )}
          <ul className="liste" data-testid="abschnitte">
            {ergebnis.abschnitte.map((a, i) => {
              const satz = a.foliensatz !== undefined ? ergebnis.foliensaetze[a.foliensatz] : undefined;
              const neuerSatz = ergebnis.foliensaetze.length > 1 && satz && (i === 0 || ergebnis.abschnitte[i - 1]!.foliensatz !== a.foliensatz);
              return (
                <li key={a.start} className="stapel">
                  {neuerSatz && <div className="foliensatz-kopf" data-testid="foliensatz">Foliensatz {a.foliensatz! + 1}: {satz.titel} <span className="leise">· S. {satz.start}–{satz.ende}</span></div>}
                  <div><strong>{a.titel}</strong> <span className="leise">· S. {a.start}–{a.ende}</span></div>
                  {i > 0 && (
                    <div className="knopf-reihe">
                      <button className="knopf" onClick={() => verschiebe(a.start, a.start - 1)} disabled={a.start - 1 <= ergebnis.abschnitte[i - 1]!.start}>Beginn eine Seite früher</button>
                      <button className="knopf" onClick={() => verschiebe(a.start, a.start + 1)} disabled={a.start + 1 > a.ende}>Beginn eine Seite später</button>
                      <button className="knopf" onClick={() => setStarts(ergebnis.abschnittStarts.filter((s) => s !== a.start))}>Grenze entfernen</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <form className="knopf-reihe" style={{ alignItems: 'end' }} onSubmit={(e) => {
            e.preventDefault();
            const n = Number(neuerStart);
            if (n >= von && n <= bis) { setStarts([...ergebnis.abschnittStarts, n].sort((a, b) => a - b)); setNeuerStart(''); }
          }}>
            <label className="beschriftung" style={{ flex: 1 }}>Neuer Abschnitt ab Seite
              <input type="number" min={von} max={bis} value={neuerStart} onChange={(e) => setNeuerStart(e.target.value)} />
            </label>
            <button className="knopf" type="submit">Grenze setzen</button>
          </form>

          {ergebnis.dubletten.length > 0 && (
            <div className="flaeche" data-testid="dubletten">
              <strong>Doppelte Folien:</strong>
              <ul>{ergebnis.dubletten.map((x) => <li key={x.seite}>Seite {x.seite} gleicht Seite {x.original} – Karten nur aus Seite {x.original}, die Quelle nennt beide.</li>)}</ul>
            </div>
          )}
          {ergebnis.konflikte.length > 0 && (
            <div className="hinweis" data-testid="widersprueche">
              <strong>Widersprüche gefunden:</strong>
              <ul>{ergebnis.konflikte.map((k) => (
                <li key={k.schluessel}>{k.thema}: {k.aussagen.map((a) => `„${a.text}“ (S. ${a.seite})`).join(' ↔ ')}</li>
              ))}</ul>
            </div>
          )}

          {ergebnis.bildKandidaten.length > 0 && (
            <div className="flaeche stapel" data-testid="bild-kandidaten">
              <strong>Gut für Bild-Verdecken (Beschriftungsfolien und Seiten mit Abbildung):</strong>
              <ul className="liste">{ergebnis.bildKandidaten.map((b) => (
                <li key={b.seite} className="knopf-reihe" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>S. {b.seite}: {b.text}</span>
                  <a className="knopf" href={`${link('bildkarte', 'neu')}?dok=${encodeURIComponent(dokument.id)}&seite=${b.seite}`}>Bild-Verdecken anlegen (S. {b.seite})</a>
                </li>
              ))}</ul>
            </div>
          )}

          <h2>Vorschläge ({ergebnis.vorschlaege.length})</h2>
          {ergebnis.vorschlaege.length === 0 && <p className="leise">In diesem Bereich hat keine Regel gegriffen.</p>}
          {REGELN.map((r) => {
            // oft verworfene Muster stehen hinten (Regel-Feedback)
            const liste = ergebnis.vorschlaege.filter((v) => v.regel === r).sort((a, b) => Number(oftVerworfen(a)) - Number(oftVerworfen(b)));
            if (!liste.length) return null;
            const offenHier = liste.filter((v) => !istVorhanden(v));
            return (
              <div key={r} className="flaeche stapel" data-testid="regel-gruppe" data-regel={r}>
                <div className="pdf-leiste" style={{ justifyContent: 'space-between', margin: 0 }}>
                  <h3 style={{ margin: 0 }}>{REGEL_TITEL[r]} <span className="leise">({liste.length})</span></h3>
                  {offenHier.length > 0 && (
                    <div className="knopf-reihe">
                      <button className="knopf" onClick={() => setze(offenHier, true)}>Alle</button>
                      <button className="knopf" onClick={() => setze(offenHier, false)}>Keine</button>
                    </div>
                  )}
                </div>
                <ul className="liste">
                  {liste.map((v) => (
                    <li key={v.schluessel} data-testid="vorschlag" className="stapel" style={{ gap: '0.25rem' }}>
                      {istVorhanden(v)
                        ? <span className="leise">✓ schon übernommen: <VorschlagText v={v} /></span>
                        : (
                          <label className="schalter" style={{ alignItems: 'flex-start' }}>
                            <input type="checkbox" checked={gewaehlt(v)} onChange={() => setze([v], !gewaehlt(v))} />
                            <span><VorschlagText v={v} />{v.konflikt && <span className="marke" style={{ color: 'var(--warnung)' }}> Widerspruch</span>}
                              {oftVerworfen(v) && <span className="marke" data-testid="oft-verworfen"> oft verworfen</span>}</span>
                          </label>
                        )}
                      <div className="knopf-reihe" style={{ alignItems: 'center' }}>
                        <Warum v={v} />
                        {!istVorhanden(v) && <button className="knopf dezent" onClick={() => aehnlicheVerwerfen(v)}>Ähnliche verwerfen</button>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          {offene.length > 0 && (
            <>
              <h2>Ziel</h2>
              <label className="beschriftung">Thema (Lernpfad)
                <select value={pfadWahl} onChange={(e) => { setLernpfadId(e.target.value); setStationId(''); setSpWahl(null); }}>
                  {!lernpfade.some((l) => l.id === eigenerPfad) && <option value={eigenerPfad}>Neuer Lernpfad: {dokument.titel}</option>}
                  {sichtbareThemen(lernpfade).map((l) => <option key={l.id} value={l.id}>{l.titel}</option>)}
                </select>
              </label>
              <fieldset className="feld">
                <legend>Station</legend>
                <label className="schalter"><input type="radio" name="station" checked={stationArt === 'abschnitt'} onChange={() => setStationArt('abschnitt')} />Je Abschnitt eine Station</label>
                {pfad && pfad.stationen.length > 0 && (
                  <label className="schalter"><input type="radio" name="station" checked={stationArt === 'vorhanden'} onChange={() => { setStationArt('vorhanden'); setStationId(stationId || pfad.stationen[0]!.id); }} />Vorhandene Station</label>
                )}
                {stationArt === 'vorhanden' && pfad && (
                  <select aria-label="Vorhandene Station" value={stationId} onChange={(e) => setStationId(e.target.value)}>
                    {pfad.stationen.map((s) => <option key={s.id} value={s.id}>{s.titel}</option>)}
                  </select>
                )}
                <label className="schalter"><input type="radio" name="station" checked={stationArt === 'neu'} onChange={() => setStationArt('neu')} />Neue Station</label>
                {stationArt === 'neu' && (
                  <input type="text" aria-label="Name der neuen Station" value={stationTitel} onChange={(e) => setStationTitel(e.target.value)} placeholder="z. B. Speiseröhre" />
                )}
              </fieldset>
              <SpWahl wert={sp} onAendern={setSpWahl} legende="Kompetenzschwerpunkte des Lernpfads (optional)" />
              <div className="lern-aktionen knopf-reihe">
                <button className="knopf" onClick={() => void uebernehmen(ausgewaehlt)} disabled={!ausgewaehlt.length}>Ausgewählte übernehmen ({ausgewaehlt.length})</button>
                <button className="knopf primaer" onClick={() => void uebernehmen(offene)}>Alle übernehmen ({offene.length})</button>
              </div>
            </>
          )}
          {meldung && (
            <div className="flaeche" role="status" data-testid="uebernahme-meldung">
              <strong className="erfolg">{meldung}</strong> <a href={link('pruefen')}>Jetzt prüfen →</a>
            </div>
          )}

          <h2>Karten vorschlagen (KI)</h2>
          <KiVorschlagBlock dokument={dokument} von={von} bis={bis} />
          <KiFallBlock dokument={dokument} von={von} bis={bis} />
        </>
      )}
    </section>
  );
}
