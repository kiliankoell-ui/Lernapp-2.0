import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../db/db';
import type { Ablaufplan, AblaufplanAbschnitt, Karte, Simulation } from '../../db/typen';
import {
  ABLAUFPLAN_MIN, abschnittsHilfe, ablaufplanGeuebt, erzeugeReihenfolgeKarten, FALLVORSTELLUNG_HINWEISE, FALLVORSTELLUNG_MIN, leereVorlage,
  loescheAblaufplan, neuerAblaufplan, REFLEXION_MIN, speichereAblaufplan, vergleicheMitMuster, verschiebeZeile,
} from '../../domain/ablaufplan';
import { PATIENTENDATEN_HINWEIS } from '../../domain/fall';
import { clozeKlartext } from '../../domain/cloze';
import { restMs, uhrText, vergangenMs } from '../../domain/timer';
import { link, navigiere } from '../../router';
import { useBildschirmAn, useJetzt } from '../zeit';
import { kannAufnehmen, useAufnahme } from './SimulationSeite';

// Praktische Prüfung (Phase 3, M20): Ablaufplan, Übung „90 Minuten“, Fallvorstellung, Reflexion.

const datum = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const neueZeile = (text = '') => ({ id: crypto.randomUUID(), text });
const zeilenAus = (t: string) => t.split('\n').map((z) => z.trim()).filter(Boolean).map((z) => neueZeile(z));

// ---------- Übersicht ----------

export function PraxisSeite({ pruefungId, teil }: { pruefungId?: string | null; teil?: string | null }) {
  const plaene = useLiveQuery(() => db.ablaufplaene.filter((p) => !p.geloescht).toArray(), [], []);
  const sims = useLiveQuery(() => db.simulationen.filter((s) => s.art === 'ablaufplan' || s.art === 'fallvorstellung' || s.art === 'reflexion').toArray(), [], []);
  const pruefung = useLiveQuery(() => (pruefungId ? db.pruefungen.get(pruefungId) : undefined), [pruefungId]);
  const q = pruefungId ? `?pruefung=${pruefungId}` : '';
  const ablauf = plaene.filter((p) => p.art === 'ablaufplan').sort((a, b) => Number(b.muster) - Number(a.muster) || a.titel.localeCompare(b.titel));
  const vortraege = plaene.filter((p) => p.art === 'fallvorstellung').sort((a, b) => a.titel.localeCompare(b.titel));
  useEffect(() => { if (teil) document.getElementById(`teil-${teil}`)?.scrollIntoView(); }, [teil]);
  const verlauf = [...sims].sort((a, b) => b.beendetAm.localeCompare(a.beendetAm)).slice(0, 10);

  return (
    <section className="stapel">
      <h1>Praktische Prüfung</h1>
      <p className="leise">Perioperativer Ablaufplan ({ABLAUFPLAN_MIN} Minuten), Fallvorstellung (≤ {FALLVORSTELLUNG_MIN} Minuten) und
        Reflexionsgespräch (≤ {REFLEXION_MIN} Minuten). Die Durchführung selbst übst du im OP.{pruefung ? ` Für: ${pruefung.titel}.` : ''}</p>
      <p className="hinweis" role="note">{PATIENTENDATEN_HINWEIS}</p>

      <div className="flaeche stapel">
        <h2 style={{ margin: 0 }}>Ablaufpläne</h2>
        <p className="leise" style={{ margin: 0 }} data-testid="ablaufplan-geuebt">Ablaufplan geübt: {ablaufplanGeuebt(sims)}-mal</p>
        {ablauf.length === 0 && <p className="leise">Noch kein Ablaufplan. Lege zuerst einen Muster-Ablaufplan an – damit vergleichst du später deine Übungen.</p>}
        <ul className="liste" data-testid="ablaufplaene">
          {ablauf.map((p) => (
            <li key={p.id} className="karten-zeile">
              <div style={{ flex: 1 }}><a href={link('ablaufplan', p.id)}>{p.titel}</a>
                {p.muster && <> <span className="marke">Muster</span></>}<br /><span className="leise">{p.eingriff}</span></div>
              {p.muster && <a className="knopf" href={link('ablaufplan', p.id, 'ueben') + q}>{ABLAUFPLAN_MIN} Minuten üben</a>}
            </li>
          ))}
        </ul>
        <a className="knopf" href={link('ablaufplan', 'neu') + '?art=ablaufplan'}>Neuer Ablaufplan</a>
      </div>

      <div className="flaeche stapel" id="teil-fallvorstellung">
        <h2 style={{ margin: 0 }}>Fallvorstellung</h2>
        <ul className="liste" data-testid="fallvorstellungen">
          {vortraege.map((p) => (
            <li key={p.id} className="karten-zeile">
              <div style={{ flex: 1 }}><a href={link('ablaufplan', p.id)}>{p.titel}</a><br /><span className="leise">{p.eingriff}</span></div>
              <a className="knopf" href={link('ablaufplan', p.id, 'vortragen') + q}>Vortragen</a>
            </li>
          ))}
        </ul>
        <a className="knopf" href={link('ablaufplan', 'neu') + '?art=fallvorstellung'}>Neue Fallvorstellung</a>
      </div>

      <div className="flaeche stapel">
        <h2 style={{ margin: 0 }}>Reflexionsgespräch</h2>
        <p className="leise" style={{ margin: 0 }}>Fragenkatalog als Fall-Karten (Verwendung „Reflexionsgespräch“), Simulation mit {REFLEXION_MIN} Minuten.</p>
        <div className="knopf-reihe">
          <a className="knopf" href={link('simulation') + '?art=reflexion' + (pruefungId ? `&pruefung=${pruefungId}` : '')}>Reflexion üben</a>
          <a className="knopf" href={link('karte', 'neu') + '?typ=fall&fallArt=reflexion'}>Frage anlegen</a>
        </div>
      </div>

      {verlauf.length > 0 && (
        <>
          <h2>Letzte Übungen</h2>
          <ul className="liste" data-testid="praxis-verlauf">
            {verlauf.map((s) => <li key={s.id}><a href={link('simulation', s.id)}>{s.titel}</a> <span className="leise">· {datum(s.beendetAm)}</span></li>)}
          </ul>
        </>
      )}
    </section>
  );
}

