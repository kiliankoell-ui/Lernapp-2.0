import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import type { Karte, Lernpfad, Modul } from '../../db/typen';
import { GESCHAFFT_AB, lernpfadFortschritt } from '../../domain/fortschritt';
import {
  aendereModul, aktiveModule, benenneThemaUm, dokumentThemaId, gruppiereNachModul, legeModulAn, legeThemaAn, legeThemenZusammen,
  loescheModul, ordneThemaZu, sichtbareThemen,
} from '../../domain/module';
import { schwerpunkt, spFreieTexte, spNummern } from '../../domain/schwerpunkte';
import { link, navigiere } from '../../router';
import { useFsrsZustaende } from '../daten';
import { SpWahl, spText } from '../komponenten/SpWahl';

// Module und Themen (2026-12-11, Kilian): „Lernpfad“ zeigt Module mit ihren Themen; ein Thema öffnet seine Stationen.
// „Heute“ lernt weiter über alle Themen hinweg.

const lernenThema = (id: string) => link('lernen') + '?modus=thema&thema=' + encodeURIComponent(id);
export const themaLink = (id: string) => link('thema') + '?id=' + encodeURIComponent(id);

/** Lernpfade mit Lernkarten vor reinen Fall-/Reflexionspfaden (Prüfungsübung), sonst nach Titel */
function sortierung(karten: Karte[]) {
  const nurFaelle = new Map<string, boolean>();
  for (const k of karten) nurFaelle.set(k.lernpfadId, (nurFaelle.get(k.lernpfadId) ?? true) && k.typ === 'fall');
  return (a: Lernpfad, b: Lernpfad) => Number(nurFaelle.get(a.id) ?? false) - Number(nurFaelle.get(b.id) ?? false)
    || a.titel.localeCompare(b.titel, 'de', { numeric: true });
}

function spZeile(lp: Pick<Lernpfad, 'schwerpunkte'>) {
  return [...spNummern(lp.schwerpunkte).map((n) => `SP ${n} ${schwerpunkt(n)!.kurztitel}`), ...spFreieTexte(lp.schwerpunkte)].join(' · ');
}

