import { useLiveQuery } from 'dexie-react-hooks';
import { db, leseMeta, schreibeMeta } from '../../db/db';
import { miniKlausurHeute, pruefungsModus } from '../../domain/pruefungsmodus';
import { berechneHeute, JOKER_PRO_WOCHE } from '../../domain/heute';
import { mitSpStoff, naechstePruefung, ohneErgebnis, stoffBereit, tageBis } from '../../domain/pruefungen';
import { link } from '../../router';
import { countdownText, datumLang, LernplanEmpfehlung } from './PruefungenSeite';
import { useFsrsZustaende } from '../daten';
import { useEinstellungen } from '../hooks';
import { ErsteSchritte } from '../komponenten/ErsteSchritte';
import { istWissenspaket } from '../dienste/wissen';
import { HomeBildschirmHinweis } from '../komponenten/HomeBildschirmHinweis';
import { BeispielKnopf } from '../komponenten/BeispielKnopf';
import { AktivitaetsRinge, LevelKarte, Tagesaufgaben, useErfolge } from '../komponenten/Spiel';
import { WochenRueckblickKarte } from '../komponenten/Wochenrueckblick';
import { LerngruppeZeile } from '../komponenten/Lerngruppe';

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

/** Großer Titel wie in iOS mit Datum darüber. */
function TitelHeute() {
  const datum = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <header className="gross-titel">
      <div className="datum-zeile">{datum}</div>
      <h1>Heute</h1>
    </header>
  );
}

