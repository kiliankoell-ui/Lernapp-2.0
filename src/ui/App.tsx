import { NeuigkeitenSeite } from './komponenten/Neuigkeiten';
import { lazy, Suspense, useEffect } from 'react';
import { useRoute } from '../router';
import { useEinstellungen } from './hooks';
import { wendeSchriftAn, wendeThemaAn } from './thema';
import { Navigation } from './Navigation';
import { HeuteSeite } from './seiten/HeuteSeite';
import { LernenSeite } from './seiten/LernenSeite';
import { PruefenSeite } from './seiten/PruefenSeite';
import { LernpfadSeite, ThemaSeite } from './seiten/LernpfadSeite';
import { BibliothekSeite } from './seiten/BibliothekSeite';
import { MehrSeite } from './seiten/MehrSeite';
import { link } from '../router';
import { UpdateHinweis } from './komponenten/UpdateHinweis';
import { Fehlergrenze } from './komponenten/Fehlergrenze';
import { Rundgang, useRundgangSchritt } from './komponenten/Rundgang';

// Selten genutzte Seiten laden erst bei Bedarf (kleineres Start-Paket, schnellerer Start am iPhone).
// Offline bleibt alles verfügbar: der Service Worker hält jeden Teil im Precache.
const EinstellungenSeite = lazy(() => import('./seiten/EinstellungenSeite').then((m) => ({ default: m.EinstellungenSeite })));
const DokumentSeite = lazy(() => import('./seiten/DokumentSeite').then((m) => ({ default: m.DokumentSeite })));
const VorschlaegeSeite = lazy(() => import('./seiten/VorschlaegeSeite').then((m) => ({ default: m.VorschlaegeSeite })));
const BildKarteEditorSeite = lazy(() => import('./seiten/BildKarteEditorSeite').then((m) => ({ default: m.BildKarteEditorSeite })));
const KarteEditorSeite = lazy(() => import('./seiten/KarteEditorSeite').then((m) => ({ default: m.KarteEditorSeite })));
const KartenSeite = lazy(() => import('./seiten/KartenSeite').then((m) => ({ default: m.KartenSeite })));
const PruefungenSeite = lazy(() => import('./seiten/PruefungenSeite').then((m) => ({ default: m.PruefungenSeite })));
const PruefungFormularSeite = lazy(() => import('./seiten/PruefungenSeite').then((m) => ({ default: m.PruefungFormularSeite })));
const ProbeklausurSeite = lazy(() => import('./seiten/ProbeklausurSeite').then((m) => ({ default: m.ProbeklausurSeite })));
const StatistikSeite = lazy(() => import('./seiten/StatistikSeite').then((m) => ({ default: m.StatistikSeite })));
const SucheSeite = lazy(() => import('./seiten/SucheSeite').then((m) => ({ default: m.SucheSeite })));
const GlossarSeite = lazy(() => import('./seiten/GlossarSeite').then((m) => ({ default: m.GlossarSeite })));
const TutorSeite = lazy(() => import('./seiten/TutorSeite').then((m) => ({ default: m.TutorSeite })));
const AusbildungSeite = lazy(() => import('./seiten/AusbildungSeite').then((m) => ({ default: m.AusbildungSeite })));
const SchwerpunktSeite = lazy(() => import('./seiten/AusbildungSeite').then((m) => ({ default: m.SchwerpunktSeite })));
const HilfeSeite = lazy(() => import('./seiten/HilfeSeite').then((m) => ({ default: m.HilfeSeite })));
const VerwechslungenSeite = lazy(() => import('./seiten/VerwechslungenSeite').then((m) => ({ default: m.VerwechslungenSeite })));
const ErfolgeSeite = lazy(() => import('./seiten/ErfolgeSeite').then((m) => ({ default: m.ErfolgeSeite })));
const SimulationSeite = lazy(() => import('./seiten/SimulationSeite').then((m) => ({ default: m.SimulationSeite })));
const AblaufplanSeite = lazy(() => import('./seiten/PraxisSeite').then((m) => ({ default: m.AblaufplanSeite })));
const PraxisSeite = lazy(() => import('./seiten/PraxisSeite').then((m) => ({ default: m.PraxisSeite })));

