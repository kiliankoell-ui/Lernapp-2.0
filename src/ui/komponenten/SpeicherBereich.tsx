import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../../db/db';
import { fordereDauerhaftAn, groesse, ladeSpeicherStatus, type SpeicherStatus } from '../../domain/speicher';

export function SpeicherBereich() {
  const [status, setStatus] = useState<SpeicherStatus | null>(null);
  const anzahl = useLiveQuery(async () => ({
    karten: await db.karten.count(), ereignisse: await db.lernereignisse.count(), dokumente: await db.dokumente.count(),
  }), []);
  const aktualisieren = () => void ladeSpeicherStatus().then(setStatus);
  useEffect(aktualisieren, [anzahl?.karten, anzahl?.ereignisse, anzahl?.dokumente]);

  return (
    <div className="stapel" data-testid="speicher">
      {status && !status.unterstuetzt && <p className="leise">Dieser Browser meldet keinen Speicherstatus.</p>}
      {status?.unterstuetzt && (
        <>
          <div>Dauerhafter Speicher: <strong data-testid="dauerhaft">{status.dauerhaft === null ? 'unbekannt' : status.dauerhaft ? 'ja' : 'nein'}</strong></div>
          {status.dauerhaft === false && (
            <>
              <p className="leise">Ohne dauerhaften Speicher kann der Browser die Daten bei Platzmangel löschen. Tipp: App zum
                Home-Bildschirm hinzufügen und regelmäßig exportieren.</p>
              <button className="knopf" onClick={() => void fordereDauerhaftAn().then(aktualisieren)}>Dauerhaften Speicher anfordern</button>
            </>
          )}
          <div>Belegt: <strong data-testid="belegt">{groesse(status.belegtBytes)}</strong>
            {status.verfuegbarBytes !== null && <span className="leise"> von {groesse(status.verfuegbarBytes)}</span>}</div>
        </>
      )}
      {anzahl && <div className="leise" data-testid="bestand">{anzahl.karten} Karten · {anzahl.ereignisse} Lernereignisse · {anzahl.dokumente} PDFs</div>}
    </div>
  );
}
