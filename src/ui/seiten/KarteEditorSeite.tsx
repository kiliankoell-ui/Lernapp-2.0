import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../db/db';
import type { Karte, Kartentyp } from '../../db/typen';
import { clozeTokens, entferneLuecke, setzeLuecke } from '../../domain/cloze';
import { EIGENE_LERNPFAD, erstelleKarte, speichereKarte, type KartenEntwurf } from '../../domain/karten';
import { link, navigiere } from '../../router';
import { useBreit } from '../hooks';
import { FolienPanel } from '../komponenten/FolienPanel';
import { KartenVorschau, TYP_NAME } from '../komponenten/KartenVorschau';
import { ErklaerKnopf } from '../komponenten/Ki';
import { stationsTeile, StationsWahl } from '../komponenten/StationsWahl';
import { ZweiSpalten } from '../ZweiSpalten';
import { SpWahl } from '../komponenten/SpWahl';
import { FALL_MAX_LEITFRAGEN } from '../../domain/kartenpaket';
import { PATIENTENDATEN_HINWEIS } from '../../domain/fall';
import { speichereBild } from '../../domain/bilder';
import { AusschnittWahl, dateiZuBild, type NeuesBild } from '../komponenten/BildWahl';
import { KartenBild } from '../komponenten/KartenBild';

const TYPEN: Kartentyp[] = ['basic', 'cloze', 'mc', 'reihenfolge', 'zuordnung', 'fall'];
const LEERER_FALL = () => [{ frage: '', erwartung: '' }, { frage: '', erwartung: '' }];
const zeilen = (t: string) => t.split('\n').map((z) => z.trim()).filter(Boolean);
const anhaengen = (alt: string, neu: string, trenner = ' ') => (alt.trim() ? `${alt.replace(/\s+$/, '')}${trenner}${neu}` : neu);

interface Formular {
  typ: Kartentyp;
  vorne: string;
  hinten: string;
  hinweis: string;
  optionen: string;
  richtig: number[];
  elemente: string;
  paare: string;
  /** Fall: Leitfragen mit Erwartungspunkten (eine Zeile je Punkt) */
  fall: { frage: string; erwartung: string }[];
  sp: number[];
  fallArt: 'muendlich' | 'reflexion';
  /** Bild erst nach dem Aufdecken zeigen */
  bildHinten: boolean;
  station: string;
  dateiname: string;
  seiten: string;
}

function ausKarte(k: Karte): Formular {
  return {
    typ: k.typ, vorne: k.vorne, hinten: k.hinten ?? '', hinweis: k.hinweis ?? '',
    optionen: (k.optionen ?? []).join('\n'), richtig: k.richtig ?? [], elemente: (k.elemente ?? []).join('\n'),
    paare: (k.paare ?? []).map((p) => `${p.element} = ${p.gruppe}`).join('\n'),
    fall: (k.leitfragen ?? []).map((l, i) => ({ frage: l, erwartung: (k.erwartung?.[i] ?? []).join('\n') })), sp: k.schwerpunkte ?? [], fallArt: k.fallArt ?? 'muendlich', bildHinten: !!k.bildHinten,
    station: `${k.lernpfadId}/${k.stationId}`, dateiname: k.quelle.dokumentDateiname, seiten: k.quelle.seiten.join(', '),
  };
}

function zuEntwurf(f: Formular, alt?: Karte, bildId?: string): KartenEntwurf {
  const { lernpfadId, stationId } = stationsTeile(f.station);
  const e: KartenEntwurf = {
    typ: f.typ, vorne: f.vorne, hinten: f.hinten, hinweis: f.hinweis, lernpfadId, stationId,
    quelle: { dokumentDateiname: f.dateiname, seiten: f.seiten.split(/[,\s]+/).filter(Boolean).map(Number) },
  };
  if (f.typ === 'mc') { const o = zeilen(f.optionen); e.optionen = o; e.richtig = f.richtig.filter((r) => r < o.length); }
  if (f.typ === 'reihenfolge') e.elemente = zeilen(f.elemente);
  if (f.typ === 'zuordnung') e.paare = zeilen(f.paare).map((z) => { const [el = '', g = ''] = z.split('='); return { element: el.trim(), gruppe: g.trim() }; });
  if (f.typ === 'fall') {
    e.leitfragen = f.fall.map((x) => x.frage.trim());
    e.erwartung = f.fall.map((x) => zeilen(x.erwartung));
    if (f.sp.length) e.schwerpunkte = f.sp;
    if (f.fallArt === 'reflexion') e.fallArt = 'reflexion';
  }
  if (alt?.typ === 'bildverdecken') { e.bildId = alt.bildId; e.verdeckungen = alt.verdeckungen; e.modus = alt.modus; }
  else if (bildId) { e.bildId = bildId; if (f.bildHinten) e.bildHinten = true; }
  return e;
}