export function LernpfadSeite() {
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const module = useLiveQuery(() => db.module.toArray(), []);
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const zustaende = useFsrsZustaende();
  if (!lernpfade || !karten || !zustaende || !module) return <section><h1>Lernpfad</h1></section>;
  const jetzt = new Date();

  const schwach = karten.filter((k) => k.schwaeche && k.status === 'geprueft');
  const gruppen = gruppiereNachModul(lernpfade, module, sortierung(karten));
  const nurOhneModul = gruppen.length === 1 && !gruppen[0]!.modul;
  return (
    <section className="stapel">
      <h1>Lernpfad</h1>
      {schwach.length > 0 && (
        <div className="flaeche stapel" data-testid="schwaechen">
          <h2 style={{ margin: 0 }}>Meine Schwächen</h2>
          <p className="leise" style={{ margin: 0 }}>
            {schwach.length} {schwach.length === 1 ? 'Karte' : 'Karten'} aus Probeklausuren. Eine Karte verlässt den Pfad nach zweimal in Folge „Gut“ oder „Leicht“.
          </p>
          <a className="knopf primaer" href={link('lernen') + '?modus=schwaechen'}>Schwächen üben</a>
        </div>
      )}
      {gruppen.length === 0 && (
        <p className="leise">Noch kein Thema. <a href={link('bibliothek')}>PDF oder Kartenpaket importieren</a></p>
      )}
      {gruppen.map((g) => (
        <div key={g.modul?.id ?? 'ohne'} className="stapel" data-testid="modul">
          {g.modul ? <ModulKopf modul={g.modul} /> : !nurOhneModul && <h2 style={{ marginBottom: 0 }}>Ohne Modul</h2>}
          {g.modul?.schwerpunkte?.length ? <p className="leise" style={{ margin: 0 }}>{spText(g.modul.schwerpunkte)}</p> : null}
          {g.themen.length === 0 && <p className="leise" style={{ margin: 0 }}>Noch kein Thema in diesem Modul.</p>}
          {g.themen.length > 0 && (
            <ul className="liste gruppiert" aria-label={`Themen von ${g.modul?.titel ?? 'ohne Modul'}`}>
              {g.themen.map((lp) => {
                const st = lernpfadFortschritt(lp, karten, zustaende, jetzt);
                const n = st.reduce((s, x) => s + x.karten, 0);
                const sicher = st.reduce((s, x) => s + x.sicher, 0);
                const anteil = n ? sicher / n : 0;
                return (
                  <li key={lp.id} className="stapel" style={{ gap: '0.35rem' }} data-testid="thema">
                    <a href={themaLink(lp.id)} className="thema-titel"><strong>{lp.titel}</strong></a>
                    {lp.schwerpunkte.length > 0 && <span className="leise" data-testid="lernpfad-sp">{spZeile(lp)}</span>}
                    <div className="balken" role="progressbar" aria-label={`Fortschritt ${lp.titel}`}
                         aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(anteil * 100)}>
                      <span style={{ width: `${Math.round(anteil * 100)}%` }} />
                    </div>
                    <div className="station-fuss">
                      <span className="leise">{st.length} {st.length === 1 ? 'Station' : 'Stationen'} · {sicher} von {n} Karten sicher</span>
                      <span className="knopf-reihe">
                        <a className="knopf" href={themaLink(lp.id)} aria-label={`Stationen: ${lp.titel}`}>Stationen</a>
                        {n > 0 && <a className="knopf" data-testid="thema-lernen" aria-label={`Lernen: ${lp.titel}`} href={lernenThema(lp.id)}>Lernen</a>}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {g.modul && <ModulBearbeiten key={g.modul.id + g.modul.geaendertAm} modul={g.modul} />}
        </div>
      ))}
      <ModuleAnlegen />
    </section>
  );
}

/** Modulname mit „Umbenennen“ direkt daneben (2026-12-11, Kilian: Name ließ sich nach dem Anlegen nicht finden/ändern) */
function ModulKopf({ modul }: { modul: Modul }) {
  const [bearbeiten, setBearbeiten] = useState(false);
  const [titel, setTitel] = useState(modul.titel);
  if (!bearbeiten) {
    return (
      <div className="knopf-reihe" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>{modul.titel}</h2>
        <button className="knopf" type="button" aria-label={`Modul umbenennen: ${modul.titel}`}
                onClick={() => { setTitel(modul.titel); setBearbeiten(true); }}>Umbenennen</button>
      </div>
    );
  }
  return (
    <form className="stapel" data-testid="modul-umbenennen" onSubmit={async (e) => {
      e.preventDefault();
      if (!titel.trim()) return;
      await aendereModul(db, modul.id, { titel }, new Date());
      setBearbeiten(false);
    }}>
      <label className="beschriftung">Name des Moduls
        <input type="text" value={titel} autoFocus onChange={(e) => setTitel(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Escape') setBearbeiten(false); }} />
      </label>
      <div className="knopf-reihe">
        <button className="knopf primaer" type="submit" disabled={!titel.trim()}>Namen speichern</button>
        <button className="knopf" type="button" onClick={() => setBearbeiten(false)}>Abbrechen</button>
      </div>
    </form>
  );
}

function ModulBearbeiten({ modul }: { modul: Modul }) {
  const [titel, setTitel] = useState(modul.titel);
  const [sp, setSp] = useState<number[]>(modul.schwerpunkte ?? []);
  const [thema, setThema] = useState('');
  return (
    <details className="flaeche" data-testid="modul-bearbeiten">
      <summary>Modul bearbeiten (Name, Schwerpunkte, neues Thema)</summary>
      <form className="stapel" onSubmit={(e) => { e.preventDefault(); void aendereModul(db, modul.id, { titel, schwerpunkte: sp }, new Date()); }}>
        <label className="beschriftung">Name des Moduls
          <input type="text" value={titel} onChange={(e) => setTitel(e.target.value)} />
        </label>
        <SpWahl wert={sp} onAendern={setSp} legende="Kompetenzschwerpunkte (optional, gelten für alle Themen des Moduls)" />
        <div className="knopf-reihe">
          <button className="knopf primaer" type="submit">Speichern</button>
          <button className="knopf" type="button" onClick={() => {
            if (confirm(`Modul „${modul.titel}“ löschen? Seine Themen und Karten bleiben erhalten und stehen danach unter „Ohne Modul“.`)) void loescheModul(db, modul.id, new Date());
          }}>Modul löschen</button>
        </div>
      </form>
      <form className="stapel" style={{ marginTop: '0.75rem' }} onSubmit={async (e) => {
        e.preventDefault();
        if (!thema.trim()) return;
        const lp = await legeThemaAn(db, thema, modul.id, new Date());
        setThema('');
        navigiere(themaLink(lp.id));
      }}>
        <label className="beschriftung">Neues Thema in diesem Modul
          <input type="text" value={thema} onChange={(e) => setThema(e.target.value)} placeholder="z. B. Magen" />
        </label>
        <button className="knopf" type="submit">Thema anlegen</button>
      </form>
    </details>
  );
}

function ModuleAnlegen() {
  const [titel, setTitel] = useState('');
  return (
    <form className="flaeche stapel" data-testid="modul-anlegen" onSubmit={(e) => {
      e.preventDefault();
      if (titel.trim()) { void legeModulAn(db, titel, new Date()); setTitel(''); }
    }}>
      <strong>Module</strong>
      <p className="leise" style={{ margin: 0 }}>Ordne deine Themen nach Modulen, z. B. „Modul 4 – Verdauung“. In einem Modul liegen mehrere Themen,
        zu jedem Thema gehören ein oder mehrere PDFs. „Heute“ lernt weiter alles gemischt; hier lernst du ein Thema gezielt.</p>
      <label className="beschriftung">Neues Modul
        <input type="text" value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="z. B. Modul 4 – Verdauung" />
      </label>
      <button className="knopf" type="submit">Modul anlegen</button>
    </form>
  );
}

/** `#/thema?id=<lernpfadId>`: Stationen eines Themas, Thema lernen, Modul/Name ändern, zusammenlegen */
export function ThemaSeite({ id }: { id: string }) {
  const lp = useLiveQuery(async () => (await db.lernpfade.get(id)) ?? null, [id]);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const module = useLiveQuery(() => db.module.toArray(), []);
  const karten = useLiveQuery(() => db.karten.where('lernpfadId').equals(id).toArray(), [id]);
  const pdfs = useLiveQuery(async () => {
    const alle = await db.dokumente.toArray();
    return alle.filter((d) => dokumentThemaId(d) === id).map((d) => ({ id: d.id, titel: d.titel }));
  }, [id]);
  const zustaende = useFsrsZustaende();
  if (lp === null || (lp && lp.zusammengelegtIn)) {
    const ziel = lp?.zusammengelegtIn;
    return <section><h1>Thema</h1><p className="leise">{ziel ? <>Dieses Thema wurde zusammengelegt. <a href={themaLink(ziel)}>Zum neuen Thema</a></> : 'Thema nicht gefunden.'}</p></section>;
  }
  if (!lp || !lernpfade || !module || !karten || !zustaende || !pdfs) return <section><h1>Thema</h1></section>;
  const jetzt = new Date();
  const modul = module.find((m) => m.id === lp.modulId && !m.geloescht);
  const stationen = lernpfadFortschritt(lp, karten, zustaende, jetzt);
  const aktuell = stationen.findIndex((s) => !s.geschafft);
  const n = stationen.reduce((s, x) => s + x.karten, 0);
  return (
    <section className="stapel">
      <a className="knopf" href={link('lernpfad')} style={{ alignSelf: 'flex-start' }}>Alle Themen</a>
      <div>
        <h1 style={{ marginBottom: '0.25rem' }}>{lp.titel}</h1>
        <p className="leise" style={{ margin: 0 }} data-testid="thema-info">
          {[modul ? `Modul: ${modul.titel}` : 'Ohne Modul', spZeile(lp)].filter(Boolean).join(' · ')}
        </p>
      </div>
      {n > 0 && <a className="knopf primaer" href={lernenThema(lp.id)} data-testid="thema-lernen">Thema lernen</a>}
      {stationen.length === 0 && <p className="leise">Noch keine Stationen. Ordne in der Bibliothek ein PDF diesem Thema zu und lass dir Karten vorschlagen.</p>}
      {stationen.length > 0 && (
        <ol className="liste gruppiert pfad" aria-label={`Stationen von ${lp.titel}`}>
          {stationen.map((s, i) => (
            <li key={s.stationId} className={'pfad-station' + (s.geschafft ? ' geschafft' : '') + (i === aktuell ? ' aktuell' : '')} data-testid="station">
              <span className="knoten" aria-hidden="true">{s.geschafft ? '✓' : i + 1}</span>
              <div className="stapel" style={{ gap: '0.35rem', minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'baseline' }}>
                  <strong>{i + 1}. {s.titel}</strong>
                  {s.geschafft && <span className="marke geschafft">geschafft</span>}
                  {i === aktuell && <span className="marke weiter">als Nächstes</span>}
                </div>
                <div className="balken" role="progressbar" aria-label={`Fortschritt ${s.titel}`}
                     aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.anteil * 100)}>
                  <span style={{ width: `${Math.round(s.anteil * 100)}%` }} />
                </div>
                <div className="station-fuss">
                  <span className="leise">{s.sicher} von {s.karten} Karten sicher</span>
                  {s.karten > 0 && (
                    <a className="knopf" data-testid="station-lernen" aria-label={`Lernen: ${s.titel}`}
                       href={link('lernen') + '?modus=station&station=' + encodeURIComponent(`${lp.id}/${s.stationId}`)}>Lernen</a>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {stationen.length > 0 && <p className="leise">Eine Station gilt ab {GESCHAFFT_AB * 100} % sicheren Karten als geschafft.</p>}
      {pdfs.length > 0 && (
        <>
          <h2>PDFs in diesem Thema</h2>
          <ul className="liste gruppiert" data-testid="thema-pdfs">
            {pdfs.map((d) => (
              <li key={d.id} className="knopf-reihe" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <a href={link('dokument', d.id)}>{d.titel}</a>
                <a className="knopf" href={link('vorschlaege', d.id)} aria-label={`Karten vorschlagen: ${d.titel}`}>Karten vorschlagen</a>
              </li>
            ))}
          </ul>
        </>
      )}
      <ThemaVerwalten lp={lp} lernpfade={lernpfade} module={module} karten={karten.length} />
    </section>
  );
}

function ThemaVerwalten({ lp, lernpfade, module, karten }: { lp: Lernpfad; lernpfade: Lernpfad[]; module: Modul[]; karten: number }) {
  const [titel, setTitel] = useState(lp.titel);
  const [ziel, setZiel] = useState('');
  const [meldung, setMeldung] = useState<string | null>(null);
  const andere = sichtbareThemen(lernpfade).filter((x) => x.id !== lp.id).sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  const aktiv = aktiveModule(module);
  return (
    <details className="flaeche" data-testid="thema-verwalten">
      <summary>Thema bearbeiten</summary>
      <div className="stapel">
        <label className="beschriftung">Modul
          <select value={aktiv.some((m) => m.id === lp.modulId) ? lp.modulId : ''} onChange={(e) => void ordneThemaZu(db, lp.id, e.target.value || undefined, new Date())}>
            <option value="">Ohne Modul</option>
            {aktiv.map((m) => <option key={m.id} value={m.id}>{m.titel}</option>)}
          </select>
        </label>
        {aktiv.length === 0 && <p className="leise" style={{ margin: 0 }}>Module legst du auf der Seite <a href={link('lernpfad')}>Lernpfad</a> unten an.</p>}
        <form className="knopf-reihe" style={{ alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); void benenneThemaUm(db, lp.id, titel, new Date()); }}>
          <label className="beschriftung" style={{ flex: 1 }}>Name des Themas
            <input type="text" value={titel} onChange={(e) => setTitel(e.target.value)} />
          </label>
          <button className="knopf" type="submit">Umbenennen</button>
        </form>
        {andere.length > 0 && (
          <form className="knopf-reihe" style={{ alignItems: 'end' }} onSubmit={async (e) => {
            e.preventDefault();
            const z = andere.find((x) => x.id === ziel);
            if (!z) return;
            if (!confirm(`Alle ${karten} Karten von „${lp.titel}“ nach „${z.titel}“ verschieben? Dein Lernstand bleibt erhalten; Stationen gleichen Namens werden eins.`)) return;
            const b = await legeThemenZusammen(db, lp.id, z.id, new Date());
            setMeldung(`${b.karten} Karten verschoben.`);
            navigiere(themaLink(z.id));
          }}>
            <label className="beschriftung" style={{ flex: 1 }}>Mit anderem Thema zusammenlegen
              <select value={ziel} onChange={(e) => setZiel(e.target.value)}>
                <option value="">Thema wählen …</option>
                {andere.map((x) => <option key={x.id} value={x.id}>{x.titel}</option>)}
              </select>
            </label>
            <button className="knopf" type="submit" disabled={!ziel}>Zusammenlegen</button>
          </form>
        )}
        {meldung && <p role="status">{meldung}</p>}
      </div>
    </details>
  );
}
