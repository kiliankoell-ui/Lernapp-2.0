import { useState } from 'react';
import { db } from '../../db/db';
import { allesLoeschen } from '../../domain/lernstand';
import { vergissPdf } from '../../pdf/pdf';
import { link, navigiere } from '../../router';

export const BESTAETIGUNG = 'LÖSCHEN';

export function LoeschenBereich() {
  const [text, setText] = useState('');
  const bereit = text === BESTAETIGUNG;
  return (
    <div className="stapel">
      <p>Löscht alle Karten, Lernereignisse, PDFs und Einstellungen auf <strong>diesem Gerät</strong>. Das lässt sich nicht
        rückgängig machen – exportiere vorher deinen Lernstand. Nur der KI-Verbrauch dieses Monats bleibt
        gespeichert, damit der Monatsdeckel weiter gilt.</p>
      <label className="beschriftung">Zum Bestätigen „{BESTAETIGUNG}“ eintippen
        <input type="text" value={text} autoComplete="off" autoCapitalize="characters" onChange={(e) => setText(e.target.value)} />
      </label>
      <button className="knopf gefahr" disabled={!bereit}
              onClick={async () => { vergissPdf(); await allesLoeschen(db); setText(''); navigiere(link('heute')); }}>
        Alles löschen
      </button>
    </div>
  );
}