// ---------- Editor ----------

/** Karte suchen und mit einer Zeile verknüpfen */
function KartenWahl({ karten, onWahl, onAbbruch }: { karten: Karte[]; onWahl: (id: string) => void; onAbbruch: () => void }) {
  const [q, setQ] = useState('');
  const treffer = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s.length < 2 ? [] : karten.filter((k) => (k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne).toLowerCase().includes(s)
      || (k.hinten ?? '').toLowerCase().includes(s)).slice(0, 6);
  }, [q, karten]);
  return (
    <div className="flaeche stapel" data-testid="karten-wahl">
      <label className="beschriftung">Karte suchen
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </label>
      {treffer.map((k) => (
        <button key={k.id} type="button" className="knopf" onClick={() => onWahl(k.id)}>{(k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne).slice(0, 80)}</button>
      ))}
      {q.trim().length >= 2 && !treffer.length && <p className="leise" style={{ margin: 0 }}>Keine Karte gefunden.</p>}
      <button type="button" className="knopf" onClick={onAbbruch}>Abbrechen</button>
    </div>
  );
}

const kartenLink = (k?: Karte) => (k ? (k.typ === 'bildverdecken' ? link('bildkarte', k.id) : link('karte', k.id)) : '#');

/** Zeilen eines Abschnitts: am Griff ziehen (Finger, Stift, Maus) oder mit den Pfeilen verschieben */
function AbschnittsZeilen({ abschnitt, plan, karten, onPlan }: {
  abschnitt: AblaufplanAbschnitt; plan: Ablaufplan; karten: Map<string, Karte>; onPlan: (p: Ablaufplan) => void;
}) {
  const liste = useRef<HTMLOListElement>(null);
  const [zug, setZug] = useState<{ von: number; nach: number } | null>(null);
  const zugRef = useRef<{ von: number; nach: number } | null>(null);
  const setzeZug = (z: { von: number; nach: number } | null) => { zugRef.current = z; setZug(z); };
  const [wahl, setWahl] = useState<string | null>(null);
  const setzeZeilen = (zeilen: AblaufplanAbschnitt['zeilen']) =>
    onPlan({ ...plan, abschnitte: plan.abschnitte.map((a) => (a.id === abschnitt.id ? { ...a, zeilen } : a)) });

  function zielIndex(y: number): number {
    const reihen = [...(liste.current?.querySelectorAll<HTMLElement>(':scope > li') ?? [])];
    const i = reihen.findIndex((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
    return i < 0 ? reihen.length - 1 : i;
  }

  return (
    <>
      <ol ref={liste} className="ablauf-zeilen" aria-label={`Zeilen: ${abschnitt.titel}`}>
        {abschnitt.zeilen.map((z, i) => {
          const k = z.karteId ? karten.get(z.karteId) : undefined;
          return (
            <li key={z.id} className={'ablauf-zeile' + (zug?.von === i ? ' zieht' : '') + (zug && zug.nach === i && zug.von !== i ? ' ziel' : '')}
                data-testid="ablauf-zeile">
              <div className="ablauf-zeile-kopf">
                <span className="griff" aria-hidden="true" data-testid="griff"
                      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); setzeZug({ von: i, nach: i }); }}
                      onPointerMove={(e) => { const z = zugRef.current; if (z) setzeZug({ ...z, nach: zielIndex(e.clientY) }); }}
                      onPointerUp={(e) => {
                        const z = zugRef.current;
                        if (z) { setzeZug(null); onPlan(verschiebeZeile(plan, abschnitt.id, z.von, zielIndex(e.clientY))); }
                      }}
                      onPointerCancel={() => setzeZug(null)}>⠿</span>
                <input type="text" value={z.text} aria-label={`${abschnitt.titel}, Zeile ${i + 1}`}
                       onChange={(e) => setzeZeilen(abschnitt.zeilen.map((x) => (x.id === z.id ? { ...x, text: e.target.value } : x)))} />
              </div>
              <div className="knopf-reihe ablauf-zeile-knoepfe">
                <button type="button" className="knopf" aria-label={`Zeile ${i + 1} nach oben`} disabled={i === 0}
                        onClick={() => onPlan(verschiebeZeile(plan, abschnitt.id, i, i - 1))}>↑</button>
                <button type="button" className="knopf" aria-label={`Zeile ${i + 1} nach unten`} disabled={i === abschnitt.zeilen.length - 1}
                        onClick={() => onPlan(verschiebeZeile(plan, abschnitt.id, i, i + 1))}>↓</button>
                {k ? (
                  <>
                    <a className="knopf" href={kartenLink(k)} aria-label={`Verknüpfte Karte öffnen: ${k.vorne.slice(0, 40)}`}>Karte öffnen</a>
                    <button type="button" className="knopf" aria-label={`Verknüpfung von Zeile ${i + 1} lösen`}
                            onClick={() => setzeZeilen(abschnitt.zeilen.map((x) => (x.id === z.id ? { id: x.id, text: x.text } : x)))}>Lösen</button>
                  </>
                ) : (
                  <button type="button" className="knopf" aria-label={`Zeile ${i + 1} mit Karte verknüpfen`} onClick={() => setWahl(z.id)}>Karte …</button>
                )}
                <button type="button" className="knopf gefahr" aria-label={`Zeile ${i + 1} löschen`}
                        onClick={() => setzeZeilen(abschnitt.zeilen.filter((x) => x.id !== z.id))}>✕</button>
              </div>
              {wahl === z.id && (
                <KartenWahl karten={[...karten.values()]} onAbbruch={() => setWahl(null)}
                  onWahl={(id) => { setzeZeilen(abschnitt.zeilen.map((x) => (x.id === z.id ? { ...x, karteId: id } : x))); setWahl(null); }} />
              )}
            </li>
          );
        })}
      </ol>
      <button type="button" className="knopf" onClick={() => setzeZeilen([...abschnitt.zeilen, neueZeile()])}>Zeile hinzufügen: {abschnitt.titel}</button>
    </>
  );
}

