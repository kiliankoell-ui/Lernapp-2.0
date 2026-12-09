import { useLiveQuery } from 'dexie-react-hooks';
import { useDeferredValue, useMemo, useState } from 'react';
import { db } from '../../db/db';
import type { GlossarEintrag } from '../../db/typen';
import { falte } from '../../domain/text';
import { link } from '../../router';

type Sortierung = 'deutsch' | 'fachbegriff';

function alsKarte(g: GlossarEintrag): string {
  const q = new URLSearchParams({ typ: 'basic', vorne: g.deutsch, hinten: g.fachbegriff });
  if (g.dokumentDateiname) { q.set('datei', g.dokumentDateiname); q.set('seiten', g.seiten.join(', ')); }
  return link('karte', 'neu') + '?' + q.toString();
}

// Glossar (M10): alphabetisch, in beide Richtungen suchbar, „als Karte“ öffnet den Editor vorausgefüllt.
export function GlossarSeite({ start }: { start: string }) {
  const eintraege = useLiveQuery(() => db.glossar.toArray(), [], []);
  const [suche, setSuche] = useState(start);
  const [nach, setNach] = useState<Sortierung>('deutsch');
  const s = useDeferredValue(falte(suche.trim()));
  const liste = useMemo(() => {
    const sammler = new Intl.Collator('de');
    return eintraege
      .filter((g) => !s || falte(g.deutsch).includes(s) || falte(g.fachbegriff).includes(s))
      .sort((a, b) => sammler.compare(a[nach], b[nach]));
  }, [eintraege, s, nach]);
  const andere: Sortierung = nach === 'deutsch' ? 'fachbegriff' : 'deutsch';

  return (
    <section className="stapel">
      <h1>Glossar</h1>
      <p className="leise" style={{ margin: 0 }}>Begriffspaare aus übernommenen Regel-Vorschlägen.</p>
      <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Glossar durchsuchen" placeholder="Deutsch oder Fachbegriff" />
      <div className="segment" role="radiogroup" aria-label="Sortierung">
        {(['deutsch', 'fachbegriff'] as const).map((w) => (
          <label key={w} className={'segment-teil' + (nach === w ? ' aktiv' : '')}>
            <input type="radio" name="sortierung" checked={nach === w} onChange={() => setNach(w)} />{w === 'deutsch' ? 'Deutsch A–Z' : 'Fachbegriff A–Z'}
          </label>
        ))}
      </div>
      {eintraege.length === 0 && <p className="leise">Noch keine Einträge. Sie entstehen beim Übernehmen von Begriffspaaren unter „Karten vorschlagen“.</p>}
      {eintraege.length > 0 && liste.length === 0 && <p className="leise">Keine Treffer.</p>}
      <ul className="liste gruppiert">
        {liste.map((g) => (
          <li key={g.id} className="karten-zeile" data-testid="glossar-eintrag">
            <div style={{ flex: 1 }}>
              <strong>{g[nach]}</strong> – {g[andere]}
              {g.seiten.length > 0 && <div className="leise">{g.dokumentDateiname ? `${g.dokumentDateiname}, ` : ''}S. {g.seiten.join(', ')}</div>}
            </div>
            <a className="knopf" href={alsKarte(g)}>als Karte</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
