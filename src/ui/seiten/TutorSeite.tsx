import { useEffect, useRef, useState } from 'react';
import { db } from '../../db/db';
import { kiBereit, type KiNachricht } from '../../domain/ki';
import { frageTutor, waehleTutorQuellen, zerlegeBelege, type TutorQuelle } from '../../domain/kifunktionen';
import { link } from '../../router';
import { KiAusHinweis, useKi } from '../komponenten/Ki';

interface Eintrag { frage: string; antwort?: string; fehler?: string; quellen: TutorQuelle[] }

const folienLink = (q: TutorQuelle) => link('dokument', q.dokumentId) + `?seite=${q.seite}`;

function Antwort({ e }: { e: Eintrag }) {
  const nachNr = new Map(e.quellen.map((q) => [q.nr, q]));
  return (
    <div className="flaeche ki-antwort tutor-antwort" data-testid="tutor-antwort">
      <div style={{ whiteSpace: 'pre-line' }}>
        {zerlegeBelege(e.antwort ?? '').map((t, i) => {
          if ('text' in t) return <span key={i}>{t.text.replace(/\*\*(.+?)\*\*/g, '$1')}</span>;
          const q = nachNr.get(t.quelle);
          return q
            ? <a key={i} className="beleg" href={folienLink(q)} title={`${q.titel}, Seite ${q.seite}`}>S. {q.seite}</a>
            : <span key={i} className="leise">[Q{t.quelle}]</span>;
        })}
      </div>
      {e.quellen.length > 0 && (
        <ul className="tutor-quellen" aria-label="Verwendete Folien">
          {e.quellen.map((q) => <li key={q.nr}><a className="beleg" href={folienLink(q)}>{q.titel}, S. {q.seite}</a></li>)}
        </ul>
      )}
    </div>
  );
}

/** „Frag die Unterlagen“: Volltextsuche wählt 5 Folien, die KI antwortet mit Seitenangaben. Verlauf nur im Arbeitsspeicher. */
export function TutorSeite() {
  const ki = useKi();
  const [verlauf, setVerlauf] = useState<Eintrag[]>([]);
  const [frage, setFrage] = useState('');
  const [laedt, setLaedt] = useState(false);
  const ende = useRef<HTMLDivElement>(null);
  useEffect(() => { ende.current?.scrollIntoView?.({ block: 'end' }); }, [verlauf]);

  async function senden() {
    const f = frage.trim();
    if (!f || laedt) return;
    setLaedt(true);
    setFrage('');
    const [seitentexte, dokumente] = await Promise.all([db.seitentexte.toArray(), db.dokumente.toArray()]);
    const quellen = waehleTutorQuellen(f, seitentexte, new Map(dokumente.map((d) => [d.id, d.titel])));
    setVerlauf((v) => [...v, { frage: f, quellen }]);
    const bisher: KiNachricht[] = verlauf.filter((e) => e.antwort).flatMap((e) => [
      { role: 'user' as const, content: e.frage }, { role: 'assistant' as const, content: e.antwort! },
    ]);
    const r = await frageTutor(db, bisher, f, quellen, new Date());
    setVerlauf((v) => v.map((e, i) => (i === v.length - 1 ? { ...e, ...(r.ok ? { antwort: r.text } : { fehler: r.meldung }) } : e)));
    setLaedt(false);
  }

  return (
    <section className="stapel" style={{ maxWidth: 760 }}>
      <h1>Frag die Unterlagen</h1>
      <p className="leise">Die App sucht die fünf passendsten Folien und lässt die KI daraus antworten – mit Seitenangaben zum Nachlesen.
        Der Verlauf wird nicht gespeichert.</p>
      {!kiBereit(ki) ? <KiAusHinweis was="Der Tutor" /> : (
        <>
          <div className="tutor-verlauf" aria-live="polite">
            {verlauf.map((e, i) => (
              <div key={i} className="stapel">
                <p className="tutor-frage">{e.frage}</p>
                {e.antwort !== undefined && <Antwort e={e} />}
                {e.fehler && <p className="fehler" role="alert">{e.fehler}</p>}
                {e.antwort === undefined && !e.fehler && <p className="leise" role="status">KI denkt nach …</p>}
              </div>
            ))}
          </div>
          <form className="stapel" onSubmit={(ev) => { ev.preventDefault(); void senden(); }}>
            <label className="beschriftung">Deine Frage
              <textarea rows={2} value={frage} onChange={(ev) => setFrage(ev.target.value)} placeholder="z. B. Wie lang ist der Ösophagus?"
                        onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); void senden(); } }} />
            </label>
            <div className="knopf-reihe">
              <button className="knopf primaer" type="submit" disabled={laedt || !frage.trim()}>Fragen</button>
              {verlauf.length > 0 && <button className="knopf" type="button" onClick={() => setVerlauf([])} disabled={laedt}>Neu beginnen</button>}
            </div>
            <div ref={ende} />
          </form>
        </>
      )}
    </section>
  );
}