/** Druckansicht A4: nur beim Drucken sichtbar */
function Druckansicht({ plan, karten }: { plan: Ablaufplan; karten: Map<string, Karte> }) {
  return (
    <div className="nur-druck druckansicht" aria-hidden="true">
      <h1>{plan.titel}</h1>
      {plan.eingriff && <p><strong>{plan.art === 'fallvorstellung' ? 'Thema' : 'Eingriff (fiktiv)'}:</strong> {plan.eingriff}</p>}
      {plan.abschnitte.map((a) => (
        <section key={a.id} className="druck-abschnitt">
          <h2>{a.titel}</h2>
          <ol>{a.zeilen.map((z) => <li key={z.id}>{z.text}{z.karteId && karten.get(z.karteId) ? <span className="leise"> (Karte)</span> : null}</li>)}</ol>
        </section>
      ))}
      <p className="leise">{PATIENTENDATEN_HINWEIS}</p>
    </div>
  );
}

export function AblaufplanSeite({ id, art, unter, pruefungId, gespeichert: frisch }: {
  id: string; art?: string | null; unter?: string; pruefungId?: string | null; gespeichert?: boolean;
}) {
  const neu = id === 'neu';
  const gespeichert = useLiveQuery(async () => (neu ? null : (await db.ablaufplaene.get(id)) ?? null), [id]);
  if (unter === 'ueben' && gespeichert) return <AblaufplanUebung muster={gespeichert} pruefungId={pruefungId ?? undefined} />;
  if (unter === 'vortragen' && gespeichert) return <Vortragen plan={gespeichert} pruefungId={pruefungId ?? undefined} />;
  if (!neu && gespeichert === undefined) return <section><h1>Ablaufplan</h1></section>;
  if (!neu && (!gespeichert || gespeichert.geloescht)) return <section><h1>Ablaufplan</h1><p className="leise">Nicht gefunden.</p></section>;
  return <AblaufplanEditor start={gespeichert ?? neuerAblaufplan(art === 'fallvorstellung' ? 'fallvorstellung' : 'ablaufplan', new Date())} neu={neu} frisch={frisch} />;
}

