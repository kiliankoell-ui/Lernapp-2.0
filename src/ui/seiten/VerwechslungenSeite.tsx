import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../../db/db';
import { begriffeAus, fehlerJeKarte, findeVerwechslungen, legeVerwechslungsKartenAn, type VerwechslungsPaar } from '../../domain/verwechslung';
import { link } from '../../router';

// Verwechslungsgefahr (2026-12-10): ähnliche Begriffe aus Glossar und kurzen Antworten, als Gegenüberstellung lernen.
export function VerwechslungenSeite() {
  const glossar = useLiveQuery(() => db.glossar.toArray(), []);
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const ereignisse = useLiveQuery(() => db.lernereignisse.toArray(), []);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [alleZeigen, setAlleZeigen] = useState(false);

  const paare = useMemo(() => (glossar && karten && ereignisse
    ? findeVerwechslungen(begriffeAus(glossar, karten), fehlerJeKarte(ereignisse)) : null), [glossar, karten, ereignisse]);
  if (!paare || !karten) return <section><h1>Verwechslungsgefahr</h1></section>;

  const vorhanden = new Set(karten.map((k) => k.id));
  const offen = paare.filter((p) => !vorhanden.has(p.id));
  const sichtbar = alleZeigen ? paare : paare.slice(0, 50);

  async function anlegen(liste: VerwechslungsPaar[]) {
    const r = await legeVerwechslungsKartenAn(db, liste, new Date());
    setMeldung(r.neu === 1 ? '1 Gegenüberstellung wartet jetzt in „Prüfen“.' : `${r.neu} Gegenüberstellungen warten jetzt in „Prüfen“.`);
  }

  return (
    <section className="stapel">
      <h1>Verwechslungsgefahr</h1>
      <p className="leise" style={{ margin: 0 }}>
        Begriffe, die fast gleich aussehen (z. B. Ileum und Ilium) oder sich nur in einem Wort unterscheiden. Oben stehen Paare, bei
        denen du schon „Nochmal“ gewählt hast. Eine Gegenüberstellung fragt beide Begriffe zusammen ab – so lernst du den Unterschied.
      </p>
      {meldung && <p className="hinweis" role="status" data-testid="verwechslung-meldung">{meldung} <a href={link('pruefen')}>Zu „Prüfen“ →</a></p>}
      {paare.length === 0 ? (
        <p className="flaeche" data-testid="keine-verwechslungen">
          Noch keine ähnlichen Begriffe gefunden. Sie kommen aus dem <a href={link('glossar')}>Glossar</a> und aus Karten mit kurzer Antwort.
        </p>
      ) : (
        <>
          {offen.length > 1 && <button className="knopf primaer" onClick={() => void anlegen(offen)}>Alle als Gegenüberstellung anlegen ({offen.length})</button>}
          <ul className="liste gruppiert" data-testid="verwechslungen">
            {sichtbar.map((p) => (
              <li key={p.id} className="knopf-reihe" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <strong>{p.a.antwort}</strong> <span aria-hidden="true">↔</span><span className="sr-only"> oder </span> <strong>{p.b.antwort}</strong>
                  <div className="leise klein">{p.a.frage} · {p.b.frage}</div>
                  <div className="leise klein">{p.grund}{p.fehler > 0 ? ` · ${p.fehler}× „Nochmal“` : ''}</div>
                </div>
                {vorhanden.has(p.id)
                  ? <span className="leise">✓ angelegt</span>
                  : <button className="knopf" onClick={() => void anlegen([p])} aria-label={`Anlegen: ${p.a.antwort} und ${p.b.antwort}`}>Anlegen</button>}
              </li>
            ))}
          </ul>
          {!alleZeigen && paare.length > sichtbar.length && <button className="knopf" onClick={() => setAlleZeigen(true)}>Alle {paare.length} anzeigen</button>}
        </>
      )}
    </section>
  );
}
