import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { ZeigerFilter } from '../zeiger';
import { db } from '../../db/db';
import type { Karte, Verdeckung } from '../../db/typen';
import { grossGenug, naechsteVerdeckungsId, rechteckAus, speichereBild, verschiebe, zielMasse } from '../../domain/bilder';
import { EIGENE_LERNPFAD, erstelleKarte, speichereKarte, type KartenEntwurf } from '../../domain/karten';
import { link, navigiere } from '../../router';
import { useBildUrl } from '../daten';
import { BildFlaeche } from '../komponenten/BildFlaeche';
import { PdfSeite } from '../komponenten/PdfSeite';
import { stationsTeile, StationsWahl } from '../komponenten/StationsWahl';

/** Neues, noch nicht gespeichertes Bild */
interface NeuesBild { url: string; daten: ArrayBuffer; mime: string; breite: number; hoehe: number }
type Rechteck = Omit<Verdeckung, 'id'>;

const STANDARD_FRAGE = 'Was ist hier verdeckt?';

function leinwandZuBild(quelle: CanvasImageSource, sx: number, sy: number, sb: number, sh: number): Promise<NeuesBild> {
  const ziel = zielMasse(sb, sh);
  const c = document.createElement('canvas');
  c.width = ziel.breite;
  c.height = ziel.hoehe;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(quelle, sx, sy, sb, sh, 0, 0, c.width, c.height);
  const blobAls = (typ: string) => new Promise<Blob | null>((ok) => c.toBlob(ok, typ, 0.85));
  return (async () => {
    // WebP, wo verfügbar (Safari liefert stattdessen PNG → dann JPEG)
    let blob = await blobAls('image/webp');
    if (!blob || blob.type !== 'image/webp') blob = await blobAls('image/jpeg');
    if (!blob) throw new Error('Bild konnte nicht erzeugt werden.');
    return { url: URL.createObjectURL(blob), daten: await blob.arrayBuffer(), mime: blob.type, breite: c.width, hoehe: c.height };
  })();
}