function AblaufplanEditor({ start, neu, frisch }: { start: Ablaufplan; neu: boolean; frisch?: boolean }) {
  const [plan, setPlan] = useState<Ablaufplan>(start);
  const [geaendert, setGeaendert] = useState(neu);
  const [meldung, setMeldung] = useState(frisch ? 'Gespeichert.' : '');
  const kartenListe = useLiveQuery(() => db.karten.filter((k) => k.status !== 'verworfen').toArray(), [], []);
  const karten = useMemo(() => new Map(kartenListe.map((k) => [k.id, k])), [kartenListe]);
  const fall = plan.art === 'fallvorstellung';
  const aendere = (p: Ablaufplan) => { setPlan(p); setGeaendert(true); setMeldung(''); };

  async function speichern() {
    const p = await speichereAblaufplan(db, plan, new Date());
    setPlan(p);
    setGeaendert(false);
    setMeldung('Gespeichert.');
    if (neu) navigiere(link('ablaufplan', p.id) + '?gespeichert=1');
  }
  async function reihenfolge() {
    if (geaendert) await speichern();
    const b = await erzeugeReihenfolgeKarten(db, plan, new Date());
    setMeldung(b.neu || b.aktualisiert
      ? `${b.neu} neue und ${b.aktualisiert} aktualisierte Reihenfolge-Karten in der Prüf-Warteschlange.`
      : 'Keine neuen Reihenfolge-Karten (Abschnitte brauchen mindestens 2 Zeilen; unveränderte gibt es schon).');
  }
  async function loeschen() {
    if (!confirm(`„${plan.titel}“ löschen?`)) return;
    await loescheAblaufplan(db, plan.id, new Date());
    navigiere(link('praxis'));
  }

  return (
    <>
      <form className="stapel nicht-drucken" onSubmit={(e) => { e.preventDefault(); void speichern(); }} style={{ maxWidth: 860 }}>
        <h1>{fall ? 'Fallvorstellung' : 'Ablaufplan'}{neu ? ' anlegen' : ''}</h1>
        <p className="hinweis" role="note"><strong>{PATIENTENDATEN_HINWEIS}</strong></p>
        <label className="beschriftung">Titel
          <input type="text" value={plan.titel} onChange={(e) => aendere({ ...plan, titel: e.target.value })} />
        </label>
        <label className="beschriftung">{fall ? 'Thema der Fallvorstellung' : 'Eingriff (fiktiv)'}
          <input type="text" value={plan.eingriff} onChange={(e) => aendere({ ...plan, eingriff: e.target.value })} />
          <span className="leise">{PATIENTENDATEN_HINWEIS}</span>
        </label>
        {!fall && (
          <label className="schalter"><input type="checkbox" checked={plan.muster} onChange={(e) => aendere({ ...plan, muster: e.target.checked })} />
            Muster-Ablaufplan (Vorlage für die {ABLAUFPLAN_MIN}-Minuten-Übung)</label>
        )}
        {plan.abschnitte.map((a) => (
          <fieldset key={a.id} className="feld stapel" data-testid="ablauf-abschnitt" data-abschnitt={a.id}>
            <legend><strong>{a.titel}</strong></legend>
            {abschnittsHilfe(plan.art, a.id) && <p className="leise" style={{ margin: 0 }}>{abschnittsHilfe(plan.art, a.id)}</p>}
            <AbschnittsZeilen abschnitt={a} plan={plan} karten={karten} onPlan={aendere} />
          </fieldset>
        ))}
        {meldung && <p className="erfolg" role="status">{meldung}</p>}
        <div className="knopf-reihe">
          <button type="button" className="knopf" onClick={() => window.print()}>Drucken</button>
          {!fall && <button type="button" className="knopf" onClick={() => void reihenfolge()}>Reihenfolge üben (Karten erzeugen)</button>}
          {!neu && fall && <a className="knopf" href={link('ablaufplan', plan.id, 'vortragen')}>Vortragen</a>}
          {!neu && !fall && plan.muster && <a className="knopf" href={link('ablaufplan', plan.id, 'ueben')}>{ABLAUFPLAN_MIN} Minuten üben</a>}
          {!neu && <button type="button" className="knopf gefahr" onClick={() => void loeschen()}>Löschen</button>}
        </div>
        <div className="knopf-reihe lern-aktionen">
          <a className="knopf" href={link('praxis')}>Zurück</a>
          <button type="submit" className="knopf primaer" disabled={!geaendert}>Speichern</button>
        </div>
      </form>
      <Druckansicht plan={plan} karten={karten} />
    </>
  );
}