export function App() {
  const route = useRoute();
  const einstellungen = useEinstellungen();
  const rundgang = useRundgangSchritt();
  useEffect(() => wendeThemaAn(einstellungen.dunkel), [einstellungen.dunkel]);
  useEffect(() => wendeSchriftAn(einstellungen.schrift), [einstellungen.schrift]);

  const [seite, param] = route.pfad;
  let inhalt;
  switch (seite) {
    case 'lernen': inhalt = <LernenSeite key={(route.query.get('modus') ?? '') + (route.query.get('station') ?? '') + (route.query.get('thema') ?? '')} modus={route.query.get('modus')} station={route.query.get('station')} thema={route.query.get('thema')} />; break;
    case 'pruefen': inhalt = <PruefenSeite />; break;
    case 'lernpfad': inhalt = <LernpfadSeite />; break;
    case 'thema': inhalt = <ThemaSeite key={route.query.get('id') ?? ''} id={route.query.get('id') ?? ''} />; break;
    case 'bibliothek': inhalt = <BibliothekSeite />; break;
    case 'einstellungen': inhalt = <EinstellungenSeite />; break;
    case 'dokument': inhalt = <DokumentSeite id={param ?? ''} seite={Number(route.query.get('seite') ?? 1)} suche={route.query.get('suche')} />; break;
    case 'vorschlaege': inhalt = <VorschlaegeSeite dokumentId={param ?? ''} />; break;
    case 'karte': inhalt = <KarteEditorSeite key={param + route.query.toString()} id={param ?? 'neu'} query={route.query} />; break;
    case 'bildkarte': inhalt = <BildKarteEditorSeite key={param + route.query.toString()} id={param ?? 'neu'} query={route.query} />; break;
    case 'karten': inhalt = <KartenSeite />; break;
    case 'mehr': inhalt = <MehrSeite />; break;
    case 'probeklausur': inhalt = <ProbeklausurSeite key={(param ?? '') + route.query.toString()} id={param} pruefungId={route.query.get('pruefung')} mini={route.query.has('mini')} />; break;
    case 'statistik': inhalt = <StatistikSeite />; break;
    case 'pruefungen': inhalt = <PruefungenSeite />; break;
    case 'pruefung': inhalt = <PruefungFormularSeite key={param} id={param ?? 'neu'} />; break;
    case 'suche': inhalt = <SucheSeite key={route.query.get('q') ?? ''} start={route.query.get('q') ?? ''} />; break;
    case 'glossar': inhalt = <GlossarSeite key={route.query.get('suche') ?? ''} start={route.query.get('suche') ?? ''} />; break;
    case 'tutor': inhalt = <TutorSeite />; break;
    case 'simulation': inhalt = <SimulationSeite key={(param ?? '') + route.query.toString()} id={param} pruefungId={route.query.get('pruefung')} art={route.query.get('art')} />; break;
    case 'praxis': inhalt = <PraxisSeite key={route.query.toString()} pruefungId={route.query.get('pruefung')} teil={route.query.get('teil')} />; break;
    case 'ablaufplan': inhalt = <AblaufplanSeite key={route.pfad.join('/') + route.query.toString()} id={param ?? 'neu'} art={route.query.get('art')} unter={route.pfad[2]} pruefungId={route.query.get('pruefung')} gespeichert={route.query.has('gespeichert')} />; break;
    case 'hilfe': inhalt = <HilfeSeite />; break;
    case 'neuigkeiten': inhalt = <NeuigkeitenSeite />; break;
    case 'erfolge': inhalt = <ErfolgeSeite />; break;
    case 'verwechslungen': inhalt = <VerwechslungenSeite />; break;
    case 'ausbildung': inhalt = param ? <SchwerpunktSeite nr={Number(param)} /> : <AusbildungSeite />; break;
    default: inhalt = <HeuteSeite />;
  }
  return (
    <div className={'app' + (rundgang !== null ? ' rundgang-aktiv' : '')}>
      <header className="kopfleiste">
        {seite !== 'suche' && (
          <a href={link('suche')} className="lupe" aria-label="Suchen">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" />
            </svg>
            <span className="lupe-text">Suchen</span>
          </a>
        )}
      </header>
      <UpdateHinweis />
      <main className="haupt" id="haupt"><Fehlergrenze schluessel={route.pfad.join('/')}><Suspense fallback={<p className="leise" role="status">Wird geladen …</p>}>{inhalt}</Suspense></Fehlergrenze></main>
      <Rundgang />
      <Navigation aktiv={seite ?? 'heute'} />
    </div>
  );
}