export function HeuteSeite() {
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const ereignisse = useLiveQuery(() => db.lernereignisse.toArray(), []);
  const pruefungen = useLiveQuery(() => db.pruefungen.toArray(), []);
  const letzterExport = useLiveQuery(() => leseMeta<string>('letzterExport'), [], undefined);
  const pruefungsmodusAus = useLiveQuery(() => leseMeta<string>('pruefungsmodusAus'), [], undefined);
  const probeklausuren = useLiveQuery(() => db.probeklausuren.toArray(), []);
  const ersteSchritte = useLiveQuery(async () => (await leseMeta<string>('ersteSchritte')) ?? 'neu', [], 'laedt');
  const zustaende = useFsrsZustaende();
  const einstellungen = useEinstellungen();
  const erfolge = useErfolge();

  if (!karten || !lernpfade || !ereignisse || !zustaende || !pruefungen) return <section><h1>Heute</h1></section>;

  // Beim ersten Start (noch keine Karten) und nach „Erste Schritte erneut zeigen“
  // (die eingebauten Wissenspakete zählen dabei nicht – sie sind von Anfang an da)
  const eigene = karten.filter((k) => !istWissenspaket(k.paketId)).length;
  const anleitung = ersteSchritte === 'zeigen' || (ersteSchritte === 'neu' && eigene === 0) ? <ErsteSchritte /> : null;

  if (karten.length === 0) {
    return (
      <section className="stapel">
        <TitelHeute />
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
  const z = berechneHeute({ karten, lernpfade, zustaende, ereignisse, einstellungen, letzterExport, jetzt, pruefungen, pruefungsmodusAus });
  const pm = pruefungsModus(pruefungen, lernpfade, jetzt, pruefungsmodusAus);
  const naechsteRoh = naechstePruefung(pruefungen, jetzt);
  const naechste = naechsteRoh && mitSpStoff(naechsteRoh, lernpfade); // Stoff inkl. Stationen der SP
  const bereit = naechste ? stoffBereit(naechste, karten, zustaende, jetzt) : null;
  const offen = ohneErgebnis(pruefungen, jetzt);
  const nichtsZuTun = z.faelligHeute === 0 && z.neuHeute === 0;

  return (
    <section className="stapel heute">
      <TitelHeute />
      {anleitung}
      {eigene === 0 && (
        <div className="flaeche stapel" data-testid="ohne-eigene">
          <p style={{ margin: 0 }}>In „Prüfen“ warten schon die eingebauten Wissenskarten. Deine eigenen Karten entstehen aus deinen PDFs in der Bibliothek – oder probiere die App mit erfundenen Beispielkarten aus.</p>
          <BeispielKnopf />
        </div>
      )}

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

      {pm && (
        <div className="flaeche stapel pruefungsmodus" data-testid="pruefungsmodus">
          <div>
            <strong><span aria-hidden="true">🎓 </span>Prüfungsmodus</strong>
            <div className="leise">{pm.tage === 0 ? 'Heute' : pm.tage === 1 ? 'Morgen' : `In ${pm.tage} Tagen`}: {pm.pruefung.titel}</div>
          </div>
          <p style={{ margin: 0 }}>
            {pm.neueErlaubt ? 'Neue Karten kommen nur noch aus dem Prüfungsstoff' : 'Keine neuen Karten mehr – jetzt zählt Wiederholen'}; fällige Wiederholungen des Stoffs zuerst.
          </p>
          <div className="knopf-reihe">
            <a className="knopf" href={link('lernen') + '?modus=pruefung'}>Prüfungsstoff wiederholen</a>
            <a className="knopf" href={`${link('probeklausur')}?pruefung=${encodeURIComponent(pm.pruefung.id)}&mini=1`} data-testid="mini-klausur">
              {probeklausuren && miniKlausurHeute(probeklausuren, pm.pruefung.id, jetzt) ? '✓ ' : ''}Mini-Probeklausur (10 Min.)
            </a>
          </div>
          <button className="knopf" onClick={() => void schreibeMeta('pruefungsmodusAus', pm.pruefung.id)}>Prüfungsmodus für diesen Termin ausschalten</button>
        </div>
      )}
      {erfolge && <LevelKarte e={erfolge} kompakt />}
      {erfolge && <AktivitaetsRinge e={erfolge} />}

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

      {erfolge && <Tagesaufgaben e={erfolge} />}
      {erfolge && <WochenRueckblickKarte ereignisse={ereignisse} karten={karten} lernpfade={lernpfade} erfolge={erfolge} jetzt={jetzt} />}
      <LerngruppeZeile />

      {/* Schwebt unten über der Navigation (Daumenzone am iPhone), bis man ans Seitenende scrollt */}
      <div className="start-aktionen" data-testid="start-aktionen">
        <div className="start-zahlen">
          <span data-testid="kachel-faellig"><span className="zahl">{z.faelligHeute}</span> fällig</span>
          <span data-testid="kachel-neu"><span className="zahl">{z.neuHeute}</span> neu</span>
          <span data-testid="kachel-ziel"><span className="zahl">{z.gelerntMin}/{z.tageszielMin}</span> Min.</span>
        </div>
        {nichtsZuTun
          ? <p className="mitte leise start-hinweis">Für heute ist alles erledigt. {z.pruefWartend > 0 ? 'Prüfe neue Karten, um weiterzulernen.' : ''}</p>
          : z.gelerntMin < z.tageszielMin
            ? <p className="mitte start-hinweis" data-testid="hinweis-ziel">Noch {z.tageszielMin - z.gelerntMin} {z.tageszielMin - z.gelerntMin === 1 ? 'Minute' : 'Minuten'} bis zum Tagesziel.</p>
            : <p className="mitte erfolg start-hinweis" data-testid="hinweis-ziel">Tagesziel erreicht – stark!</p>}
        <div className="start-knoepfe">
          <a className={'knopf primaer gross' + (nichtsZuTun ? ' deaktiviert' : '')} href={link('lernen')} aria-disabled={nichtsZuTun || undefined}>Lernen</a>
          <a className="knopf gross" href={link('lernen') + '?modus=5min'}>Nur 5 Minuten</a>
        </div>
      </div>
      {/* Unter den Hauptknöpfen, damit „Lernen“ am iPhone in Daumenreichweite bleibt */}
      <HomeBildschirmHinweis />
    </section>
  );
}
