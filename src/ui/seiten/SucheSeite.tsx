import { useLiveQuery } from 'dexie-react-hooks';
import { useDeferredValue, useMemo, useState } from 'react';
import { db } from '../../db/db';
import { ausschnitt, baueIndex, suche, type Treffer } from '../../domain/suche';
import { link } from '../../router';

function Markiert({ t }: { t: Treffer }) {
  return (
    <span className="leise ausschnitt">
      {ausschnitt(t.text, t.begriffe).map((a, i) => (a.treffer ? <mark key={i}>{a.text}</mark> : <span key={i}>{a.text}</span>))}
    </span>
  );
}

// Volltextsuche über Karten, Folien und Glossar (M10).
export function SucheSeite({ start }: { start: string }) {
  const [anfrage, setAnfrage] = useState(start);
  const verzoegert = useDeferredValue(anfrage);
  const daten = useLiveQuery(async () => {
    const [karten, seitentexte, glossar, dokumente] = await Promise.all([db.karten.toArray(), db.seitentexte.toArray(), db.glossar.filter((g) => !g.geloescht).toArray(), db.dokumente.toArray()]);
    return { karten, seitentexte, glossar, dokumente };
  }, []);
  const index = useMemo(() => daten && baueIndex({
    karten: daten.karten, seitentexte: daten.seitentexte, glossar: daten.glossar,
    dokumentTitel: new Map(daten.dokumente.map((d) => [d.id, d.titel])),
  }), [daten]);
  const karten = useMemo(() => new Map(daten?.karten.map((k) => [k.id, k])), [daten]);
  const ergebnis = useMemo(() => (index ? suche(index, verzoegert) : null), [index, verzoegert]);
  const seitentext = useMemo(() => new Map(daten?.seitentexte.map((s) => [s.id, s])), [daten]);

  const anzahl = ergebnis ? ergebnis.karte.length + ergebnis.folie.length + ergebnis.glossar.length : 0;
  return (
    <section className="stapel">
      <h1>Suche</h1>
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <input type="search" autoFocus value={anfrage} onChange={(e) => setAnfrage(e.target.value)}
               aria-label="Suchbegriff" placeholder="Karten, Folien und Glossar durchsuchen" enterKeyHint="search" />
      </form>
      {!index && <p className="leise">Suchindex wird aufgebaut …</p>}
      {ergebnis && verzoegert.trim() && anzahl === 0 && <p className="leise">Keine Treffer.</p>}
      {ergebnis && ergebnis.karte.length > 0 && (
        <div data-testid="treffer-karten">
          <h2>Karten ({ergebnis.karte.length})</h2>
          <ul className="liste treffer-liste">
            {ergebnis.karte.map((t) => {
              const k = karten.get(t.id);
              return (
                <li key={t.id}>
                  <a href={link(k?.typ === 'bildverdecken' ? 'bildkarte' : 'karte', t.id)}>
                    <strong>{t.titel}</strong><br /><Markiert t={t} />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {ergebnis && ergebnis.folie.length > 0 && (
        <div data-testid="treffer-folien">
          <h2>Folien ({ergebnis.folie.length})</h2>
          <ul className="liste treffer-liste">
            {ergebnis.folie.map((t) => {
              const s = seitentext.get(t.id);
              return (
                <li key={t.id}>
                  <a href={s ? link('dokument', s.dokumentId) + `?seite=${s.seite}&suche=${encodeURIComponent(verzoegert)}` : '#'}>
                    <strong>{t.titel}</strong><br /><Markiert t={t} />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {ergebnis && ergebnis.glossar.length > 0 && (
        <div data-testid="treffer-glossar">
          <h2>Glossar ({ergebnis.glossar.length})</h2>
          <ul className="liste treffer-liste">
            {ergebnis.glossar.map((t) => (
              <li key={t.id}>
                <a href={link('glossar') + `?suche=${encodeURIComponent(t.titel)}`}><strong>{t.titel}</strong> – {t.text}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
