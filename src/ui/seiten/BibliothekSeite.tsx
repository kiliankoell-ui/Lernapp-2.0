import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type DragEvent } from 'react';
import { db } from '../../db/db';
import { importierePdf } from '../../domain/dokumente';
import { importiereKartenpaket, type ImportErgebnis } from '../../domain/kartenpaket';
import { zaehleSeiten } from '../../pdf/pdf';
import { link } from '../../router';
import { useBreit } from '../hooks';
import { PdfZuordnen } from '../komponenten/PdfZuordnen';

type Meldung = { art: 'ok' | 'fehler'; titel: string; zeilen: string[] };

function paketMeldung(r: ImportErgebnis, datei: string): Meldung {
  if (!r.ok) return { art: 'fehler', titel: `„${datei}“ wurde nicht importiert.`, zeilen: r.fehler };
  return {
    art: 'ok',
    titel: `„${r.paketTitel}“ importiert.`,
    zeilen: [`${r.neu} neu · ${r.aktualisiert} aktualisiert · ${r.uebersprungen} übersprungen`,
      r.neu + r.aktualisiert > 0 ? 'Die Karten warten jetzt in „Prüfen“ auf deine Durchsicht.' : ''].filter(Boolean),
  };
}

export function BibliothekSeite() {
  const dokumente = useLiveQuery(() => db.dokumente.orderBy('dateiname').toArray(), [], []);
  const pakete = useLiveQuery(() => db.pakete.toArray(), [], []);
  const [meldungen, setMeldungen] = useState<Meldung[]>([]);
  const [ziehen, setZiehen] = useState(false);
  const paketEingabe = useRef<HTMLInputElement>(null);
  const pdfEingabe = useRef<HTMLInputElement>(null);
  const breit = useBreit();

  async function verarbeite(dateien: File[]) {
    const neu: Meldung[] = [];
    for (const f of dateien) {
      if (/\.json$/i.test(f.name) || f.type === 'application/json') {
        neu.push(paketMeldung(await importiereKartenpaket(await f.text(), db), f.name));
      } else if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        try {
          const r = await importierePdf(db, f, f.name, zaehleSeiten);
          neu.push({ art: 'ok', titel: `„${f.name}“ ${r.status === 'vorhanden' ? 'ist schon vorhanden' : r.status === 'ersetzt' ? 'ersetzt' : 'importiert'}.`,
            zeilen: [`${r.dokument.seiten} Seiten`] });
        } catch (e) {
          neu.push({ art: 'fehler', titel: `„${f.name}“ wurde nicht importiert.`, zeilen: [(e as Error).message] });
        }
      } else {
        neu.push({ art: 'fehler', titel: `„${f.name}“ wurde nicht importiert.`, zeilen: ['Nur Kartenpakete (.json) und PDFs werden unterstützt.'] });
      }
    }
    setMeldungen((alt) => [...neu.reverse(), ...alt].slice(0, 6));
  }

  function beiDrop(e: DragEvent) {
    e.preventDefault();
    setZiehen(false);
    void verarbeite([...e.dataTransfer.files]);
  }

  return (
    <section className="stapel">
      <h1>Bibliothek</h1>

      <div className="knopf-reihe">
        <button className="knopf primaer" onClick={() => paketEingabe.current?.click()}>Kartenpaket importieren</button>
        <button className="knopf" onClick={() => pdfEingabe.current?.click()}>PDF importieren</button>
      </div>
      <input ref={paketEingabe} type="file" accept=".json,application/json" hidden aria-label="Kartenpaket-Datei wählen"
             onChange={(e) => { void verarbeite([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <input ref={pdfEingabe} type="file" accept=".pdf,application/pdf" multiple hidden aria-label="PDF-Datei wählen"
             onChange={(e) => { void verarbeite([...(e.target.files ?? [])]); e.target.value = ''; }} />

      {breit && (
        <div className={'ablage' + (ziehen ? ' aktiv' : '')} data-testid="ablage"
             onDragOver={(e) => { e.preventDefault(); setZiehen(true); }} onDragLeave={() => setZiehen(false)} onDrop={beiDrop}>
          PDFs oder Kartenpakete hierher ziehen
        </div>
      )}

      {meldungen.map((m, i) => (
        <div key={i} className={m.art === 'fehler' ? 'hinweis' : 'flaeche'} role={m.art === 'fehler' ? 'alert' : 'status'}>
          <strong className={m.art === 'fehler' ? 'fehler' : 'erfolg'}>{m.titel}</strong>
          {m.zeilen.length > 0 && <ul>{m.zeilen.map((z, j) => <li key={j}>{z}</li>)}</ul>}
        </div>
      ))}

      <h2>Kartenpakete</h2>
      {pakete.length === 0 ? <p className="leise">Noch kein Kartenpaket importiert.</p> : (
        <ul className="liste">
          {pakete.map((p) => {
            const dok = dokumente.find((d) => d.dateiname === p.dokumentDateiname);
            return (
              <li key={p.id} className="stapel">
                <div><strong>{p.titel}</strong> <span className="leise">· erstellt {p.erstellt}</span></div>
                {dok
                  ? <div>Unterlage: <a href={link('dokument', dok.id)}>{dok.titel}</a> <span className="leise">({dok.seiten} Seiten)</span></div>
                  : <div className="stapel"><div>Unterlage: {p.dokumentDateiname} <span className="leise">(PDF nicht importiert)</span></div>
                      <PdfZuordnen dateiname={p.dokumentDateiname} /></div>}
              </li>
            );
          })}
        </ul>
      )}

      <h2>Dokumente</h2>
      {dokumente.length === 0 ? <p className="leise">Noch kein PDF importiert.</p> : (
        <ul className="liste">
          {dokumente.map((d) => (
            <li key={d.id}>
              <a href={link('dokument', d.id)}><strong>{d.titel}</strong></a>
              <span className="leise"> · {d.seiten} Seiten · {d.dateiname}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