// ---------- Übung „90 Minuten“ ----------

function AblaufplanUebung({ muster, pruefungId }: { muster: Ablaufplan; pruefungId?: string }) {
  const [start] = useState(() => Date.now());
  const ende = start + ABLAUFPLAN_MIN * 60_000;
  const [texte, setTexte] = useState<Record<string, string>>({});
  const [abgegeben, setAbgegeben] = useState(false);
  const jetzt = useJetzt(!abgegeben);
  useBildschirmAn(!abgegeben);
  const rest = restMs(ende, jetzt);

  async function abgeben() {
    if (abgegeben) return;
    setAbgegeben(true);
    const versuch: AblaufplanAbschnitt[] = leereVorlage(muster).map((a) => ({ ...a, zeilen: zeilenAus(texte[a.id] ?? '') }));
    const { vergleich, anteil } = vergleicheMitMuster(muster, versuch);
    const jetztIso = new Date().toISOString();
    const sim: Simulation = {
      id: crypto.randomUUID(), art: 'ablaufplan', titel: `Ablaufplan: ${muster.titel}`, begonnenAm: new Date(start).toISOString(), beendetAm: jetztIso,
      dauerMin: ABLAUFPLAN_MIN, schwerpunkte: [], fragen: [], ablaufplanId: muster.id, vergleich, anteil, geaendertAm: jetztIso,
      ...(pruefungId ? { pruefungId } : {}),
    };
    await db.simulationen.put(sim);
    navigiere(link('simulation', sim.id));
  }
  useEffect(() => { if (rest <= 0) void abgeben(); }, [rest]);

  return (
    <section className="stapel">
      <div className="pdf-leiste" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>Ablaufplan üben</h1>
        <span className="zahl" role="timer" aria-label="Restzeit" data-testid="uebung-restzeit">{uhrText(rest)}</span>
      </div>
      <p className="leise">Schreibe den perioperativen Ablaufplan aus dem Gedächtnis{muster.eingriff ? ` – ${muster.eingriff}` : ''}. Eine Zeile je Schritt.
        Danach wird mit dem Muster „{muster.titel}“ verglichen.</p>
      {muster.abschnitte.map((a) => (
        <label key={a.id} className="beschriftung">{a.titel}
          <span className="leise">{abschnittsHilfe(muster.art, a.id)}</span>
          <textarea rows={5} value={texte[a.id] ?? ''} onChange={(e) => setTexte({ ...texte, [a.id]: e.target.value })} />
          <span className="leise">{PATIENTENDATEN_HINWEIS}</span>
        </label>
      ))}
      <div className="knopf-reihe lern-aktionen">
        <a className="knopf" href={link('praxis')}>Abbrechen</a>
        <button type="button" className="knopf primaer gross" disabled={abgegeben} onClick={() => void abgeben()}>Abgeben und vergleichen</button>
      </div>
    </section>
  );
}

