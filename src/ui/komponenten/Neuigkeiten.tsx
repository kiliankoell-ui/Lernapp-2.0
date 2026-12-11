import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { leseMeta, schreibeMeta } from '../../db/db';
import { aktuelleVersion, datumText, neuSeit, type Version } from '../../domain/neuigkeiten';
import { link } from '../../router';

const META = 'neuigkeitenGesehen';

function VersionInhalt({ v }: { v: Version }) {
  return (
    <ul style={{ margin: 0, paddingLeft: '1.2em' }}>
      {v.punkte.map((p) => <li key={p}>{p}</li>)}
    </ul>
  );
}

/** Einmal nach einem Update auf „Heute“: was ist neu seit der zuletzt gesehenen Version? */
export function NeuigkeitenKarte({ bisherGenutzt }: { bisherGenutzt: boolean }) {
  const gesehen = useLiveQuery(() => leseMeta<string>(META), [], 'laedt');
  const aktuell = aktuelleVersion();
  const neu = gesehen === 'laedt' ? [] : neuSeit(gesehen, bisherGenutzt);
  // Erster Start: aktuelle Version still als gesehen merken, damit später nur echte Updates erscheinen.
  useEffect(() => {
    if (gesehen !== 'laedt' && aktuell && neu.length === 0 && gesehen !== aktuell.version) void schreibeMeta(META, aktuell.version);
  }, [gesehen, aktuell, neu.length]);
  if (!aktuell || neu.length === 0) return null;
  return (
    <section className="flaeche stapel" data-testid="neuigkeiten" aria-labelledby="neu-titel">
      <div>
        <h2 id="neu-titel" style={{ margin: 0 }}>Neu in Version {aktuell.version}</h2>
        <div className="leise">veröffentlicht am {datumText(aktuell.datum!)}</div>
      </div>
      {neu.map((v) => (
        <div key={v.version} className="stapel">
          {neu.length > 1 && <strong>Version {v.version}</strong>}
          <VersionInhalt v={v} />
        </div>
      ))}
      <div className="knopf-reihe">
        <button className="knopf" onClick={() => void schreibeMeta(META, aktuell.version)}>Verstanden</button>
        <a className="knopf" href={link('neuigkeiten')}>Alle Versionen</a>
      </div>
    </section>
  );
}

/** `#/neuigkeiten`: alle veröffentlichten Versionen. */
export function NeuigkeitenSeite() {
  const liste = neuSeit('0.0.0', true);
  return (
    <section className="stapel">
      <h1>Was ist neu</h1>
      <p className="leise" style={{ margin: 0 }}>Diese Version: <strong data-testid="release-version">{aktuelleVersion()?.version ?? '–'}</strong></p>
      {liste.map((v) => (
        <section key={v.version} className="flaeche stapel">
          <div>
            <h2 style={{ margin: 0 }}>Version {v.version}</h2>
            <div className="leise">{datumText(v.datum!)}</div>
          </div>
          <VersionInhalt v={v} />
        </section>
      ))}
    </section>
  );
}
