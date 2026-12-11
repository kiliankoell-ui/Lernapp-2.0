import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { GESCHAFFT_AB, lernpfadFortschritt } from '../../domain/fortschritt';
import { link } from '../../router';
import { useFsrsZustaende } from '../daten';
import { schwerpunkt, spFreieTexte, spNummern } from '../../domain/schwerpunkte';

export function LernpfadSeite() {
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const zustaende = useFsrsZustaende();
  if (!lernpfade || !karten || !zustaende) return <section><h1>Lernpfad</h1></section>;
  const jetzt = new Date();

  if (lernpfade.length === 0) {
    return (
      <section>
        <h1>Lernpfad</h1>
        <p className="leise">Noch kein Lernpfad. <a href={link('bibliothek')}>Kartenpaket importieren</a></p>
      </section>
    );
  }
  const schwach = karten.filter((k) => k.schwaeche && k.status === 'geprueft');
  // Reihenfolge: Lernpfade mit Lernkarten vor reinen Fall-/Reflexionspfaden (Prüfungsübung), sonst nach Titel
  const nurFaelle = new Map(lernpfade.map((lp) => {
    const eigene = karten.filter((k) => k.lernpfadId === lp.id);
    return [lp.id, eigene.length > 0 && eigene.every((k) => k.typ === 'fall')];
  }));
  const sortiert = [...lernpfade].sort((a, b) =>
    Number(nurFaelle.get(a.id)) - Number(nurFaelle.get(b.id)) || a.titel.localeCompare(b.titel, 'de'));
  return (
    <section>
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
      {sortiert.map((lp) => (
        <div key={lp.id} className="stapel">
          <h2>{lp.titel}</h2>
          {lp.schwerpunkte.length > 0 && (
            <p className="leise" data-testid="lernpfad-sp">
              {[...spNummern(lp.schwerpunkte).map((n) => `SP ${n} ${schwerpunkt(n)!.kurztitel}`), ...spFreieTexte(lp.schwerpunkte)].join(' · ')}
            </p>
          )}
          {(() => {
            const stationen = lernpfadFortschritt(lp, karten, zustaende, jetzt);
            const aktuell = stationen.findIndex((s) => !s.geschafft);
            return (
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
            );
          })()}
          <p className="leise">Eine Station gilt ab {GESCHAFFT_AB * 100} % sicheren Karten als geschafft.</p>
        </div>
      ))}
    </section>
  );
}
