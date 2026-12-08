import { useLiveQuery } from 'dexie-react-hooks';
import { db, leseMeta } from '../../db/db';
import { berechneHeute, JOKER_PRO_WOCHE } from '../../domain/heute';
import { link } from '../../router';
import { useFsrsZustaende } from '../daten';
import { useEinstellungen } from '../hooks';

function Ring({ anteil, text }: { anteil: number; text: string }) {
  const r = 50;
  const umfang = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 120 120" role="img" aria-label={`Tagesziel: ${Math.round(anteil * 100)} %`}>
      <circle className="ring-hg" cx="60" cy="60" r={r} />
      <circle className="ring-vg" cx="60" cy="60" r={r} strokeDasharray={umfang}
              strokeDashoffset={umfang * (1 - anteil)} transform="rotate(-90 60 60)" />
      <text x="60" y="67" textAnchor="middle">{text}</text>
    </svg>
  );
}

export function HeuteSeite() {
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const ereignisse = useLiveQuery(() => db.lernereignisse.toArray(), []);
  const letzterExport = useLiveQuery(() => leseMeta<string>('letzterExport'), [], undefined);
  const zustaende = useFsrsZustaende();
  const einstellungen = useEinstellungen();

  if (!karten || !lernpfade || !ereignisse || !zustaende) return <section><h1>Heute</h1></section>;

  if (karten.length === 0) {
    return (
      <section className="stapel">
        <h1>Heute</h1>
        <div className="flaeche stapel">
          <p>Willkommen! Noch keine Karten vorhanden.</p>
          <p className="leise">Importiere zuerst ein Kartenpaket und das passende PDF in der Bibliothek.</p>
          <a className="knopf primaer gross" href={link('bibliothek')}>Zur Bibliothek</a>
        </div>
      </section>
    );
  }

  const z = berechneHeute({ karten, lernpfade, zustaende, ereignisse, einstellungen, letzterExport, jetzt: new Date() });
  const nichtsZuTun = z.faelligHeute === 0 && z.neuHeute === 0;

  return (
    <section className="stapel">
      <h1>Heute</h1>

      {z.pruefWartend > 0 && (
        <a className="hinweis" href={link('pruefen')} data-testid="hinweis-pruefen" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
          <strong>{z.pruefWartend} {z.pruefWartend === 1 ? 'Karte wartet' : 'Karten warten'}</strong> in der Prüf-Warteschlange. Jetzt prüfen →
        </a>
      )}
      {z.exportHinweis && (
        <a className="hinweis" href={link('einstellungen')} data-testid="hinweis-export" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
          {z.exportHinweis === 'nie' ? 'Du hast deinen Lernstand noch nie gesichert.' : 'Dein letzter Export ist älter als 7 Tage.'}{' '}
          <strong>Lernstand exportieren →</strong>
        </a>
      )}

      <div className="heute-raster">
        <div className="flaeche mitte" data-testid="kachel-ziel">
          <Ring anteil={z.zielAnteil} text={`${z.gelerntMin}/${z.tageszielMin}`} />
          <div className="leise">Minuten heute</div>
        </div>
        <div className="flaeche" data-testid="kachel-faellig">
          <div className="zahl">{z.faelligHeute}</div>
          <div className="leise">fällig heute</div>
        </div>
        <div className="flaeche" data-testid="kachel-neu">
          <div className="zahl">{z.neuHeute}</div>
          <div className="leise">neue Karten heute</div>
        </div>
        <div className="flaeche" data-testid="kachel-serie">
          <div className="zahl">{z.serie.tage} {z.serie.tage === 1 ? 'Tag' : 'Tage'}</div>
          <div className="leise">Lern-Serie{!z.serie.heuteGelernt && z.serie.tage > 0 ? ' – heute noch lernen!' : ''}</div>
          <div className="leise" data-testid="joker">Joker diese Woche: {z.serie.jokerUebrig} von {JOKER_PRO_WOCHE}</div>
        </div>
      </div>

      <div className="start-aktionen stapel">
        {nichtsZuTun
          ? <p className="mitte leise">Für heute ist alles erledigt. {z.pruefWartend > 0 ? 'Prüfe neue Karten, um weiterzulernen.' : ''}</p>
          : null}
        <a className={'knopf primaer gross' + (nichtsZuTun ? ' deaktiviert' : '')} href={link('lernen')} aria-disabled={nichtsZuTun || undefined}>Lernen</a>
        <a className="knopf gross" href={link('lernen') + '?modus=5min'}>Nur 5 Minuten</a>
      </div>
    </section>
  );
}
