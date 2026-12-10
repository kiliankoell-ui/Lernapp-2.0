import { useLiveQuery } from 'dexie-react-hooks';
import { useDeferredValue, useMemo, useState } from 'react';
import { db } from '../../db/db';
import type { GlossarEintrag } from '../../db/typen';
import { loescheGlossarEintrag, sichtbar, speichereGlossarEintrag } from '../../domain/glossar';
import { falte } from '../../domain/text';
import { link } from '../../router';

type Sortierung = 'deutsch' | 'fachbegriff';

function alsKarte(g: GlossarEintrag): string {
  const q = new URLSearchParams({ typ: 'basic', vorne: g.deutsch, hinten: g.fachbegriff });
  if (g.dokumentDateiname && g.seiten.length) { q.set('datei', g.dokumentDateiname); q.set('seiten', g.seiten.join(', ')); }
  return link('karte', 'neu') + '?' + q.toString();
}

/** Formular für neuen oder geänderten Eintrag. */
function EintragFormular({ eintrag, fertig }: { eintrag?: GlossarEintrag; fertig: () => void }) {
  const [deutsch, setDeutsch] = useState(eintrag?.deutsch ?? '');
  const [fach, setFach] = useState(eintrag?.fachbegriff ?? '');
  const [fehler, setFehler] = useState<string[]>([]);
  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    const f = await speichereGlossarEintrag(db, { id: eintrag?.id, deutsch, fachbegriff: fach });
    setFehler(f);
    if (!f.length) fertig();
  }
  return (
    <form className="flaeche stapel" onSubmit={(e) => void speichern(e)} data-testid="glossar-formular">
      <label className="beschriftung">Deutsch
        <input value={deutsch} onChange={(e) => setDeutsch(e.target.value)} autoFocus={!eintrag} />
      </label>
      <label className="beschriftung">Fachbegriff
        <input value={fach} onChange={(e) => setFach(e.target.value)} />
      </label>
      {fehler.map((f) => <p key={f} className="hinweis fehler" role="alert" style={{ margin: 0 }}>{f}</p>)}
      <div className="knopf-reihe">
        <button type="submit" className="knopf primaer">Speichern</button>
        <button type="button" className="knopf" onClick={fertig}>Abbrechen</button>
      </div>
    </form>
  );
}

// Glossar (M10): alphabetisch, in beide Richtungen suchbar, „als Karte“ öffnet den Editor vorausgefüllt.
// Pflege (2026-12-10): Einträge von Hand anlegen, bearbeiten, löschen.
export function GlossarSeite({ start }: { start: string }) {
  const alle = useLiveQuery(() => db.glossar.toArray(), [], []);
  const eintraege = useMemo(() => alle.filter(sichtbar), [alle]);
  const [suche, setSuche] = useState(start);
  const [nach, setNach] = useState<Sortierung>('deutsch');
  const [bearbeite, setBearbeite] = useState<string | 'neu' | null>(null);
  const s = useDeferredValue(falte(suche.trim()));
  const liste = useMemo(() => {
    const sammler = new Intl.Collator('de');
    return eintraege
      .filter((g) => !s || falte(g.deutsch).includes(s) || falte(g.fachbegriff).includes(s))
      .sort((a, b) => sammler.compare(a[nach], b[nach]));
  }, [eintraege, s, nach]);
  const andere: Sortierung = nach === 'deutsch' ? 'fachbegriff' : 'deutsch';

  async function loeschen(g: GlossarEintrag) {
    if (confirm(`„${g.deutsch} – ${g.fachbegriff}“ aus dem Glossar löschen?`)) await loescheGlossarEintrag(db, g.id);
  }

  return (
    <section className="stapel">
      <h1>Glossar</h1>
      <p className="leise" style={{ margin: 0 }}>
        Begriffspaare aus angenommenen Karten („Fachbegriff für …?“) und eigene Einträge. Verwirfst du die Karte, verschwindet
        ein automatischer Eintrag wieder.
      </p>
      {bearbeite === 'neu'
        ? <EintragFormular fertig={() => setBearbeite(null)} />
        : <div><button type="button" className="knopf" onClick={() => setBearbeite('neu')}>Eintrag hinzufügen</button></div>}
      <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Glossar durchsuchen" placeholder="Deutsch oder Fachbegriff" />
      <div className="segment" role="radiogroup" aria-label="Sortierung">
        {(['deutsch', 'fachbegriff'] as const).map((w) => (
          <label key={w} className={'segment-teil' + (nach === w ? ' aktiv' : '')}>
            <input type="radio" name="sortierung" checked={nach === w} onChange={() => setNach(w)} />{w === 'deutsch' ? 'Deutsch A–Z' : 'Fachbegriff A–Z'}
          </label>
        ))}
      </div>
      {eintraege.length === 0 && <p className="leise">Noch keine Einträge. Sie entstehen, wenn du Begriffspaar-Karten annimmst – oder über „Eintrag hinzufügen“.</p>}
      {eintraege.length > 0 && liste.length === 0 && <p className="leise">Keine Treffer.</p>}
      <ul className="liste gruppiert">
        {liste.map((g) => (
          <li key={g.id} className="stapel" data-testid="glossar-eintrag">
            {bearbeite === g.id ? <EintragFormular eintrag={g} fertig={() => setBearbeite(null)} /> : (
              <>
                <div>
                  <strong>{g[nach]}</strong> – {g[andere]}
                  {g.seiten.length > 0 && <div className="leise">{g.dokumentDateiname ? `${g.dokumentDateiname}, ` : ''}S. {g.seiten.join(', ')}</div>}
                </div>
                <div className="knopf-reihe">
                  <a className="knopf" href={alsKarte(g)}>als Karte</a>
                  <button type="button" className="knopf" onClick={() => setBearbeite(g.id)}>Bearbeiten</button>
                  <button type="button" className="knopf gefahr" onClick={() => void loeschen(g)}>Löschen</button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
