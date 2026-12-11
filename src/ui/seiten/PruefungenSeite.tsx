import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import type { Pruefung, PruefungsArt } from '../../db/typen';
import {
  aktive, effektiveNeueProTag, erzeugeIcs, icsDateiname, lernplan, loeschePruefung, mitSpStoff, naechstePruefung, PRUEFUNGS_ARTEN,
  speicherePruefung, stoffBereit, tageBis, uebernehmePlan, type PruefungsEntwurf,
} from '../../domain/pruefungen';
import { link, navigiere } from '../../router';
import { useFsrsZustaende } from '../daten';
import { herunterladen } from '../dienste/herunterladen';
import { useEinstellungen } from '../hooks';
import { vorgeschlageneSchwerpunkte } from '../../domain/schwerpunkte';
import { SpWahl, spText } from '../komponenten/SpWahl';
import { gruppiereNachModul } from '../../domain/module';

export function countdownText(tage: number): string {
  if (tage === 0) return 'heute';
  if (tage === 1) return 'morgen';
  if (tage > 1) return `in ${tage} Tagen`;
  return tage === -1 ? 'gestern' : `vor ${-tage} Tagen`;
}

export function datumLang(datum: string, uhrzeit?: string): string {
  const [j, m, t] = datum.split('-').map(Number);
  const d = new Date(j!, m! - 1, t!, 12);
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) + (uhrzeit ? `, ${uhrzeit} Uhr` : '');
}

function icsLaden(p: Pruefung[], einzel?: Pruefung) {
  herunterladen({ dateiname: icsDateiname(einzel), mime: 'text/calendar;charset=utf-8', bytes: erzeugeIcs(p, new Date()) });
}

/** Empfehlung „Empfohlen: n neue pro Tag“ mit Knopf „übernehmen“ (für den nächsten Termin). */
export function LernplanEmpfehlung({ pruefung }: { pruefung: Pruefung }) {
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const zustaende = useFsrsZustaende();
  const e = useEinstellungen();
  if (!karten || !zustaende) return null;
  const jetzt = new Date();
  const plan = lernplan(pruefung, karten, zustaende, jetzt);
  if (plan.neuRest === 0) return <p className="leise" data-testid="lernplan">Alle Karten des Stoffs sind eingeführt.</p>;
  const aktiv = e.neuePlan?.pruefungId === pruefung.id && effektiveNeueProTag(e, jetzt) === plan.empfohlen;
  return (
    <div className="knopf-reihe" style={{ alignItems: 'center' }} data-testid="lernplan">
      <span style={{ flex: '1 1 12rem' }}>
        Empfohlen: <strong>{plan.empfohlen} neue pro Tag</strong>
        <span className="leise"> ({plan.neuRest} neue bis {datumLang(plan.bis)})</span>
      </span>
      {aktiv
        ? <span className="leise">✓ übernommen</span>
        : <button type="button" className="knopf" onClick={() => void uebernehmePlan(db, pruefung, plan)}>übernehmen</button>}
    </div>
  );
}

