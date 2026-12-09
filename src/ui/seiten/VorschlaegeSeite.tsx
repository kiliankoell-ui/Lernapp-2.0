import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db, speichereEinstellungen } from '../../db/db';
import { clozeKlartext } from '../../domain/cloze';
import { REGEL_TITEL, schlageKartenVor, type RegelName, type Vorschlag } from '../../domain/regelimport';
import { regelKarteId, uebernehmeVorschlaege, type StationsZiel } from '../../domain/regeluebernahme';
import { ladeSeitenInhalte } from '../../domain/seitentexte';
import { link } from '../../router';
import { liesTextAus } from '../dienste/pdfImport';
import { useEinstellungen } from '../hooks';
import { euro, kiBereit } from '../../domain/ki';
import { kiKartenVorschlagen, type KiVorschlagBericht } from '../../domain/kifunktionen';
import type { Dokument } from '../../db/typen';
import { KiAusHinweis, useKi } from '../komponenten/Ki';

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

const REGELN = Object.keys(REGEL_TITEL) as RegelName[];

function VorschlagText({ v }: { v: Vorschlag }) {
  return (
    <span>
      <strong>{v.typ === 'cloze' ? clozeKlartext(v.vorne) : v.vorne}</strong>
      {v.hinten && <span style={{ whiteSpace: 'pre-line' }}> → {v.hinten.replace(/\n/g, ' · ')}</span>}
      {v.elemente && <span> → {v.elemente.join(' → ')}</span>}
      {v.hinweis && <span className="leise"> ({v.hinweis})</span>}
      <span className="leise"> · S. {v.seiten.join(', ')}</span>
    </span>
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
  const [abgewaehlt, setAbgewaehlt] = useState<Set<string>>(new Set());
  const [lernpfadId, setLernpfadId] = useState('');
  const [stationArt, setStationArt] = useState<'abschnitt' | 'vorhanden' | 'neu'>('abschnitt');
  const [stationId, setStationId] = useState('');
  const [stationTitel, setStationTitel] = useState('');
  const [meldung, setMeldung] = useState<string | null>(null);
  const [liest, setLiest] = useState<string | null>(null);

  useEffect(() => { if (dokument) { setVon(1); setBis(dokument.seiten); } }, [dokument?.id, dokument?.seiten]);
  const eigenerPfad = `regel/${dokumentId}`;
  const pfadWahl = lernpfadId || eigenerPfad;

  const ergebnis = useMemo(() => {
    if (!seiten?.length) return null;
    return schlageKartenVor(seiten, { umgekehrt: einstellungen.regelUmgekehrt, von, bis, abschnittStarts: starts ?? undefined });
  }, [seiten, einstellungen.regelUmgekehrt, von, bis, starts]);

  const vorhandeneIds = useLiveQuery(async () => {
    if (!ergebnis) return new Set<string>();
    const ids = ergebnis.vorschlaege.map((v) => regelKarteId(dokumentId, v.schluessel));
    const k = await db.karten.bulkGet(ids);
    return new Set(ids.filter((_, i) => k[i]));
  }, [ergebnis, dokumentId], new Set<string>());

  if (!dokument) return <section><h1>Karten vorschlagen</h1><p className="leise">Dokument nicht gefunden.</p></section>;

  const istVorhanden = (v: Vorschlag) => vorhandeneIds.has(regelKarteId(dokumentId, v.schluessel));
  const offene = ergebnis?.vorschlaege.filter((v) => !istVorhanden(v)) ?? [];
  const ausgewaehlt = offene.filter((v) => !abgewaehlt.has(v.schluessel));
  const pfad = lernpfade.find((l) => l.id === pfadWahl);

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
      { lernpfadId: pfadWahl, lernpfadTitel: dokument.titel, station }, new Date());
    setMeldung(`${b.neu} ${b.neu === 1 ? 'Karte' : 'Karten'} in die Prüf-Warteschlange gelegt.`
      + (b.konflikte ? ` ${b.konflikte} Widerspruch markiert.` : '') + (b.glossar ? ` ${b.glossar} Begriffe im Glossar.` : ''));
  }

  function umschalten(schluessel: string) {
    setAbgewaehlt((a) => { const n = new Set(a); if (n.has(schluessel)) n.delete(schluessel); else n.add(schluessel); return n; });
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
          <ul className="liste" data-testid="abschnitte">
            {ergebnis.abschnitte.map((a, i) => (
              <li key={a.start} className="stapel">
                <div><strong>{a.titel}</strong> <span className="leise">· S. {a.start}–{a.ende}</span></div>
                {i > 0 && (
                  <div className="knopf-reihe">
                    <button className="knopf" onClick={() => verschiebe(a.start, a.start - 1)} disabled={a.start - 1 <= ergebnis.abschnitte[i - 1]!.start}>Beginn eine Seite früher</button>
                    <button className="knopf" onClick={() => verschiebe(a.start, a.start + 1)} disabled={a.start + 1 > a.ende}>Beginn eine Seite später</button>
                    <button className="knopf" onClick={() => setStarts(ergebnis.abschnittStarts.filter((s) => s !== a.start))}>Grenze entfernen</button>
                  </div>
                )}
              </li>
            ))}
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

          <h2>Vorschläge ({ergebnis.vorschlaege.length})</h2>
          {ergebnis.vorschlaege.length === 0 && <p className="leise">In diesem Bereich hat keine Regel gegriffen.</p>}
          {REGELN.map((r) => {
            const liste = ergebnis.vorschlaege.filter((v) => v.regel === r);
            if (!liste.length) return null;
            const offenHier = liste.filter((v) => !istVorhanden(v));
            return (
              <div key={r} className="flaeche stapel" data-testid="regel-gruppe" data-regel={r}>
                <div className="pdf-leiste" style={{ justifyContent: 'space-between', margin: 0 }}>
                  <h3 style={{ margin: 0 }}>{REGEL_TITEL[r]} <span className="leise">({liste.length})</span></h3>
                  {offenHier.length > 0 && (
                    <div className="knopf-reihe">
                      <button className="knopf" onClick={() => setAbgewaehlt((a) => { const n = new Set(a); offenHier.forEach((v) => n.delete(v.schluessel)); return n; })}>Alle</button>
                      <button className="knopf" onClick={() => setAbgewaehlt((a) => { const n = new Set(a); offenHier.forEach((v) => n.add(v.schluessel)); return n; })}>Keine</button>
                    </div>
                  )}
                </div>
                <ul className="liste">
                  {liste.map((v) => (
                    <li key={v.schluessel} data-testid="vorschlag">
                      {istVorhanden(v)
                        ? <span className="leise">✓ schon übernommen: <VorschlagText v={v} /></span>
                        : (
                          <label className="schalter" style={{ alignItems: 'flex-start' }}>
                            <input type="checkbox" checked={!abgewaehlt.has(v.schluessel)} onChange={() => umschalten(v.schluessel)} />
                            <span><VorschlagText v={v} />{v.konflikt && <span className="marke" style={{ color: 'var(--warnung)' }}> Widerspruch</span>}</span>
                          </label>
                        )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          {offene.length > 0 && (
            <>
              <h2>Ziel</h2>
              <label className="beschriftung">Lernpfad
                <select value={pfadWahl} onChange={(e) => { setLernpfadId(e.target.value); setStationId(''); }}>
                  {!lernpfade.some((l) => l.id === eigenerPfad) && <option value={eigenerPfad}>Neuer Lernpfad: {dokument.titel}</option>}
                  {lernpfade.map((l) => <option key={l.id} value={l.id}>{l.titel}</option>)}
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
        </>
      )}
    </section>
  );
}
