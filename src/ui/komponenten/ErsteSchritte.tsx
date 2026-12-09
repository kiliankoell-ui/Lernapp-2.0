import { useState } from 'react';
import { schreibeMeta } from '../../db/db';
import { link } from '../../router';

const SCHRITTE = [
  {
    titel: '1. Unterlagen importieren',
    text: 'In der Bibliothek ein Schul-PDF laden – die App liest den Text und schlägt daraus Karten vor. '
      + 'Oder ein fertiges Kartenpaket (*.kartenpaket.json) samt PDF importieren.',
    ziel: { text: 'Zur Bibliothek', href: link('bibliothek') },
  },
  {
    titel: '2. Karten prüfen',
    text: 'Vorschläge landen zuerst in „Prüfen“. Erst angenommene Karten werden abgefragt – '
      + 'du kannst sie dort ändern oder verwerfen. Eigene Karten legst du unter „Mehr → Karten“ an.',
    ziel: { text: 'Zu „Prüfen“', href: link('pruefen') },
  },
  {
    titel: '3. Täglich lernen',
    text: '„Heute“ zeigt, was fällig ist. Ein paar Minuten am Tag reichen; die App plant die Wiederholungen. '
      + 'Am Surface: Leertaste deckt auf, 1–4 bewertet. Sichere deinen Lernstand ab und zu (Einstellungen).',
    ziel: { text: 'Zu „Heute“', href: link('heute') },
  },
];

/** Kurze Anleitung in drei Schritten (beim ersten Start, später über die Einstellungen erneut aufrufbar). */
export function ErsteSchritte() {
  const [i, setI] = useState(0);
  const s = SCHRITTE[i]!;
  const fertig = () => void schreibeMeta('ersteSchritte', 'erledigt');
  return (
    <section className="flaeche stapel erste-schritte" aria-labelledby="erste-schritte-titel" data-testid="erste-schritte">
      <div className="pdf-leiste" style={{ justifyContent: 'space-between', margin: 0 }}>
        <h2 id="erste-schritte-titel" style={{ margin: 0 }}>Erste Schritte</h2>
        <span className="leise">Schritt {i + 1} von {SCHRITTE.length}</span>
      </div>
      <ol className="punkte" aria-hidden="true">{SCHRITTE.map((_, j) => <li key={j} className={j === i ? 'aktiv' : ''} />)}</ol>
      <h3 style={{ margin: 0 }}>{s.titel}</h3>
      <p style={{ margin: 0 }}>{s.text}</p>
      {i < 2 && <a href={s.ziel.href}>{s.ziel.text} →</a>}
      <div className="knopf-reihe">
        {i > 0 && <button type="button" className="knopf" onClick={() => setI(i - 1)}>Zurück</button>}
        {i < SCHRITTE.length - 1
          ? <button type="button" className="knopf primaer" onClick={() => setI(i + 1)}>Weiter</button>
          : <button type="button" className="knopf primaer" onClick={fertig}>Los geht’s</button>}
        {i < SCHRITTE.length - 1 && <button type="button" className="knopf" onClick={fertig}>Überspringen</button>}
      </div>
    </section>
  );
}
