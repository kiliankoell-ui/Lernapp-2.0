import { useEffect } from 'react';
import { useRoute } from '../router';
import { useEinstellungen } from './hooks';
import { wendeThemaAn } from './thema';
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

export function App() {
  const route = useRoute();
  const einstellungen = useEinstellungen();
  useEffect(() => wendeThemaAn(einstellungen.dunkel), [einstellungen.dunkel]);

  const [seite, param] = route.pfad;
  let inhalt;
  switch (seite) {
    case 'lernen': inhalt = <LernenSeite modus={route.query.get('modus')} />; break;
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
    default: inhalt = <HeuteSeite />;
  }
  return (
    <div className="app">
      <main className="haupt" id="haupt">{inhalt}</main>
      <Navigation aktiv={seite ?? 'heute'} />
    </div>
  );
}