// Prüfungskalender (M11): Liste nach Datum, Countdown, Stoff bereit, Lernplan, .ics.
export function PruefungenSeite() {
  const roh = useLiveQuery(() => db.pruefungen.toArray(), []);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const zustaende = useFsrsZustaende();
  const probe = useLiveQuery(() => db.probeklausuren.orderBy('abgegebenAm').toArray(), []);
  const ablaufUebungen = useLiveQuery(() => db.simulationen.where('art').equals('ablaufplan').count(), [], 0);
  if (!roh || !lernpfade || !karten || !zustaende || !probe) return <section><h1>Prüfungen</h1></section>;
  const pruefungen = roh.map((p) => mitSpStoff(p, lernpfade)); // Stoff inkl. aller Stationen der gewählten SP
  const klausuren = new Map<string, typeof probe>();
  for (const k of probe) if (k.pruefungId) klausuren.set(k.pruefungId, [...(klausuren.get(k.pruefungId) ?? []), k]);
  const jetzt = new Date();
  const liste = aktive(pruefungen).sort((a, b) => a.datum.localeCompare(b.datum) || (a.uhrzeit ?? '').localeCompare(b.uhrzeit ?? ''));
  const naechste = naechstePruefung(pruefungen, jetzt);
  const kommend = liste.filter((p) => tageBis(p.datum, jetzt) >= 0);
  const vorbei = liste.filter((p) => tageBis(p.datum, jetzt) < 0).reverse();

  const eintrag = (p: Pruefung) => {
    const tage = tageBis(p.datum, jetzt);
    const bereit = stoffBereit(p, karten, zustaende, jetzt);
    return (
      <li key={p.id} className="stapel" data-testid="pruefung" style={{ gap: '0.4rem' }}>
        <div className="karten-zeile">
          <div style={{ flex: 1 }}>
            <strong>{p.titel}</strong> <span className="leise">· {PRUEFUNGS_ARTEN[p.art]}{p.schwerpunkte?.length ? ` · ${spText(p.schwerpunkte)}` : ''}</span>
            <div className="leise">{datumLang(p.datum, p.uhrzeit)}{p.ort ? ` · ${p.ort}` : ''} · <span data-testid="countdown">{countdownText(tage)}</span>
              {p.art === 'staatlich_praktisch' && <> · <span data-testid="ablaufplan-geuebt">Ablaufplan geübt: {ablaufUebungen}-mal</span></>}</div>
            {bereit !== null && <div className="leise" data-testid="stoff-bereit">Stoff bereit: {Math.round(bereit * 100)} %</div>}
            {(klausuren.get(p.id) ?? []).length > 0 && (
              <div className="leise" data-testid="klausur-verlauf">Probeklausuren: {(klausuren.get(p.id) ?? []).map((k) => <a key={k.id} href={link('probeklausur', k.id)} style={{ marginRight: '0.5rem' }}>Note {k.note}</a>)}</div>
            )}
            {tage < 0 && (p.ergebnis ? <div>Ergebnis: <strong>{p.ergebnis}</strong></div> : <div className="hinweis" style={{ margin: 0 }}>Ergebnis noch nicht eingetragen.</div>)}
          </div>
          <a className="knopf" href={link('pruefung', p.id)}>Bearbeiten</a>
        </div>
        {p.id === naechste?.id && p.stationIds.length > 0 && <LernplanEmpfehlung pruefung={p} />}
        <div className="knopf-reihe">
          <button type="button" className="knopf" onClick={() => icsLaden([p], p)}>In Kalender (.ics)</button>
          {tage >= 0 && p.stationIds.length > 0 && <a className="knopf" href={link('probeklausur') + `?pruefung=${p.id}`}>Probeklausur</a>}
          {tage >= 0 && p.art === 'staatlich_praktisch' && (
            <>
              <a className="knopf" href={link('praxis') + `?pruefung=${p.id}`}>Ablaufplan</a>
              <a className="knopf" href={link('praxis') + `?pruefung=${p.id}&teil=fallvorstellung`}>Fallvorstellung</a>
              <a className="knopf" href={link('simulation') + `?art=reflexion&pruefung=${p.id}`}>Reflexion</a>
            </>
          )}
          {tage >= 0 && p.art === 'staatlich_muendlich' && <a className="knopf" href={link('simulation') + `?pruefung=${p.id}`}>Simulation</a>}
        </div>
      </li>
    );
  };

  return (
    <section className="stapel">
      <h1>Prüfungen</h1>
      <div className="knopf-reihe">
        <a className="knopf primaer" href={link('pruefung', 'neu')}>Neue Prüfung</a>
        {liste.length > 0 && <button type="button" className="knopf" onClick={() => icsLaden(liste)}>Alle in Kalender (.ics)</button>}
      </div>
      {liste.length === 0 && <p className="leise">Noch keine Termine. Lege Klausuren und Prüfungen an, damit die App den Lernplan danach ausrichtet.</p>}
      {kommend.length > 0 && <><h2>Kommende</h2><ul className="liste gruppiert">{kommend.map(eintrag)}</ul></>}
      {vorbei.length > 0 && <><h2>Vergangene</h2><ul className="liste gruppiert">{vorbei.map(eintrag)}</ul></>}
    </section>
  );
}

function leerEntwurf(): PruefungsEntwurf {
  const in14 = new Date(Date.now() + 14 * 86_400_000);
  const datum = `${in14.getFullYear()}-${String(in14.getMonth() + 1).padStart(2, '0')}-${String(in14.getDate()).padStart(2, '0')}`;
  return { titel: '', art: 'schulklausur', datum, uhrzeit: '', ort: '', notiz: '', stationIds: [], ergebnis: '' };
}

