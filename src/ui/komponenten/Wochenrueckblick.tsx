import { useLiveQuery } from 'dexie-react-hooks';
import { leseMeta, schreibeMeta } from '../../db/db';
import type { Karte, Lernereignis, Lernpfad } from '../../db/typen';
import type { Erfolge } from '../../domain/erfolge';
import { wochenRueckblick } from '../../domain/wochenrueckblick';

const META = 'wochenrueckblick';

function zeitraum(montag: string): string {
  const [j, m, d] = montag.split('-').map(Number);
  const von = new Date(j!, m! - 1, d!, 12);
  const bis = new Date(j!, m! - 1, d! + 6, 12);
  const lang = (x: Date) => x.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
  return von.getMonth() === bis.getMonth() ? `${von.getDate()}.–${lang(bis)}` : `${lang(von)} – ${lang(bis)}`;
}

/** Rückblick auf die Vorwoche, ab Montag auf „Heute“, bis man ihn schließt. */
export function WochenRueckblickKarte({ ereignisse, karten, lernpfade, erfolge, jetzt }: { ereignisse: Lernereignis[]; karten: Karte[]; lernpfade: Lernpfad[]; erfolge: Erfolge; jetzt: Date }) {
  const gesehen = useLiveQuery(() => leseMeta<string>(META), [], 'laedt');
  if (gesehen === 'laedt') return null;
  const r = wochenRueckblick({ ereignisse, karten, lernpfade, xpTage: erfolge.xpTage, jetzt });
  if (!r || gesehen === r.woche) return null;
  const diff = r.minuten - r.vorwocheMinuten;
  return (
    <section className="flaeche stapel wochen-rueckblick" data-testid="wochenrueckblick" aria-labelledby="wr-titel">
      <div>
        <h2 id="wr-titel" style={{ margin: 0 }}>Deine Woche</h2>
        <div className="leise">{zeitraum(r.woche)}</div>
      </div>
      <dl className="zusammenfassung">
        <div><dt>Lernzeit</dt><dd>{r.minuten} Min.</dd>
          {r.vorwocheMinuten > 0 && <div className="leise klein">{diff === 0 ? 'wie die Woche davor' : `${diff > 0 ? '+' : '−'}${Math.abs(diff)} Min. zur Woche davor`}</div>}
        </div>
        <div><dt>Lerntage</dt><dd>{r.tage} von 7</dd></div>
        <div><dt>Bewertungen</dt><dd>{r.bewertungen}</dd>{r.neu > 0 && <div className="leise klein">davon {r.neu} neu</div>}</div>
        <div><dt>Erfahrung</dt><dd>+{r.xp} XP</dd></div>
        {r.trefferquote !== null && <div><dt>Trefferquote</dt><dd>{Math.round(r.trefferquote * 100)} %</dd></div>}
      </dl>
      {r.staerkste && <p style={{ margin: 0 }}>💪 Am sichersten: <strong>{r.staerkste.titel}</strong> ({Math.round(r.staerkste.quote * 100)} %)</p>}
      {r.schwaechste && r.schwaechste !== r.staerkste && r.schwaechste.quote < 1 && (
        <p style={{ margin: 0 }}>🎯 Am meisten Luft nach oben: <strong>{r.schwaechste.titel}</strong> ({Math.round(r.schwaechste.quote * 100)} %)</p>
      )}
      <p className="hinweis" style={{ margin: 0 }} data-testid="wochen-vorschlag">{r.vorschlag}</p>
      <button className="knopf" onClick={() => void schreibeMeta(META, r.woche)}>Rückblick schließen</button>
    </section>
  );
}
