import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../../db/db';
import type { Karte } from '../../db/typen';
import { clozeKlartext } from '../../domain/cloze';
import { annehmen, verwerfen, WARTESCHLANGE } from '../../domain/pruefen';
import { link } from '../../router';
import { useBreit } from '../hooks';
import { BearbeitenDialog } from '../komponenten/BearbeitenDialog';
import { KartenVorschau } from '../komponenten/KartenVorschau';
import { KonfliktAnzeige } from '../komponenten/KonfliktAnzeige';
import { QuellAnsicht } from '../komponenten/QuellAnsicht';
import { ZweiSpalten } from '../ZweiSpalten';

interface Gruppe {
  schluessel: string;
  lernpfadTitel: string;
  stationTitel: string;
  karten: Karte[];
}

export function PruefenSeite() {
  const karten = useLiveQuery(() => db.karten.where('status').anyOf(WARTESCHLANGE).toArray(), []);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  // Geteilte Pakete (M21): „von <autor>“
  const autoren = useLiveQuery(async () => new Map((await db.pakete.toArray()).filter((p) => p.autor).map((p) => [p.id, p.autor!])), [], new Map<string, string>());
  const [offen, setOffen] = useState<string | null>(null);
  const [gesehen, setGesehen] = useState<Set<string>>(new Set());
  const [bearbeiteId, setBearbeiteId] = useState<string | null>(null);
  const [quelleSeite, setQuelleSeite] = useState<number | null>(null);
  const [quelleOverlay, setQuelleOverlay] = useState(false);
  const breit = useBreit();

  const gruppen = useMemo<Gruppe[]>(() => {
    if (!karten || !lernpfade) return [];
    const ergebnis: Gruppe[] = [];
    for (const lp of lernpfade) {
      for (const s of lp.stationen) {
        const inStation = karten.filter((k) => k.lernpfadId === lp.id && k.stationId === s.id).sort((a, b) => a.id.localeCompare(b.id));
        if (inStation.length) ergebnis.push({ schluessel: `${lp.id}/${s.id}`, lernpfadTitel: lp.titel, stationTitel: s.titel, karten: inStation });
      }
    }
    const zugeordnet = new Set(ergebnis.flatMap((g) => g.karten.map((k) => k.id)));
    const rest = karten.filter((k) => !zugeordnet.has(k.id));
    if (rest.length) ergebnis.push({ schluessel: 'ohne', lernpfadTitel: '', stationTitel: 'Ohne Station', karten: rest });
    // Stationen nur mit Fall-Karten (lange Situationen) zuletzt – kurze Karten zuerst sind der leichtere Einstieg
    const nurFaelle = (g: Gruppe) => g.karten.every((k) => k.typ === 'fall');
    return ergebnis.sort((a, b) => Number(nurFaelle(a)) - Number(nurFaelle(b)));
  }, [karten, lernpfade]);

  if (!karten || !lernpfade) return <section><h1>Prüfen</h1></section>;
  const aktiv = karten.find((k) => k.id === offen) ?? null;
  const bearbeite = karten.find((k) => k.id === bearbeiteId) ?? null;

  function oeffne(k: Karte) {
    setOffen((o) => (o === k.id ? null : k.id));
    setQuelleSeite(null);
    setGesehen((g) => new Set(g).add(k.id));
  }

  function zeigeSeite(seite: number) {
    setQuelleSeite(seite);
    if (!breit) setQuelleOverlay(true);
  }

  const quelle = aktiv
    ? (quelleSeite ? { ...aktiv.quelle, seiten: [quelleSeite] } : aktiv.quelle)
    : null;

  const liste = (
    <section className="stapel">
      <h1>Prüfen</h1>
      {karten.length === 0 ? (
        <p className="leise">Keine Karten zu prüfen. {lernpfade.length === 0 && <a href={link('bibliothek')}>Kartenpaket importieren</a>}</p>
      ) : (
        <p className="leise">{karten.length} Karten warten auf Durchsicht. Tippe eine Karte an, um Lösung und Quelle zu sehen.</p>
      )}
      {gruppen.map((g) => {
        const angesehen = g.karten.filter((k) => gesehen.has(k.id)).length;
        const alleGesehen = angesehen === g.karten.length;
        return (
          <div key={g.schluessel} className="stapel" data-testid="pruef-station">
            <h2>{g.stationTitel} <span className="leise">({g.karten.length})</span></h2>
            <ul className="liste locker">
              {g.karten.map((k) => (
                <li key={k.id} data-testid="pruef-karte" data-karte={k.id}>
                  <button className="knopf option" aria-expanded={offen === k.id} onClick={() => oeffne(k)}
                          style={{ fontWeight: offen === k.id ? 600 : 400 }}>
                    <span className="drei-zeilen">{gesehen.has(k.id) ? '✓ ' : ''}{k.status === 'gemeldet' ? '⚑ ' : ''}{k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne}</span>
                    {k.paketId && autoren.has(k.paketId) && <small className="leise" data-testid="pruef-autor"> · von {autoren.get(k.paketId)}</small>}
                  </button>
                  {offen === k.id && (
                    <div className="flaeche stapel" style={{ marginTop: '0.5rem' }}>
                      <KartenVorschau karte={k} />
                      <KonfliktAnzeige ids={k.konfliktIds} onSeite={zeigeSeite} />
                      {!breit && <button className="knopf" onClick={() => setQuelleOverlay(true)}>Quelle</button>}
                      <div className="knopf-reihe">
                        <button className="knopf primaer" onClick={() => { void annehmen(db, [k.id]); setOffen(null); }}>Annehmen</button>
                        <button className="knopf" onClick={() => setBearbeiteId(k.id)}>Bearbeiten</button>
                        <button className="knopf gefahr" onClick={() => { void verwerfen(db, [k.id]); setOffen(null); }}>Verwerfen</button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <button className="knopf" disabled={!alleGesehen}
                    onClick={() => void annehmen(db, g.karten.map((k) => k.id))}>
              Station komplett annehmen
            </button>
            {!alleGesehen && <p className="leise">{angesehen} von {g.karten.length} Karten angesehen – erst nach Durchsicht aller Karten möglich.</p>}
          </div>
        );
      })}
    </section>
  );

  return (
    <>
      <ZweiSpalten
        links={liste}
        rechts={quelle ? <QuellAnsicht quelle={quelle} /> : undefined}
        rechtsOffen={breit ? !!quelle : quelleOverlay && !!quelle}
        onSchliessen={() => setQuelleOverlay(false)}
      />
      {bearbeite && <BearbeitenDialog karte={bearbeite} onFertig={() => setBearbeiteId(null)} />}
    </>
  );
}
