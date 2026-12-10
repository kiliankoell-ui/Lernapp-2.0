import { schreibeMeta } from '../../db/db';
import { RUNDGANG, starteRundgang } from './Rundgang';

/** Begrüßung beim ersten Start: lädt zum geführten Rundgang ein (später über Einstellungen/Hilfe erneut startbar). */
export function ErsteSchritte() {
  const minuten = Math.max(2, Math.round(RUNDGANG.length / 5));
  return (
    <section className="flaeche stapel erste-schritte" aria-labelledby="erste-schritte-titel" data-testid="erste-schritte">
      <h2 id="erste-schritte-titel" style={{ margin: 0 }}>Willkommen!</h2>
      <p style={{ margin: 0 }}>Neu hier? Der Rundgang führt dich in etwa {minuten} Minuten durch alle Bereiche der App:
        Unterlagen laden, Karten prüfen, lernen, Prüfungen üben und deinen Lernstand sichern.</p>
      <div className="knopf-reihe">
        <button type="button" className="knopf primaer" onClick={starteRundgang}>Rundgang starten</button>
        <button type="button" className="knopf" onClick={() => void schreibeMeta('ersteSchritte', 'erledigt')}>Überspringen</button>
      </div>
    </section>
  );
}
