import { useEffect } from 'react';
import { useRoute } from '../router';
import { useEinstellungen } from './hooks';
import { wendeSchriftAn, wendeThemaAn } from './thema';
import { Navigation } from './Navigation';
import { HeuteSeite } from './seiten/HeuteSeite';
import { LernenSeite } from './seiten/LernenSeite';
import { PruefenSeite } from './seiten/PruefenSeite';
import { LernpfadSeite } from './seiten/LernpfadSeite';
import { BibliothekSeite } from './seiten/BibliothekSeite';
import { EinstellungenSeite } from './seiten/EinstellungenSeite';
import { DokumentSeite } from './seiten/DokumentSeite';
import { VorschlaegeSeite } from './seiten/VorschlaegeSeite';
import { BildKarteEditorSeite } from './seiten/BildKarteEditorSeite';
import { KarteEditorSeite } from './seiten/KarteEditorSeite';
import { KartenSeite } from './seiten/KartenSeite';
import { MehrSeite } from './seiten/MehrSeite';
import { PruefungenSeite, PruefungFormularSeite } from './seiten/PruefungenSeite';
import { ProbeklausurSeite } from './seiten/ProbeklausurSeite';
import { StatistikSeite } from './seiten/StatistikSeite';
import { SucheSeite } from './seiten/SucheSeite';
import { GlossarSeite } from './seiten/GlossarSeite';
import { TutorSeite } from './seiten/TutorSeite';
import { AusbildungSeite, SchwerpunktSeite } from './seiten/AusbildungSeite';
import { HilfeSeite } from './seiten/HilfeSeite';
import { VerwechslungenSeite } from './seiten/VerwechslungenSeite';
import { ErfolgeSeite } from './seiten/ErfolgeSeite';
import { SimulationSeite } from './seiten/SimulationSeite';
import { AblaufplanSeite, PraxisSeite } from './seiten/PraxisSeite';
import { link } from '../router';
import { UpdateHinweis } from './komponenten/UpdateHinweis';
import { Rundgang, useRundgangSchritt } from './komponenten/Rundgang';

export function App() {
  const route = useRoute();
  const einstellungen = useEinstellungen();
  const rundgang = useRundgangSchritt();
  useEffect(() => wendeThemaAn(einstellungen.dunkel), [einstellungen.dunkel]);
  useEffect(() => wendeSchriftAn(einstellungen.schrift), [einstellungen.schrift]);

  const [seite, param] = route.pfad;
  let inhalt;
  switch (seite) {
    case 'lernen': inhalt = <LernenSeite key={route.query.get('modus') ?? ''} modus={route.query.get('modus')} />; break;
    case 'pruefen': inhalt = <PruefenSeite />; break;
    case 'lernpfad': inhalt = <LernpfadSeite />; break;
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
      <main className="haupt" id="haupt">{inhalt}</main>
      <Rundgang />
      <Navigation aktiv={seite ?? 'heute'} />
    </div>
  );
}