/** Lückentext: Wort antippen → nächste Lücke; Lücke antippen → wieder Text. */
function LueckenTipper({ text, onText }: { text: string; onText: (t: string) => void }) {
  const tokens = clozeTokens(text);
  if (!tokens.some((t) => t.art !== 'text')) return null;
  return (
    <div className="flaeche" data-testid="luecken-tipper">
      <p className="leise" style={{ marginTop: 0 }}>Wort antippen = Lücke · Lücke antippen = wieder Text</p>
      <p style={{ lineHeight: 2.4, margin: 0 }}>
        {tokens.map((t, i) => {
          if (t.art === 'text') return <span key={i}>{t.text}</span>;
          if (t.art === 'wort') {
            return <button key={i} type="button" className="wort" onClick={() => onText(setzeLuecke(text, t.start, t.ende))}>{t.text}</button>;
          }
          return (
            <button key={i} type="button" className="wort luecke-knopf" aria-label={`Lücke ${t.nummer}: ${t.text} (auflösen)`}
                    onClick={() => onText(entferneLuecke(text, t.start, t.ende))}>{t.text}<sup>{t.nummer}</sup></button>
          );
        })}
      </p>
    </div>
  );
}

export function KarteEditorSeite({ id, query }: { id: string; query: URLSearchParams }) {
  const neu = id === 'neu';
  const karte = useLiveQuery(async (): Promise<Karte | null> => (neu ? null : (await db.karten.get(id)) ?? null), [id]);
  const dokumente = useLiveQuery(() => db.dokumente.orderBy('dateiname').toArray(), [], []);
  const breit = useBreit();
  const [f, setF] = useState<Formular | null>(null);
  const [fehler, setFehler] = useState<string[]>([]);
  const [meldung, setMeldung] = useState('');
  const [folieOffen, setFolieOffen] = useState(false);
  const [folie, setFolie] = useState(1);
  const vorneFeld = useRef<HTMLTextAreaElement>(null);
  // Bild auf der Karte (2026-12-11): neu gewählt (noch nicht gespeichert) bzw. vorhandenes entfernt
  const [neuesBild, setNeuesBild] = useState<NeuesBild | null>(null);
  const [bildWeg, setBildWeg] = useState(false);
  const [ausschnitt, setAusschnitt] = useState(false);

  // Formular einmalig füllen (neue Karte aus Query, sonst aus der Karte)
  useEffect(() => {
    if (f || karte === undefined) return;
    if (karte) {
      setF(ausKarte(karte));
      setFolie(karte.quelle.seiten[0] ?? 1);
      return;
    }
    if (!neu) return;
    const dok = dokumente.find((d) => d.id === query.get('dok'));
    if (query.get('dok') && !dok && dokumente.length === 0) return; // Dokumente noch nicht geladen
    const seite = Number(query.get('seite') ?? '') || undefined;
    setF({
      typ: (query.get('typ') as Kartentyp) || 'basic', vorne: query.get('vorne') ?? '', hinten: query.get('hinten') ?? '', hinweis: '',
      optionen: '', richtig: [], elemente: '', paare: '', fall: LEERER_FALL(), sp: [], fallArt: query.get('fallArt') === 'reflexion' ? 'reflexion' : 'muendlich', bildHinten: false,
      station: query.get('station') ?? `${EIGENE_LERNPFAD.id}/${EIGENE_LERNPFAD.stationen[0]!.id}`,
      dateiname: dok?.dateiname ?? query.get('datei') ?? '', seiten: seite ? String(seite) : (query.get('seiten') ?? ''),
    });
    if (seite) setFolie(seite);
  }, [karte, neu, dokumente, query, f]);

  const dokument = useMemo(() => dokumente.find((d) => d.dateiname === f?.dateiname), [dokumente, f?.dateiname]);
  const vorschau = useMemo<Karte | null>(() => {
    if (!f) return null;
    const e = zuEntwurf(f, karte ?? undefined, neuesBild ? 'neu' : bildWeg ? undefined : karte?.bildId);
    if (neuesBild) delete e.bildId;
    return { ...e, id: 'vorschau', herkunft: 'hand', status: 'geprueft', geaendertAm: '' };
  }, [f, karte, neuesBild, bildWeg]);

  if (!neu && karte === null) return <section><h1>Karte</h1><p className="leise">Karte nicht gefunden.</p></section>;
  if (!f) return <section><h1>{neu ? 'Neue Karte' : 'Karte bearbeiten'}</h1></section>;

  const setze = (teil: Partial<Formular>) => setF((alt) => (alt ? { ...alt, ...teil } : alt));
  const optionsListe = zeilen(f.optionen);

  function textVonFolie(ziel: 'vorne' | 'hinten', text: string) {
    setF((alt) => {
      if (!alt) return alt;
      if (ziel === 'vorne') return { ...alt, vorne: anhaengen(alt.vorne, text) };
      if (alt.typ === 'mc') return { ...alt, optionen: anhaengen(alt.optionen, text, '\n') };
      if (alt.typ === 'reihenfolge') return { ...alt, elemente: anhaengen(alt.elemente, text, '\n') };
      if (alt.typ === 'zuordnung') return { ...alt, paare: anhaengen(alt.paare, `${text} = `, '\n') };
      return { ...alt, hinten: anhaengen(alt.hinten, text) };
    });
    if (!f!.seiten.split(/[,\s]+/).includes(String(folie))) setze({ seiten: f!.seiten.trim() ? `${f!.seiten}, ${folie}` : String(folie) });
  }

  function bildWaehlen(b: NeuesBild) {
    if (neuesBild) URL.revokeObjectURL(neuesBild.url);
    setNeuesBild(b); setBildWeg(false); setAusschnitt(false);
  }

  function bildEntfernen() {
    if (neuesBild) URL.revokeObjectURL(neuesBild.url);
    setNeuesBild(null); setBildWeg(true); setAusschnitt(false);
  }

  async function speichern() {
    const jetzt = new Date();
    const altesBild = karte?.typ === 'bildverdecken' ? undefined : karte?.bildId;
    let bildId = bildWeg ? undefined : altesBild;
    if (neuesBild && f!.typ !== 'bildverdecken') {
      bildId = (await speichereBild(db, { daten: neuesBild.daten, mime: neuesBild.mime, breite: neuesBild.breite, hoehe: neuesBild.hoehe }, jetzt)).id;
    }
    const neuGespeichert = !!neuesBild && bildId !== altesBild ? bildId : undefined;
    const e = zuEntwurf(f!, karte ?? undefined, bildId);
    if (neu) {
      const r = await erstelleKarte(db, e, jetzt);
      if (!r.ok) { if (neuGespeichert) await db.bilder.delete(neuGespeichert); setFehler(r.fehler); return; }
      setFehler([]);
      setMeldung('Karte gespeichert. Sie ist sofort lernbar.');
      setF({ ...f!, vorne: '', hinten: '', hinweis: '', optionen: '', richtig: [], elemente: '', paare: '', fall: LEERER_FALL(), bildHinten: false });
      if (neuesBild) URL.revokeObjectURL(neuesBild.url);
      setNeuesBild(null); setBildWeg(false); setAusschnitt(false);
      vorneFeld.current?.focus();
    } else {
      const fe = await speichereKarte(db, id, e, jetzt);
      if (fe.length) { if (neuGespeichert) await db.bilder.delete(neuGespeichert); setFehler(fe); return; }
      // Ersetztes oder entferntes Bild aufräumen, wenn keine andere Karte es nutzt
      if (altesBild && altesBild !== bildId && (await db.karten.filter((k) => k.bildId === altesBild).count()) === 0) {
        await db.bilder.delete(altesBild);
      }
      history.length > 1 ? history.back() : navigiere(link('karten'));
    }
  }

  const hatBild = !!neuesBild || (!bildWeg && !!karte?.bildId && karte.typ !== 'bildverdecken');

  const formular = (
    <form className="stapel" onSubmit={(e) => { e.preventDefault(); void speichern(); }} style={{ maxWidth: 760 }}>
      <h1>{neu ? 'Neue Karte' : `Karte bearbeiten (${TYP_NAME[f.typ]})`}</h1>
      <p className="hinweis" role="note"><strong>Keine Patientendaten eintragen.</strong></p>
      {karte && <ErklaerKnopf karte={karte} />}
      {neu && (
        <fieldset className="feld">
          <legend>Kartentyp</legend>
          <div className="segment" role="radiogroup" aria-label="Kartentyp">
            {TYPEN.map((t) => (
              <label key={t} className={'segment-teil' + (f.typ === t ? ' aktiv' : '')}>
                <input type="radio" name="typ" value={t} checked={f.typ === t} onChange={() => setze({ typ: t })} />{TYP_NAME[t]}
              </label>
            ))}
          </div>
          <a className="leise" href={link('bildkarte', 'neu') + (dokument ? `?dok=${dokument.id}&seite=${folie}` : '')}>Bild-Verdecken-Karte anlegen →</a>
        </fieldset>
      )}
      <label className="beschriftung">{f.typ === 'cloze' ? 'Lückentext (Lücken als {{c1::Antwort}} oder Wort unten antippen)'
        : f.typ === 'fall' ? 'Situation (fiktiver Fall, 3–8 Sätze)' : 'Vorderseite / Frage'}
        <textarea ref={vorneFeld} value={f.vorne} rows={f.typ === 'fall' ? 5 : undefined} onChange={(e) => setze({ vorne: e.target.value })} />
        {f.typ === 'fall' && <span className="leise">{PATIENTENDATEN_HINWEIS}</span>}
      </label>
      {f.typ === 'fall' && (
        <>
          {f.fall.map((x, i) => {
            const aendere = (teil: Partial<typeof x>) => setze({ fall: f.fall.map((y, j) => (j === i ? { ...y, ...teil } : y)) });
            return (
              <fieldset key={i} className="feld stapel" data-testid="leitfrage-feld">
                <legend>Leitfrage {i + 1}</legend>
                <label className="beschriftung">Frage
                  <input type="text" value={x.frage} onChange={(e) => aendere({ frage: e.target.value })} />
                </label>
                <label className="beschriftung">Erwartungshorizont (ein Punkt pro Zeile)
                  <textarea value={x.erwartung} onChange={(e) => aendere({ erwartung: e.target.value })} />
                  <span className="leise">{PATIENTENDATEN_HINWEIS}</span>
                </label>
                {f.fall.length > 2 && (
                  <button type="button" className="knopf" onClick={() => setze({ fall: f.fall.filter((_, j) => j !== i) })}>Leitfrage {i + 1} entfernen</button>
                )}
              </fieldset>
            );
          })}
          {f.fall.length < FALL_MAX_LEITFRAGEN && (
            <button type="button" className="knopf" onClick={() => setze({ fall: [...f.fall, { frage: '', erwartung: '' }] })}>Leitfrage hinzufügen</button>
          )}
          <fieldset className="feld">
            <legend>Verwendung</legend>
            <div className="segment" role="radiogroup" aria-label="Verwendung des Falls">
              {([['muendlich', 'Mündliche Prüfung'], ['reflexion', 'Reflexionsgespräch']] as const).map(([w, t]) => (
                <label key={w} className={'segment-teil' + (f.fallArt === w ? ' aktiv' : '')}>
                  <input type="radio" name="fallArt" value={w} checked={f.fallArt === w} onChange={() => setze({ fallArt: w })} />{t}
                </label>
              ))}
            </div>
          </fieldset>
          <SpWahl wert={f.sp} onAendern={(sp) => setze({ sp })} legende="Kompetenzschwerpunkte des Falls (optional, sonst die der Station)" />
        </>
      )}
      {f.typ === 'cloze' && <LueckenTipper text={f.vorne} onText={(t) => setze({ vorne: t })} />}
      {f.typ === 'mc' && (
        <>
          <label className="beschriftung">Antwortmöglichkeiten (eine pro Zeile)
            <textarea value={f.optionen} onChange={(e) => setze({ optionen: e.target.value })} />
          </label>
          <fieldset className="feld"><legend>Richtig ist</legend>
            {optionsListe.map((o, i) => (
              <label key={i} className="schalter">
                <input type="checkbox" checked={f.richtig.includes(i)}
                       onChange={(e) => setze({ richtig: e.target.checked ? [...f.richtig, i] : f.richtig.filter((x) => x !== i) })} />{o}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {f.typ === 'reihenfolge' && (
        <label className="beschriftung">Elemente in richtiger Reihenfolge (eins pro Zeile)
          <textarea value={f.elemente} onChange={(e) => setze({ elemente: e.target.value })} />
        </label>
      )}
      {f.typ === 'zuordnung' && (
        <label className="beschriftung">Paare (eine Zeile je „Element = Gruppe“)
          <textarea value={f.paare} onChange={(e) => setze({ paare: e.target.value })} />
        </label>
      )}
      {(f.typ === 'basic' || f.typ === 'cloze') && (
        <label className="beschriftung">{f.typ === 'basic' ? 'Rückseite / Antwort' : 'Zusatz auf der Rückseite (optional)'}
          <textarea value={f.hinten} onChange={(e) => setze({ hinten: e.target.value })} />
        </label>
      )}
      {f.typ !== 'bildverdecken' && (
        <fieldset className="feld stapel" data-testid="bild-bereich">
          <legend>Bild (optional)</legend>
          <p className="leise" style={{ margin: 0 }}>Zum Beispiel eine Abbildung aus der Unterlage oder ein Foto deiner Skizze. Keine Fotos von Personen oder Patientenunterlagen.</p>
          {hatBild && <KartenBild key={neuesBild?.url ?? karte?.bildId} bildId={neuesBild ? undefined : karte?.bildId} url={neuesBild?.url} />}
          <div className="knopf-reihe">
            <label className="knopf">
              {hatBild ? 'Anderes Bild wählen' : 'Bild oder Foto wählen'}
              <input type="file" accept="image/*" data-testid="karten-bild-datei" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
                     onChange={async (e) => {
                       const d = e.target.files?.[0]; e.target.value = '';
                       if (!d) return;
                       try { bildWaehlen(await dateiZuBild(d)); } catch { setFehler(['Das Bild konnte nicht gelesen werden.']); }
                     }} />
            </label>
            {dokument && !ausschnitt && <button type="button" className="knopf" onClick={() => setAusschnitt(true)}>Ausschnitt aus Folie {folie}</button>}
            {hatBild && <button type="button" className="knopf" onClick={bildEntfernen}>Bild entfernen</button>}
          </div>
          {ausschnitt && dokument && (
            <>
              <AusschnittWahl key={`${dokument.id}#${folie}`} dokumentId={dokument.id} seite={folie} onBild={bildWaehlen} />
              <button type="button" className="knopf" onClick={() => setAusschnitt(false)}>Ausschnitt abbrechen</button>
            </>
          )}
          {hatBild && (
            <label className="schalter">
              <input type="checkbox" checked={f.bildHinten} onChange={(e) => setze({ bildHinten: e.target.checked })} />
              Bild erst nach dem Aufdecken zeigen
            </label>
          )}
        </fieldset>
      )}
      <label className="beschriftung">Hinweis (optional)
        <input type="text" value={f.hinweis} onChange={(e) => setze({ hinweis: e.target.value })} />
      </label>
      <StationsWahl wert={f.station} onWert={(station) => setze({ station })} />
      <label className="beschriftung">Unterlage
        <select value={f.dateiname} onChange={(e) => setze({ dateiname: e.target.value })}>
          <option value="">– ohne Unterlage –</option>
          {f.dateiname && !dokumente.some((d) => d.dateiname === f.dateiname) && <option value={f.dateiname}>{f.dateiname} (nicht importiert)</option>}
          {dokumente.map((d) => <option key={d.id} value={d.dateiname}>{d.titel}</option>)}
        </select>
      </label>
      {f.dateiname && (
        <label className="beschriftung">Folie(n) in der Unterlage
          <input type="text" inputMode="numeric" value={f.seiten} onChange={(e) => setze({ seiten: e.target.value })} />
        </label>
      )}
      {dokument && !breit && <button type="button" className="knopf" onClick={() => setFolieOffen(true)}>Folie zeigen und Text übernehmen</button>}

      <h2>Vorschau</h2>
      <div className="flaeche" data-testid="editor-vorschau">{vorschau && <KartenVorschau karte={vorschau} bildUrl={neuesBild?.url} />}</div>

      {fehler.length > 0 && <ul className="fehler" role="alert">{fehler.map((x) => <li key={x}>{x}</li>)}</ul>}
      {meldung && <p className="erfolg" role="status">{meldung}</p>}
      <div className="knopf-reihe lern-aktionen">
        <button type="button" className="knopf" onClick={() => (history.length > 1 ? history.back() : navigiere(link('karten')))}>{neu ? 'Fertig' : 'Abbrechen'}</button>
        <button type="submit" className="knopf primaer">Speichern</button>
      </div>
    </form>
  );

  return (
    <ZweiSpalten links={formular} rechtsTitel="Folie"
                 rechts={dokument ? <FolienPanel dokument={dokument} seite={folie} onSeite={(n) => setFolie(Math.min(Math.max(1, n), dokument.seiten))} onText={textVonFolie} /> : undefined}
                 rechtsOffen={breit ? !!dokument : folieOffen && !!dokument} onSchliessen={() => setFolieOffen(false)} />
  );
}