async function dateiZuBild(datei: File): Promise<NeuesBild> {
  const url = URL.createObjectURL(datei);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await leinwandZuBild(img, 0, 0, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Relative Koordinaten (0–1) eines Zeigers innerhalb eines Elements */
function relativ(e: { clientX: number; clientY: number }, el: Element) {
  const r = el.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
}

function fange(e: RPointerEvent) {
  try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* ältere Browser */ }
}

/** Rahmen auf der PDF-Seite aufziehen → Ausschnitt. */
function AusschnittWahl({ dokumentId, seite, onBild }: { dokumentId: string; seite: number; onBild: (b: NeuesBild) => void }) {
  const dokument = useLiveQuery(() => db.dokumente.get(dokumentId), [dokumentId]);
  const leinwand = useRef<HTMLCanvasElement | null>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [rahmen, setRahmen] = useState<Rechteck | null>(null);
  const filter = useRef(new ZeigerFilter());
  if (!dokument) return null;

  const unten = (e: RPointerEvent<HTMLDivElement>) => {
    if (filter.current.unten(e) === 'ignoriert') return;
    fange(e); const p = relativ(e, e.currentTarget); setStart(p); setRahmen(rechteckAus(p.x, p.y, p.x, p.y));
  };
  const bewegt = (e: RPointerEvent<HTMLDivElement>) => {
    if (filter.current.bewegt(e) && start) { const p = relativ(e, e.currentTarget); setRahmen(rechteckAus(start.x, start.y, p.x, p.y)); }
  };
  const oben = (e: RPointerEvent<HTMLDivElement>) => {
    if (!filter.current.oben(e)) return;
    if (start && e.type === 'pointerup') { const p = relativ(e, e.currentTarget); setRahmen(rechteckAus(start.x, start.y, p.x, p.y)); }
    setStart(null);
  };

  async function uebernehmen() {
    const c = leinwand.current;
    const r = rahmen && grossGenug(rahmen) ? rahmen : { x: 0, y: 0, b: 1, h: 1 };
    if (!c) return;
    onBild(await leinwandZuBild(c, r.x * c.width, r.y * c.height, r.b * c.width, r.h * c.height));
  }

  return (
    <div className="stapel">
      <p className="leise" style={{ margin: 0 }}>Ziehe mit Finger, Stift oder Maus einen Rahmen um die Abbildung (Folie {seite}).</p>
      <PdfSeite dokument={dokument} seite={seite} onLeinwand={(c) => { leinwand.current = c; }}
        ueberlagerung={
          <div className="ausschnitt-ebene" data-testid="ausschnitt-ebene" onPointerDown={unten} onPointerMove={bewegt} onPointerUp={oben} onPointerCancel={oben}>
            {rahmen && <div className="ziehrahmen" style={{ left: `${rahmen.x * 100}%`, top: `${rahmen.y * 100}%`, width: `${rahmen.b * 100}%`, height: `${rahmen.h * 100}%` }} />}
          </div>
        } />
      <button type="button" className="knopf primaer" onClick={() => void uebernehmen()}>
        {rahmen && grossGenug(rahmen) ? 'Ausschnitt übernehmen' : 'Ganze Folie übernehmen'}
      </button>
    </div>
  );
}

/** Rechtecke zeichnen (auf freier Fläche ziehen), verschieben (Rechteck ziehen), auswählen (antippen). */
function RechteckEditor({ url, bildId, liste, onListe, gewaehlt, onWahl }: {
  url?: string; bildId?: string; liste: Verdeckung[]; onListe: (l: Verdeckung[]) => void; gewaehlt?: string; onWahl: (id?: string) => void;
}) {
  const zug = useRef<{ art: 'neu'; x: number; y: number } | { art: 'schieben'; id: string; x: number; y: number; start: Verdeckung } | null>(null);
  const [entwurf, setEntwurf] = useState<Rechteck | null>(null);
  const flaeche = useRef<HTMLDivElement>(null);
  const filter = useRef(new ZeigerFilter());

  function unten(e: RPointerEvent<HTMLDivElement>) {
    if (!flaeche.current) return;
    e.preventDefault();
    const annahme = filter.current.unten(e);
    if (annahme === 'ignoriert') return;
    // Handballen kam vor dem Stift und hat schon ein Rechteck verschoben → zurücksetzen
    const vorher = zug.current;
    if (annahme === 'ersetzt' && vorher?.art === 'schieben') liste = liste.map((v) => (v.id === vorher.id ? vorher.start : v));
    if (annahme === 'ersetzt') onListe(liste);
    fange(e);
    const p = relativ(e, flaeche.current);
    const id = (e.target as Element).closest<HTMLElement>('.verdeckung-rahmen')?.dataset.id;
    const v = id ? liste.find((x) => x.id === id) : undefined;
    if (v) { zug.current = { art: 'schieben', id: v.id, x: p.x, y: p.y, start: v }; onWahl(v.id); return; }
    zug.current = { art: 'neu', x: p.x, y: p.y };
    setEntwurf(rechteckAus(p.x, p.y, p.x, p.y));
  }
  function bewegt(e: RPointerEvent<HTMLDivElement>) {
    const z = zug.current;
    if (!filter.current.bewegt(e) || !z || !flaeche.current) return;
    const p = relativ(e, flaeche.current);
    if (z.art === 'neu') setEntwurf(rechteckAus(z.x, z.y, p.x, p.y));
    else onListe(liste.map((v) => (v.id === z.id ? verschiebe(z.start, p.x - z.x, p.y - z.y) : v)));
  }
  function oben(e: RPointerEvent<HTMLDivElement>) {
    if (!filter.current.oben(e)) return;
    const z = zug.current;
    zug.current = null;
    // Endmaß aus dem pointerup selbst: der letzte pointermove ist evtl. noch nicht gerendert (WebKit)
    const p = flaeche.current && e.type === 'pointerup' ? relativ(e, flaeche.current) : null;
    const fertig = z?.art === 'neu' ? (p ? rechteckAus(z.x, z.y, p.x, p.y) : entwurf) : null;
    if (z?.art === 'schieben' && p) onListe(liste.map((v) => (v.id === z.id ? verschiebe(z.start, p.x - z.x, p.y - z.y) : v)));
    if (z?.art === 'neu' && fertig) {
      if (grossGenug(fertig)) {
        const neu: Verdeckung = { ...fertig, id: naechsteVerdeckungsId(liste), text: '' };
        onListe([...liste, neu]);
        onWahl(neu.id);
      } else onWahl(undefined);
    }
    setEntwurf(null);
  }

  return (
    <BildFlaeche url={url} bildId={bildId} verdeckungen={liste} alt="Bild für die Karte" flaecheRef={flaeche}
      flaecheProps={{ onPointerDown: unten, onPointerMove: bewegt, onPointerUp: oben, onPointerCancel: oben, 'data-testid': 'rechteck-flaeche' } as React.HTMLAttributes<HTMLDivElement>}
      rechteck={(v, nr) => (
        <div className={'deckel ' + (v.id === gewaehlt ? 'gewaehlt' : 'rahmen')} data-testid="rechteck"><span className="nr">{nr}</span></div>
      )}
      kinder={entwurf && <div className="ziehrahmen" style={{ left: `${entwurf.x * 100}%`, top: `${entwurf.y * 100}%`, width: `${entwurf.b * 100}%`, height: `${entwurf.h * 100}%` }} />} />
  );
}

export function BildKarteEditorSeite({ id, query }: { id: string; query: URLSearchParams }) {
  const neu = id === 'neu';
  const karte = useLiveQuery(async (): Promise<Karte | null> => (neu ? null : (await db.karten.get(id)) ?? null), [id]);
  const dokId = query.get('dok') ?? '';
  const dokument = useLiveQuery(() => (dokId ? db.dokumente.get(dokId) : undefined), [dokId]);
  const [seite, setSeite] = useState(Number(query.get('seite') ?? '') || 1);
  const [neuesBild, setNeuesBild] = useState<NeuesBild | null>(null);
  const [liste, setListe] = useState<Verdeckung[]>([]);
  const [gewaehlt, setGewaehlt] = useState<string>();
  const [modus, setModus] = useState<'eins' | 'alle'>('eins');
  const [frage, setFrage] = useState(STANDARD_FRAGE);
  const [station, setStation] = useState(query.get('station') ?? `${EIGENE_LERNPFAD.id}/${EIGENE_LERNPFAD.stationen[0]!.id}`);
  const [dateiname, setDateiname] = useState('');
  const [seiten, setSeiten] = useState('');
  const [fehler, setFehler] = useState<string[]>([]);
  const [meldung, setMeldung] = useState('');
  const [geladen, setGeladen] = useState(false);
  const gespeicherteUrl = useBildUrl(neuesBild ? undefined : karte?.bildId);

  useEffect(() => {
    if (geladen) return;
    if (karte) {
      setListe(karte.verdeckungen ?? []); setModus(karte.modus ?? 'eins'); setFrage(karte.vorne);
      setStation(`${karte.lernpfadId}/${karte.stationId}`); setDateiname(karte.quelle.dokumentDateiname); setSeiten(karte.quelle.seiten.join(', '));
      setGeladen(true);
    } else if (neu && (!dokId || dokument !== undefined)) {
      if (dokument) { setDateiname(dokument.dateiname); setSeiten(String(seite)); }
      setGeladen(true);
    }
  }, [karte, neu, dokId, dokument, seite, geladen]);

  useEffect(() => () => { if (neuesBild) URL.revokeObjectURL(neuesBild.url); }, [neuesBild]);

  const hatBild = !!neuesBild || !!karte?.bildId;
  const vorschauKarte = useMemo(() => liste, [liste]);

  if (!neu && karte === null) return <section><h1>Bild-Karte</h1><p className="leise">Karte nicht gefunden.</p></section>;
  if (!geladen) return <section><h1>{neu ? 'Neue Bild-Verdecken-Karte' : 'Bild-Karte bearbeiten'}</h1></section>;

  function bildGewaehlt(b: NeuesBild) {
    setNeuesBild(b);
    setListe([]);
    setGewaehlt(undefined);
    if (dokument) { setDateiname(dokument.dateiname); setSeiten(String(seite)); }
  }

  async function speichern() {
    const jetzt = new Date();
    let bildId = karte?.bildId;
    if (neuesBild) {
      const b = await speichereBild(db, { daten: neuesBild.daten, mime: neuesBild.mime, breite: neuesBild.breite, hoehe: neuesBild.hoehe }, jetzt);
      bildId = b.id;
    }
    const { lernpfadId, stationId } = stationsTeile(station);
    const e: KartenEntwurf = {
      typ: 'bildverdecken', vorne: frage, lernpfadId, stationId, bildId, modus,
      verdeckungen: liste.map((v) => ({ ...v, text: v.text?.trim() || undefined })),
      quelle: { dokumentDateiname: dateiname, seiten: dateiname ? seiten.split(/[,\s]+/).filter(Boolean).map(Number) : [] },
    };
    if (neu) {
      const r = await erstelleKarte(db, e, jetzt);
      if (!r.ok) { if (neuesBild && bildId) await db.bilder.delete(bildId); setFehler(r.fehler); return; }
      setFehler([]);
      setMeldung(`Karte gespeichert (${liste.length} ${liste.length === 1 ? 'Abfrage' : 'Abfragen'}). Sie ist sofort lernbar.`);
      setNeuesBild(null); setListe([]); setGewaehlt(undefined);
    } else {
      const fe = await speichereKarte(db, id, e, jetzt);
      if (fe.length) { if (neuesBild && bildId) await db.bilder.delete(bildId); setFehler(fe); return; }
      // Altes Bild aufräumen, wenn es ersetzt wurde und keine andere Karte es nutzt
      if (neuesBild && karte?.bildId && karte.bildId !== bildId && (await db.karten.filter((k) => k.bildId === karte.bildId).count()) === 0) {
        await db.bilder.delete(karte.bildId);
      }
      history.length > 1 ? history.back() : navigiere(link('karten'));
    }
  }

  const aktuell = liste.find((v) => v.id === gewaehlt);
  return (
    <form className="stapel" style={{ maxWidth: 900 }} onSubmit={(e) => { e.preventDefault(); void speichern(); }}>
      <h1>{neu ? 'Neue Bild-Verdecken-Karte' : 'Bild-Karte bearbeiten'}</h1>
      <p className="hinweis" role="note"><strong>Keine Patientendaten eintragen.</strong> Keine Fotos von Personen oder Patientenunterlagen.</p>

      <h2>1. Bild</h2>
      {!neuesBild && dokument && (
        <>
          <div className="knopf-reihe">
            <button type="button" className="knopf" disabled={seite <= 1} onClick={() => setSeite(seite - 1)} aria-label="Vorherige Folie">‹</button>
            <span style={{ alignSelf: 'center' }}>Folie {seite} von {dokument.seiten}</span>
            <button type="button" className="knopf" disabled={seite >= dokument.seiten} onClick={() => setSeite(seite + 1)} aria-label="Nächste Folie">›</button>
          </div>
          {(!hatBild || neu) && <AusschnittWahl key={seite} dokumentId={dokument.id} seite={seite} onBild={bildGewaehlt} />}
        </>
      )}
      <label className="knopf">
        {hatBild ? 'Anderes Bild oder Foto wählen' : 'Bild oder Foto vom Gerät wählen'}
        <input type="file" accept="image/*" data-testid="bild-datei" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
               onChange={async (e) => { const d = e.target.files?.[0]; e.target.value = ''; if (d) { try { bildGewaehlt(await dateiZuBild(d)); } catch { setFehler(['Das Bild konnte nicht gelesen werden.']); } } }} />
      </label>
      {neuesBild && dokument && <button type="button" className="knopf" onClick={() => { setNeuesBild(null); setListe([]); }}>Anderen Ausschnitt wählen</button>}

      {hatBild && (
        <>
          <h2>2. Beschriftungen verdecken</h2>
          <p className="leise" style={{ margin: 0 }}>Ziehe Rechtecke über die Beschriftungen. Jedes Rechteck wird eine eigene Abfrage. Rechteck ziehen = verschieben.</p>
          <RechteckEditor url={neuesBild?.url ?? gespeicherteUrl} liste={vorschauKarte} onListe={setListe} gewaehlt={gewaehlt} onWahl={setGewaehlt} />
          {liste.length > 0 && (
            <ol className="stapel" style={{ paddingLeft: '1.5rem' }} data-testid="rechteck-liste">
              {liste.map((v, i) => (
                <li key={v.id} className={v.id === gewaehlt ? 'gewaehlt-zeile' : undefined}>
                  <div className="knopf-reihe" style={{ alignItems: 'center' }}>
                    <input type="text" style={{ flex: '1 1 12rem' }} aria-label={`Antwort für Rechteck ${i + 1}`} placeholder="Antwort (z. B. Fachbegriff)"
                           value={v.text ?? ''} onFocus={() => setGewaehlt(v.id)}
                           onChange={(e) => setListe(liste.map((x) => (x.id === v.id ? { ...x, text: e.target.value } : x)))} />
                    <button type="button" className="knopf" aria-label={`Rechteck ${i + 1} löschen`}
                            onClick={() => { setListe(liste.filter((x) => x.id !== v.id)); setGewaehlt(undefined); }}>Löschen</button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {aktuell && <p className="leise" style={{ margin: 0 }}>Ausgewählt: Rechteck {liste.indexOf(aktuell) + 1}</p>}

          <h2>3. Abfrage</h2>
          <fieldset className="feld">
            <legend>Modus</legend>
            <div className="segment" role="radiogroup" aria-label="Modus">
              {([['eins', 'Eins verdecken, Rest sichtbar'], ['alle', 'Alle verdecken, eins abfragen']] as const).map(([w, t]) => (
                <label key={w} className={'segment-teil' + (modus === w ? ' aktiv' : '')}>
                  <input type="radio" name="modus" value={w} checked={modus === w} onChange={() => setModus(w)} />{t}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="beschriftung">Frage
            <input type="text" value={frage} onChange={(e) => setFrage(e.target.value)} />
          </label>
          <StationsWahl wert={station} onWert={setStation} />
          {dateiname && (
            <label className="beschriftung">Quelle: {dateiname}, Folie(n)
              <input type="text" inputMode="numeric" value={seiten} onChange={(e) => setSeiten(e.target.value)} />
            </label>
          )}
        </>
      )}

      {fehler.length > 0 && <ul className="fehler" role="alert">{fehler.map((x) => <li key={x}>{x}</li>)}</ul>}
      {meldung && <p className="erfolg" role="status">{meldung}</p>}
      <div className="knopf-reihe lern-aktionen">
        <button type="button" className="knopf" onClick={() => (history.length > 1 ? history.back() : navigiere(link('karten')))}>{neu ? 'Fertig' : 'Abbrechen'}</button>
        <button type="submit" className="knopf primaer" disabled={!hatBild}>Speichern</button>
      </div>
    </form>
  );
}
