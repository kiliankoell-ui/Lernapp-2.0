import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { FREIE_STUNDEN, PRUEFUNGSTEILE, schwerpunkt, spNummern, spUebersicht, stationsSchwerpunkte } from '../../domain/schwerpunkte';
import { setzeLernpfadSchwerpunkte, setzeStationsSchwerpunkte } from '../../domain/schwerpunktzuordnung';
import { link } from '../../router';
import { useFsrsZustaende } from '../daten';

const prozent = (a: number | null) => (a === null ? '–' : `${Math.round(a * 100)} %`);

/** „Ausbildung“ (Phase 3, M18): 8 Kompetenzschwerpunkte als Gerüst, gruppiert nach Prüfungsteil. */
export function AusbildungSeite() {
  const lernpfade = useLiveQuery(() => db.lernpfade.filter((lp) => !lp.zusammengelegtIn).toArray(), []);
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const zustaende = useFsrsZustaende();
  if (!lernpfade || !karten || !zustaende) return <section><h1>Ausbildung</h1></section>;
  const uebersicht = spUebersicht(lernpfade, karten, zustaende, new Date());

  return (
    <section className="stapel">
      <h1>Ausbildung</h1>
      <p className="leise">Die 8 Kompetenzschwerpunkte (SP) der OTA-Ausbildung. Ordne Lernpfade und PDFs einem SP zu, dann siehst du
        hier, wie weit du je SP bist. Dazu kommen {FREIE_STUNDEN} Stunden zur freien Verteilung.</p>
      {PRUEFUNGSTEILE.map((t) => (
        <div key={t.teil} className="stapel">
          <h2>{t.titel}</h2>
          <div className="sp-gruppe">
            {uebersicht.filter((u) => u.sp.teil === t.teil).map((u) => (
              <div key={u.sp.nr} className="flaeche sp-kachel" data-testid="sp-kachel" data-sp={u.sp.nr}>
                <h3><span className="sp-nr">SP {u.sp.nr}</span> {u.sp.kurztitel}</h3>
                <div className="leise">{u.sp.stunden} Std. · Prüfung: {u.sp.pruefung}</div>
                {u.karten === 0 && u.lernpfade.length === 0 ? (
                  <>
                    <div>Noch keine Unterlagen</div>
                    <a className="knopf" href={link('bibliothek') + `?sp=${u.sp.nr}`}>PDF zuordnen</a>
                  </>
                ) : (
                  <>
                    <div data-testid="sp-zahlen">{u.karten} {u.karten === 1 ? 'Karte' : 'Karten'} · {prozent(u.anteil)} sicher</div>
                    {u.lernpfade.length > 0 && <div className="leise">{u.lernpfade.map((l) => l.titel).join(' · ')}</div>}
                  </>
                )}
                <a className="knopf" href={link('ausbildung', u.sp.nr)} aria-label={`SP ${u.sp.nr} – Details und Zuordnung`}>Details und Zuordnung</a>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

/** Detail eines SP: Langtitel, Lernpfade/Stationen zuordnen. */
export function SchwerpunktSeite({ nr }: { nr: number }) {
  const sp = schwerpunkt(nr);
  const lernpfade = useLiveQuery(() => db.lernpfade.filter((lp) => !lp.zusammengelegtIn).toArray(), []);
  if (!sp) return <section><h1>Unbekannter Kompetenzschwerpunkt</h1><a href={link('ausbildung')}>Zur Ausbildung</a></section>;
  const jetzt = () => new Date();

  return (
    <section className="stapel">
      <a href={link('ausbildung')}>‹ Ausbildung</a>
      <h1>SP {sp.nr}: {sp.kurztitel}</h1>
      <div className="flaeche stapel" style={{ gap: '0.3rem' }}>
        <div data-testid="sp-langtitel">{sp.langtitel}</div>
        <div className="leise">{sp.stunden} Stunden · Prüfung: {sp.pruefung}</div>
      </div>
      <h2>Lernpfade zuordnen</h2>
      {!lernpfade?.length && <p className="leise">Noch keine Lernpfade. Importiere ein Kartenpaket oder ordne in der Bibliothek ein PDF zu.</p>}
      {lernpfade?.map((lp) => {
        const lpSp = spNummern(lp.schwerpunkte);
        const zugeordnet = lpSp.includes(nr);
        return (
          <div key={lp.id} className="flaeche stapel" style={{ gap: '0.25rem' }} data-testid="sp-lernpfad">
            <label className="schalter">
              <input type="checkbox" checked={zugeordnet}
                     onChange={(e) => void setzeLernpfadSchwerpunkte(db, lp.id, e.target.checked ? [...lpSp, nr] : lpSp.filter((n) => n !== nr), jetzt())} />
              <strong>{lp.titel}</strong>
            </label>
            {lp.stationen.length > 0 && (
              <details>
                <summary>Einzelne Stationen ({lp.stationen.filter((st) => stationsSchwerpunkte(lp, st).includes(nr)).length} von {lp.stationen.length})</summary>
                {lp.stationen.map((st) => {
                  const wirksam = stationsSchwerpunkte(lp, st);
                  const an = wirksam.includes(nr);
                  return (
                    <label key={st.id} className="schalter" style={{ paddingLeft: '1.5rem' }}>
                      <input type="checkbox" checked={an} onChange={(e) => {
                        const neu = e.target.checked ? [...wirksam, nr] : wirksam.filter((n) => n !== nr);
                        const gleich = neu.length === lpSp.length && neu.every((n) => lpSp.includes(n));
                        void setzeStationsSchwerpunkte(db, lp.id, st.id, gleich ? undefined : neu, jetzt());
                      }} />
                      {st.titel}{st.schwerpunkte && <span className="marke">eigene Zuordnung</span>}
                    </label>
                  );
                })}
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}
