import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { db } from '../../db/db';
import { importierePdf } from '../../domain/dokumente';
import { zaehleSeiten } from '../../pdf/pdf';

// Verknüpft ein PDF mit dem Dateinamen, den Karten erwarten (quelle.dokumentDateiname).
export function PdfZuordnen({ dateiname }: { dateiname: string }) {
  const eingabe = useRef<HTMLInputElement>(null);
  const [meldung, setMeldung] = useState('');
  const andere = useLiveQuery(() => db.dokumente.toArray(), [], []);

  async function waehleDatei(datei: File | undefined) {
    if (!datei) return;
    try {
      await importierePdf(db, datei, dateiname, zaehleSeiten);
      setMeldung('');
    } catch (e) {
      setMeldung((e as Error).message);
    }
  }

  async function nimmVorhandenes(id: string) {
    if (!id) return;
    await db.dokumente.update(id, { dateiname });
  }

  return (
    <div className="stapel">
      <button className="knopf" onClick={() => eingabe.current?.click()}>PDF zuordnen</button>
      <input ref={eingabe} type="file" accept="application/pdf,.pdf" hidden aria-label={`PDF für ${dateiname} wählen`}
             onChange={(e) => { void waehleDatei(e.target.files?.[0]); e.target.value = ''; }} />
      {andere.filter((d) => d.dateiname !== dateiname).length > 0 && (
        <label className="beschriftung">
          oder vorhandenes PDF verwenden:
          <select defaultValue="" onChange={(e) => void nimmVorhandenes(e.target.value)}>
            <option value="">– auswählen –</option>
            {andere.filter((d) => d.dateiname !== dateiname).map((d) => (
              <option key={d.id} value={d.id}>{d.titel} ({d.seiten} Seiten)</option>
            ))}
          </select>
        </label>
      )}
      {meldung && <p className="fehler" role="alert">{meldung}</p>}
    </div>
  );
}