// ---------- Fallvorstellung vortragen ----------

function Vortragen({ plan, pruefungId }: { plan: Ablaufplan; pruefungId?: string }) {
  const [simId] = useState(() => crypto.randomUUID());
  const [start] = useState(() => Date.now());
  const [fertig, setFertig] = useState(false);
  const jetzt = useJetzt(!fertig);
  useBildschirmAn(!fertig);
  const aufnahme = useAufnahme(simId);
  const vergangen = vergangenMs(start, jetzt);
  const rest = restMs(start + FALLVORSTELLUNG_MIN * 60_000, jetzt);
  const minuten = vergangen / 60_000;
  const hinweis = minuten >= FALLVORSTELLUNG_MIN ? 'Die Zeit ist um – komm zum Schluss.'
    : minuten >= FALLVORSTELLUNG_HINWEISE[1]! ? 'Noch 1 Minute.'
      : minuten >= FALLVORSTELLUNG_HINWEISE[0]! ? 'Noch 5 Minuten.' : '';

  async function beenden() {
    aufnahme.stoppe();
    setFertig(true);
    const ende = new Date().toISOString();
    await db.simulationen.put({
      id: simId, art: 'fallvorstellung', titel: `Fallvorstellung: ${plan.titel}`, begonnenAm: new Date(start).toISOString(), beendetAm: ende,
      dauerMin: FALLVORSTELLUNG_MIN, schwerpunkte: [], fragen: [], ablaufplanId: plan.id, anteil: 1, geaendertAm: ende,
      ...(pruefungId ? { pruefungId } : {}),
    });
    // Aufnahme wird asynchron gespeichert – kurz warten, damit sie in der Auswertung erscheint
    setTimeout(() => navigiere(link('simulation', simId)), 300);
  }
  async function abbrechen() {
    aufnahme.stoppe();
    setFertig(true);
    setTimeout(() => void db.aufnahmen.where('simulationId').equals(simId).delete(), 300);
    navigiere(link('praxis'));
  }

  return (
    <section className="stapel vortrag">
      <div className="pdf-leiste" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>{plan.titel}</h1>
        <span className="zahl" role="timer" aria-label="Restzeit" data-testid="vortrag-restzeit">{uhrText(rest)}</span>
      </div>
      <p className={hinweis ? 'hinweis' : 'leise'} role="status" data-testid="vortrag-hinweis">{hinweis || `Bis zu ${FALLVORSTELLUNG_MIN} Minuten. Hinweise nach 15 und 19 Minuten.`}</p>
      {plan.abschnitte.filter((a) => a.zeilen.length).map((a) => (
        <div key={a.id} className="flaeche">
          <h2 style={{ margin: '0 0 0.3rem' }}>{a.titel}</h2>
          <ul className="stichpunkte">{a.zeilen.map((z) => <li key={z.id}>{z.text}</li>)}</ul>
        </div>
      ))}
      {kannAufnehmen() && (
        <div className="knopf-reihe">
          {!aufnahme.laeuft
            ? <button type="button" className="knopf" onClick={() => void aufnahme.starte(`vortrag/${plan.id}`)}>Aufnahme starten</button>
            : <button type="button" className="knopf gefahr" onClick={aufnahme.stoppe}>Aufnahme beenden <span aria-hidden="true">●</span></button>}
          <span className="leise">Aufnahmen bleiben nur auf diesem Gerät.</span>
        </div>
      )}
      {aufnahme.fehler && <p className="fehler" role="alert">{aufnahme.fehler}</p>}
      <div className="knopf-reihe lern-aktionen">
        <button type="button" className="knopf" onClick={() => void abbrechen()}>Abbrechen</button>
        <button type="button" className="knopf primaer gross" disabled={fertig} onClick={() => void beenden()}>Vortrag beenden</button>
      </div>
    </section>
  );
}
