import { useLiveQuery } from 'dexie-react-hooks';
import { db, leseMeta } from '../../db/db';
import { berechneHeute, JOKER_PRO_WOCHE } from '../../domain/heute';
import { mitSpStoff, naechstePruefung, ohneErgebnis, stoffBereit, tageBis } from '../../domain/pruefungen';
import { link } from '../../router';
import { countdownText, datumLang, LernplanEmpfehlung } from './PruefungenSeite';
import { useFsrsZustaende } from '../daten';
import { useEinstellungen } from '../hooks';
import { ErsteSchritte } from '../komponenten/ErsteSchritte';
import { HomeBildschirmHinweis } from '../komponenten/HomeBildschirmHinweis';
import { BeispielKnopf } from '../komponenten/BeispielKnopf';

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

const WOCHEN_TEXT = { gelernt: 'gelernt', joker: 'Joker genutzt', verpasst: 'nicht gelernt', heute: 'heute', spaeter: 'kommt noch' } as const;

/** Flamme der Lern-Serie: farbig, sobald heute gelernt wurde (wie bei gängigen Lern-Apps). */
function Flamme({ an }: { an: boolean }) {
  return (
    <svg className={'flamme' + (an ? ' an' : '')} viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
      <path d="M12 2c.6 3.2-1.2 5-2.7 6.7C7.8 10.4 6.5 12 6.5 14.6A5.5 5.5 0 0 0 12 20a5.5 5.5 0 0 0 5.5-5.4c0-2.3-1-4-2.2-5.3-.2 1.4-.9 2.4-2 2.9.4-3.3-.3-7.2-1.3-10.2z" />
      <path className="kern" d="M12 20a2.8 2.8 0 0 1-2.8-2.8c0-1.6 1.2-2.4 2-3.6.3 1 .9 1.6 1.6 2 .9.6 2 1.2 2 2.4A2.8 2.8 0 0 1 12 20z" />
    </svg>
  );
}

