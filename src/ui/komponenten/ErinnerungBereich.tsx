import { useState } from 'react';
import { erinnerungsIcs } from '../../domain/pruefungen';
import { herunterladen } from '../dienste/herunterladen';

// Tägliche Lern-Erinnerung über den Kalender des Geräts (kein Server, keine Benachrichtigungen der App).
export function ErinnerungBereich({ tageszielMin }: { tageszielMin: number }) {
  const [uhrzeit, setUhrzeit] = useState('18:00');
  const [werktags, setWerktags] = useState(false);
  const [fertig, setFertig] = useState(false);
  const gueltig = /^([01]\d|2[0-3]):[0-5]\d$/.test(uhrzeit);

  function erzeugen() {
    if (!gueltig) return;
    const appUrl = location.origin + location.pathname;
    herunterladen({ dateiname: 'lern-erinnerung.ics', mime: 'text/calendar;charset=utf-8', bytes: erinnerungsIcs({ uhrzeit, werktags, minuten: tageszielMin, appUrl }, new Date()) });
    setFertig(true);
  }

  return (
    <fieldset className="feld" data-testid="erinnerung">
      <legend>Tägliche Erinnerung</legend>
      <p className="leise klein" style={{ marginTop: 0 }}>Die App schickt keine Mitteilungen. Lege stattdessen einen wiederkehrenden Termin in deinem
        Kalender an – der Kalender erinnert dich zuverlässig, auch offline.</p>
      <div className="knopf-reihe" style={{ alignItems: 'end' }}>
        <label className="beschriftung" style={{ margin: 0 }}>Uhrzeit
          <input type="time" value={uhrzeit} onChange={(e) => { setUhrzeit(e.target.value); setFertig(false); }} />
        </label>
        <label className="schalter">
          <input type="checkbox" checked={werktags} onChange={(e) => { setWerktags(e.target.checked); setFertig(false); }} />
          Nur Montag bis Freitag
        </label>
      </div>
      <button type="button" className="knopf" disabled={!gueltig} onClick={erzeugen} style={{ marginTop: '0.5rem' }}>Erinnerung in den Kalender</button>
      {fertig && <p className="klein" role="status" data-testid="erinnerung-fertig">Datei erstellt. Öffne sie und tippe auf „Hinzufügen“ – am iPhone fragt der Kalender direkt nach.
        Zum Ändern einfach neu erstellen und den alten Termin im Kalender löschen.</p>}
    </fieldset>
  );
}
