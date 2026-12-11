import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import { EIGENE_LERNPFAD, legeStationAn } from '../../domain/karten';

interface Props {
  /** `${lernpfadId}/${stationId}` */
  wert: string;
  onWert: (wert: string) => void;
  label?: string;
}

const trenne = (wert: string) => {
  const i = wert.lastIndexOf('/');
  return { lernpfadId: wert.slice(0, i), stationId: wert.slice(i + 1) };
};
export const stationsTeile = trenne;

// Auswahl aller Stationen, gruppiert nach Lernpfad; neue Station anlegbar.
export function StationsWahl({ wert, onWert, label = 'Station' }: Props) {
  const lernpfade = useLiveQuery(() => db.lernpfade.filter((lp) => !lp.zusammengelegtIn).toArray(), [], []);
  const [neu, setNeu] = useState(false);
  const [titel, setTitel] = useState('');
  const liste = lernpfade.some((l) => l.id === EIGENE_LERNPFAD.id) ? lernpfade : [...lernpfade, EIGENE_LERNPFAD];
  const { lernpfadId } = trenne(wert);

  async function anlegen() {
    const lp = lernpfadId || EIGENE_LERNPFAD.id;
    const id = await legeStationAn(db, lp, titel);
    if (id) { onWert(`${lp}/${id}`); setNeu(false); setTitel(''); }
  }

  return (
    <div className="stapel">
      <label className="beschriftung">{label}
        <select value={wert} onChange={(e) => { if (e.target.value === '+neu') setNeu(true); else onWert(e.target.value); }}>
          {liste.map((lp) => (
            <optgroup key={lp.id} label={lp.titel}>
              {lp.stationen.map((s) => <option key={s.id} value={`${lp.id}/${s.id}`}>{s.titel}</option>)}
            </optgroup>
          ))}
          <option value="+neu">+ Neue Station …</option>
        </select>
      </label>
      {neu && (
        <div className="knopf-reihe" style={{ alignItems: 'end' }}>
          <label className="beschriftung" style={{ flex: 2 }}>Name der neuen Station (in „{liste.find((l) => l.id === lernpfadId)?.titel ?? EIGENE_LERNPFAD.titel}“)
            <input type="text" value={titel} onChange={(e) => setTitel(e.target.value)} />
          </label>
          <button type="button" className="knopf" onClick={() => void anlegen()} disabled={!titel.trim()}>Anlegen</button>
          <button type="button" className="knopf" onClick={() => setNeu(false)}>Abbrechen</button>
        </div>
      )}
    </div>
  );
}