export function HeuteSeite() {
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const ereignisse = useLiveQuery(() => db.lernereignisse.toArray(), []);
  const pruefungen = useLiveQuery(() => db.pruefungen.toArray(), []);
  const letzterExport = useLiveQuery(() => leseMeta<string>('letzterExport'), [], undefined);
  const ersteSchritte = useLiveQuery(async () => (await leseMeta<string>('ersteSchritte')) ?? 'neu', [], 'laedt');
  const zustaende = useFsrsZustaende();
  const einstellungen = useEinstellungen();

  if (!karten || !lernpfade || !ereignisse || !zustaende || !pruefungen) return <section><h1>Heute</h1></section>;

  // Beim ersten Start (noch keine Karten) und nach „Erste Schritte erneut zeigen“
  const anleitung = ersteSchritte === 'zeigen' || (ersteSchritte === 'neu' && karten.length === 0) ? <ErsteSchritte /> : null;

  if (karten.length === 0) {
    return (
      <section className="stapel">
        <h1>Heute</h1>
        {anleitung}
        <HomeBildschirmHinweis />
        <div className="flaeche stapel">
          <p>Willkommen! Noch keine Karten vorhanden.</p>
          <p className="leise">Importiere zuerst ein Kartenpaket und das passende PDF in der Bibliothek – oder probiere die App mit erfundenen Beispielkarten aus.</p>
          <BeispielKnopf primaer />
          <a className="knopf gross" href={link('bibliothek')}>Zur Bibliothek</a>
        </div>
      </section>
    );
  }

  const jetzt = new Date();
  const z = berechneHeute({ karten, lernpfade, zustaende, ereignisse, einstellungen, letzterExport, jetzt, pruefungen });
  const naechsteRoh = naechstePruefung(pruefungen, jetzt);
  const naechste = naechsteRoh && mitSpStoff(naechsteRoh, lernpfade); // Stoff inkl. Stationen der SP
  const bereit = naechste ? stoffBereit(naechste, karten, zustaende, jetzt) : null;
  const offen = ohneErgebnis(pruefungen, jetzt);
  const nichtsZuTun = z.faelligHeute === 0 && z.neuHeute === 0;

  return (
    <section className="stapel">
      <h1>Heute</h1>
      {anleitung}

      {z.pruefWartend > 0 && (
        <a className="hinweis" href={link('pruefen')} data-testid="hinweis-pruefen" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
          <strong>{z.pruefWartend} {z.pruefWartend === 1 ? 'Karte wartet' : 'Karten warten'}</strong> in der Prüf-Warteschlange. Jetzt prüfen →
        </a>
      )}
      {z.exportHinweis && (
        <a className="hinweis" href={link('einstellungen')} data-testid="hinweis-export" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
          <strong>Lernstand sichern:</strong>{' '}
          {z.exportHinweis === 'nie' ? 'Du hast deinen Lernstand noch nie gesichert.'
            : z.exportHinweis === 'alt' ? 'Dein letzter Export ist älter als 7 Tage.'
              : 'Seit dem letzten Export hast du über 200 Karten bewertet.'}{' '}
          <strong>Jetzt exportieren →</strong>
        </a>
      )}

      {offen.map((p) => (
        <a key={p.id} className="hinweis" href={link('pruefung', p.id)} data-testid="hinweis-ergebnis" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
          Wie lief „{p.titel}“? <strong>Ergebnis eintragen →</strong>
        </a>
      ))}
      {naechste && (
        <div className="flaeche stapel" data-testid="naechste-pruefung" style={{ gap: '0.35rem' }}>
          <a href={link('pruefungen')} style={{ color: 'inherit', textDecoration: 'none' }}>
            <strong>{naechste.titel}</strong> <span data-testid="countdown">{countdownText(tageBis(naechste.datum, jetzt))}</span>
            <div className="leise">{datumLang(naechste.datum, naechste.uhrzeit)}{bereit !== null ? ` · Stoff bereit: ${Math.round(bereit * 100)} %` : ''}</div>
          </a>
          {naechste.stationIds.length > 0 && <LernplanEmpfehlung pruefung={naechste} />}
        </div>
      )}

      <div className={'flaeche serie-karte' + (z.serie.heuteGelernt ? ' an' : '')} data-testid="kachel-serie">
        <div className="serie-kopf">
          <Flamme an={z.serie.heuteGelernt} />
          <div>
            <div className="zahl">{z.serie.tage} {z.serie.tage === 1 ? 'Tag' : 'Tage'}</div>
            <div className="leise">Lern-Serie{!z.serie.heuteGelernt && z.serie.tage > 0 ? ' – heute noch lernen!' : z.serie.heuteGelernt ? ' – heute geschafft' : ''}</div>
          </div>
        </div>
        <ol className="woche" aria-label="Diese Woche">
          {z.serie.woche.map((t) => (
            <li key={t.tag} className={'wochentag ' + t.status} aria-label={`${t.kurz}: ${WOCHEN_TEXT[t.status]}`}>
              <span className="punkt" aria-hidden="true">{t.status === 'gelernt' ? '✓' : t.status === 'joker' ? '❄' : ''}</span>
              <span className="kurz" aria-hidden="true">{t.kurz}</span>
            </li>
          ))}
        </ol>
        <div className="leise klein" data-testid="joker" title="Ein Joker überbrückt einen Tag ohne Lernen.">❄ Joker diese Woche: {z.serie.jokerUebrig} von {JOKER_PRO_WOCHE}</div>
      </div>

      <div className="heute-raster">
        <div className="flaeche mitte ziel-kachel" data-testid="kachel-ziel">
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
      </div>

      <div className="start-aktionen stapel">
        {nichtsZuTun
          ? <p className="mitte leise">Für heute ist alles erledigt. {z.pruefWartend > 0 ? 'Prüfe neue Karten, um weiterzulernen.' : ''}</p>
          : z.gelerntMin < z.tageszielMin
            ? <p className="mitte" data-testid="hinweis-ziel">Noch {z.tageszielMin - z.gelerntMin} {z.tageszielMin - z.gelerntMin === 1 ? 'Minute' : 'Minuten'} bis zum Tagesziel.</p>
            : <p className="mitte erfolg" data-testid="hinweis-ziel">Tagesziel erreicht – stark!</p>}
        <a className={'knopf primaer gross' + (nichtsZuTun ? ' deaktiviert' : '')} href={link('lernen')} aria-disabled={nichtsZuTun || undefined}>Lernen</a>
        <a className="knopf gross" href={link('lernen') + '?modus=5min'}>Nur 5 Minuten</a>
      </div>
      {/* Unter den Hauptknöpfen, damit „Lernen“ am iPhone in Daumenreichweite bleibt */}
      <HomeBildschirmHinweis />
    </section>
  );
}