export function PruefungFormularSeite({ id }: { id: string }) {
  const neu = id === 'neu';
  const vorhanden = useLiveQuery(async () => (neu ? null : (await db.pruefungen.get(id)) ?? null), [id]);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), [], []);
  const module = useLiveQuery(() => db.module.toArray(), [], []);
  const [f, setF] = useState<PruefungsEntwurf | null>(null);
  const [fehler, setFehler] = useState<string[]>([]);
  /** Neue schriftliche staatliche Prüfung: Termine der übrigen Klausuren (Phase 3, M18) */
  const [weitere, setWeitere] = useState<Record<number, string>>({});

  if (!f) {
    if (neu) setF(leerEntwurf());
    else if (vorhanden) setF({ ...vorhanden });
    if (vorhanden === null && !neu) return <section><h1>Prüfung</h1><p className="leise">Termin nicht gefunden.</p></section>;
    return <section><h1>{neu ? 'Neue Prüfung' : 'Prüfung bearbeiten'}</h1></section>;
  }
  const setze = (t: Partial<PruefungsEntwurf>) => setF({ ...f, ...t });
  // Staatliche Prüfung: Stoff = alle SP des Prüfungsteils (bzw. der Klausur), änderbar
  const setzeArt = (art: PruefungsArt) => {
    const klausur = art === 'staatlich_schriftlich' ? f.klausur ?? 1 : undefined;
    const sp = art.startsWith('staatlich_') ? vorgeschlageneSchwerpunkte(art, klausur) : f.schwerpunkte;
    setze({ art, klausur, schwerpunkte: sp });
  };
  const setzeKlausur = (k: 1 | 2 | 3) => setze({ klausur: k, schwerpunkte: vorgeschlageneSchwerpunkte('staatlich_schriftlich', k) });
  const mehrereKlausuren = neu && f.art === 'staatlich_schriftlich';
  const andereKlausuren = ([1, 2, 3] as const).filter((k) => k !== (f.klausur ?? 1));
  const gewaehlt = new Set(f.stationIds);
  const schalte = (ids: string[], an: boolean) => setze({ stationIds: an ? [...new Set([...f.stationIds, ...ids])] : f.stationIds.filter((s) => !ids.includes(s)) });
  // Module und Themen: ganze Themen wählen (auch später hinzukommende Stationen); einzelne Stationen bleiben möglich
  const themenGewaehlt = new Set(f.themen ?? []);
  const schalteThemen = (ids: string[], an: boolean) => {
    const themen = an ? [...new Set([...(f.themen ?? []), ...ids])] : (f.themen ?? []).filter((t) => !ids.includes(t));
    // ein gewähltes Thema ersetzt die Einzelwahl seiner Stationen
    const stationIds = an ? f.stationIds.filter((s) => !ids.some((t) => s.startsWith(t + '/'))) : f.stationIds;
    setze({ themen, stationIds });
  };
  const gruppen = gruppiereNachModul(lernpfade, module, (a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  const zurueck = () => (history.length > 1 ? history.back() : navigiere(link('pruefungen')));

  async function speichern() {
    const jetzt = new Date();
    const basisTitel = f!.titel.trim() || (f!.art === 'staatlich_schriftlich' ? 'Schriftliche Prüfung' : '');
    const titel = (k?: number) => (mehrereKlausuren && k ? `${basisTitel.replace(/\s*–\s*Klausur [1-3]$/, '')} – Klausur ${k}` : f!.titel);
    const r = await speicherePruefung(db, { ...f!, titel: titel(f!.klausur ?? 1), id: neu ? undefined : id }, jetzt);
    if (!r.ok) { setFehler(r.fehler); return; }
    if (mehrereKlausuren) {
      for (const k of andereKlausuren) {
        if (!weitere[k]) continue;
        await speicherePruefung(db, { ...f!, titel: titel(k), datum: weitere[k]!, klausur: k, uhrzeit: '',
          schwerpunkte: vorgeschlageneSchwerpunkte('staatlich_schriftlich', k), stationIds: [] }, jetzt);
      }
    }
    navigiere(link('pruefungen'));
  }

  return (
    <form className="stapel" style={{ maxWidth: 760 }} onSubmit={(e) => { e.preventDefault(); void speichern(); }}>
      <h1>{neu ? 'Neue Prüfung' : 'Prüfung bearbeiten'}</h1>
      <label className="beschriftung">Titel
        <input type="text" value={f.titel} onChange={(e) => setze({ titel: e.target.value })} placeholder="z. B. Klausur Verdauungstrakt" />
      </label>
      <label className="beschriftung">Art
        <select value={f.art} onChange={(e) => setzeArt(e.target.value as PruefungsArt)}>
          {Object.entries(PRUEFUNGS_ARTEN).map(([w, t]) => <option key={w} value={w}>{t}</option>)}
        </select>
      </label>
      {f.art === 'staatlich_schriftlich' && (
        <label className="beschriftung">Klausur
          <select value={f.klausur ?? 1} onChange={(e) => setzeKlausur(Number(e.target.value) as 1 | 2 | 3)}>
            {([1, 2, 3] as const).map((k) => <option key={k} value={k}>Klausur {k} ({spText(vorgeschlageneSchwerpunkte('staatlich_schriftlich', k))})</option>)}
          </select>
        </label>
      )}
      <div className="knopf-reihe">
        <label className="beschriftung" style={{ flex: '1 1 10rem' }}>Datum
          <input type="date" value={f.datum} onChange={(e) => setze({ datum: e.target.value })} />
        </label>
        <label className="beschriftung" style={{ flex: '1 1 8rem' }}>Uhrzeit (optional)
          <input type="time" value={f.uhrzeit ?? ''} onChange={(e) => setze({ uhrzeit: e.target.value })} />
        </label>
      </div>
      {mehrereKlausuren && (
        <fieldset className="feld" data-testid="weitere-klausuren">
          <legend>Die anderen Klausuren gleich mit anlegen (optional)</legend>
          <div className="knopf-reihe">
            {andereKlausuren.map((k) => (
              <label key={k} className="beschriftung" style={{ flex: '1 1 10rem' }}>Datum Klausur {k}
                <input type="date" value={weitere[k] ?? ''} onChange={(e) => setWeitere({ ...weitere, [k]: e.target.value })} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="beschriftung">Ort (optional)
        <input type="text" value={f.ort ?? ''} onChange={(e) => setze({ ort: e.target.value })} />
      </label>
      <label className="beschriftung">Notiz (optional)
        <textarea value={f.notiz ?? ''} onChange={(e) => setze({ notiz: e.target.value })} />
      </label>
      <SpWahl wert={f.schwerpunkte ?? []} onAendern={(sp) => setze({ schwerpunkte: sp })}
              legende="Zusätzlich nach Kompetenzschwerpunkten (optional, alle Themen dieser SP)" testid="pruefung-sp" />
      <fieldset className="feld" data-testid="stoff">
        <legend>Stoff: Themen (oder einzelne Stationen)</legend>
        {gruppen.length === 0 && <p className="leise">Noch keine Themen vorhanden.</p>}
        {gruppen.map((g) => {
          const ids = g.themen.map((t) => t.id);
          const modulAn = ids.length > 0 && ids.every((t) => themenGewaehlt.has(t));
          return (
            <div key={g.modul?.id ?? 'ohne'} className="stapel" style={{ gap: '0.25rem', marginBottom: '0.75rem' }} data-testid="stoff-modul">
              {g.modul
                ? <label className="schalter"><input type="checkbox" checked={modulAn} onChange={(e) => schalteThemen(ids, e.target.checked)} /><strong>{g.modul.titel}</strong> (ganzes Modul)</label>
                : gruppen.length > 1 && <strong>Ohne Modul</strong>}
              {g.themen.map((lp) => {
                const themaAn = themenGewaehlt.has(lp.id);
                const einzelne = lp.stationen.filter((s) => gewaehlt.has(`${lp.id}/${s.id}`)).length;
                return (
                  <div key={lp.id} className="stapel" style={{ gap: '0.25rem', paddingLeft: g.modul ? '1.5rem' : 0 }}>
                    <label className="schalter"><input type="checkbox" checked={themaAn} onChange={(e) => schalteThemen([lp.id], e.target.checked)} />{lp.titel}</label>
                    {lp.stationen.length > 0 && !themaAn && (
                      <details style={{ paddingLeft: '1.5rem' }} open={einzelne > 0 || undefined}>
                        <summary className="leise">Einzelne Stationen{einzelne ? ` (${einzelne} gewählt)` : ''}</summary>
                        {lp.stationen.map((s) => {
                          const k = `${lp.id}/${s.id}`;
                          return (
                            <label key={k} className="schalter">
                              <input type="checkbox" checked={gewaehlt.has(k)} onChange={(e) => schalte([k], e.target.checked)} />{s.titel}
                            </label>
                          );
                        })}
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </fieldset>
      <label className="beschriftung">Ergebnis (Note oder Text, nach dem Termin)
        <input type="text" value={f.ergebnis ?? ''} onChange={(e) => setze({ ergebnis: e.target.value })} />
      </label>
      {fehler.length > 0 && <ul className="fehler" role="alert">{fehler.map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="knopf-reihe lern-aktionen">
        {!neu && <button type="button" className="knopf" onClick={async () => { if (confirm('Diesen Termin löschen?')) { await loeschePruefung(db, id, new Date()); navigiere(link('pruefungen')); } }}>Löschen</button>}
        <button type="button" className="knopf" onClick={zurueck}>Abbrechen</button>
        <button type="submit" className="knopf primaer">Speichern</button>
      </div>
    </form>
  );
}
