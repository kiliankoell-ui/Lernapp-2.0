import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type DragEvent } from 'react';
import { db } from '../../db/db';
import { importierePdfMitText } from '../dienste/pdfImport';
import { importiereKartenpaket, type ImportErgebnis } from '../../domain/kartenpaket';
import { kartenpaketText } from '../../domain/teilen';
import { link, useRoute } from '../../router';
import { schwerpunkt } from '../../domain/schwerpunkte';
import { spText } from '../komponenten/SpWahl';
import { ThemaZuordnen } from '../komponenten/ThemaZuordnen';
import { dokumentThemaId } from '../../domain/module';
import { themaLink } from './LernpfadSeite';
import { useBreit } from '../hooks';
import { PdfZuordnen } from '../komponenten/PdfZuordnen';
import { BeispielKnopf } from '../komponenten/BeispielKnopf';
import { BEISPIEL_PAKET_IDS, entferneBeispiel } from '../dienste/beispiel';
import { entfernePaket, paketUmfang } from '../../domain/paketentfernen';
import { ACCEPT_KARTENPAKET, ACCEPT_PDF } from '../dateitypen';
import { istWissenspaket, ladeWissenspaket, merkeWissenEntfernt, WISSENSPAKETE } from '../dienste/wissen';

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
  // Module und Themen: Thema (und Modul) je PDF für die Dokumentliste
  const themen = useLiveQuery(async () => {
    const [lps, mods] = await Promise.all([db.lernpfade.toArray(), db.module.toArray()]);
    const modName = new Map(mods.filter((m) => !m.geloescht).map((m) => [m.id, m.titel]));
    return new Map(lps.filter((lp) => !lp.zusammengelegtIn).map((lp) => [lp.id, { id: lp.id, titel: lp.titel, modul: lp.modulId ? modName.get(lp.modulId) : undefined }]));
  }, [], new Map<string, { id: string; titel: string; modul?: string }>());
  const [meldungen, setMeldungen] = useState<Meldung[]>([]);
  const [ziehen, setZiehen] = useState(false);
  // Fortschritt beim Einlesen (große PDFs brauchen am iPhone einige Sekunden je Datei)
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const paketEingabe = useRef<HTMLInputElement>(null);
  const pdfEingabe = useRef<HTMLInputElement>(null);
  const breit = useBreit();
  const eigenePakete = pakete.filter((p) => !istWissenspaket(p.id));
  // erst nach dem Laden der Paketliste entscheiden (sonst blitzt der Block kurz auf)
  const paketIds = useLiveQuery(() => db.pakete.toCollection().primaryKeys(), []);
  const fehlendeWissen = paketIds ? WISSENSPAKETE.filter((w) => !paketIds.includes(w.id)) : [];
  // Kompetenzschwerpunkte für frisch importierte PDFs (Phase 3, M18); „PDF zuordnen“ aus „Ausbildung“ wählt den SP vor
  const spVorwahl = Number(useRoute().query.get('sp'));
  const vorwahl = schwerpunkt(spVorwahl) ? [spVorwahl] : [];
  const [spOffen, setSpOffen] = useState<{ ids: string[]; namen: string[]; sp: number[] } | null>(null);

  async function entferne(id: string, titel: string) {
    const u = await paketUmfang(db, id);
    const verlauf = u.ereignisse ? ` und ${u.ereignisse} Bewertungen aus deinem Lernverlauf` : '';
    if (!confirm(`„${titel}“ mit ${u.karten} Karten${verlauf} von diesem Gerät entfernen?`)) return;
    await entfernePaket(db, id);
    await merkeWissenEntfernt(id); // eingebautes Wissenspaket nicht beim nächsten Start zurückholen
  }

  async function wissenLaden(id: string) {
    try {
      const n = await ladeWissenspaket(id);
      setMeldungen([{ art: 'ok', titel: 'Wissenspaket geladen.', zeilen: [`${n} Karten warten jetzt in „Prüfen“ auf deine Durchsicht.`] }]);
    } catch (e) {
      setMeldungen([{ art: 'fehler', titel: 'Wissenspaket konnte nicht geladen werden.', zeilen: [(e as Error).message] }]);
    }
  }

  async function beispielWeg() {
    if (!confirm('Alle Beispielkarten, ihren Lernverlauf und das Beispiel-PDF von diesem Gerät entfernen?')) return;
    await entferneBeispiel();
  }

  async function verarbeite(dateien: File[]) {
    const neu: Meldung[] = [];
    const pdfs: { id: string; name: string }[] = [];
    for (const [nr, f] of dateien.entries()) {
      setLaeuft(dateien.length > 1 ? `Datei ${nr + 1} von ${dateien.length} wird eingelesen: ${f.name}` : `„${f.name}“ wird eingelesen …`);
      if (/\.(json|zip)$/i.test(f.name) || f.type === 'application/json' || /zip/.test(f.type)) {
        const t = kartenpaketText(new Uint8Array(await f.arrayBuffer()));
        neu.push(t.ok ? paketMeldung(await importiereKartenpaket(t.text, db), f.name)
          : { art: 'fehler', titel: `„${f.name}“ wurde nicht importiert.`, zeilen: [t.fehler] });
      } else if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        try {
          const r = await importierePdfMitText(f, f.name);
          neu.push({ art: 'ok', titel: `„${f.name}“ ${r.status === 'vorhanden' ? 'ist schon vorhanden' : r.status === 'ersetzt' ? 'ersetzt' : 'importiert'}.`,
            zeilen: [`${r.dokument.seiten} Seiten`] });
          pdfs.push({ id: r.dokument.id, name: r.dokument.titel });
        } catch (e) {
          neu.push({ art: 'fehler', titel: `„${f.name}“ wurde nicht importiert.`, zeilen: [(e as Error).message] });
        }
      } else {
        neu.push({ art: 'fehler', titel: `„${f.name}“ wurde nicht importiert.`, zeilen: ['Nur Kartenpakete (.json, .zip) und PDFs werden unterstützt.'] });
      }
    }
    setLaeuft(null);
    setMeldungen((alt) => [...neu.reverse(), ...alt].slice(0, 6));
    if (pdfs.length) {
      const bisher = pdfs.length === 1 ? (await db.dokumente.get(pdfs[0]!.id))?.schwerpunkte : undefined;
      setSpOffen({ ids: pdfs.map((p) => p.id), namen: pdfs.map((p) => p.name), sp: vorwahl.length ? vorwahl : bisher ?? [] });
    }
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
        <button className="knopf primaer" disabled={!!laeuft} onClick={() => paketEingabe.current?.click()}>Kartenpaket importieren</button>
        <button className="knopf" disabled={!!laeuft} onClick={() => pdfEingabe.current?.click()}>PDF importieren</button>
      </div>
      {laeuft && <p className="hinweis" role="status" data-testid="import-laeuft"><span className="drehen" aria-hidden="true" /> {laeuft}</p>}
      <input ref={paketEingabe} type="file" accept={ACCEPT_KARTENPAKET} hidden aria-label="Kartenpaket-Datei wählen"
             onChange={(e) => { void verarbeite([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <input ref={pdfEingabe} type="file" accept={ACCEPT_PDF} multiple hidden aria-label="PDF-Datei wählen"
             onChange={(e) => { void verarbeite([...(e.target.files ?? [])]); e.target.value = ''; }} />

      {breit && (
        <div className={'ablage' + (ziehen ? ' aktiv' : '')} data-testid="ablage"
             onDragOver={(e) => { e.preventDefault(); setZiehen(true); }} onDragLeave={() => setZiehen(false)} onDrop={beiDrop}>
          PDFs oder Kartenpakete hierher ziehen
        </div>
      )}

      {vorwahl.length > 0 && !spOffen && (
        <p className="hinweis" data-testid="sp-vorwahl">Importiere ein PDF – es wird {spText(vorwahl)} „{schwerpunkt(vorwahl[0]!)!.kurztitel}“ zugeordnet.</p>
      )}

      {spOffen && <ThemaZuordnen key={spOffen.ids.join()} auftrag={spOffen} onFertig={() => setSpOffen(null)} />}

      {meldungen.map((m, i) => (
        <div key={i} className={m.art === 'fehler' ? 'hinweis' : 'flaeche'} role={m.art === 'fehler' ? 'alert' : 'status'}>
          <strong className={m.art === 'fehler' ? 'fehler' : 'erfolg'}>{m.titel}</strong>
          {m.zeilen.length > 0 && <ul>{m.zeilen.map((z, j) => <li key={j}>{z}</li>)}</ul>}
        </div>
      ))}

      <h2>Kartenpakete</h2>
      {fehlendeWissen.length > 0 && (
        <div className="flaeche stapel" data-testid="wissen-laden">
          <p style={{ margin: 0 }}>Eingebautes Wissen mit Hintergrund, Wortherkunft und Quellen – selbst geschrieben, nicht aus deinen Unterlagen:</p>
          {fehlendeWissen.map((w) => (
            <div key={w.id} className="stapel" style={{ gap: '0.3rem' }}>
              <div><strong>{w.titel}</strong> <span className="leise">· {w.text}</span></div>
              <div><button type="button" className="knopf" onClick={() => void wissenLaden(w.id)}>Laden</button></div>
            </div>
          ))}
        </div>
      )}
      {eigenePakete.length === 0 && (
        <div className="stapel" style={{ gap: '0.5rem' }}>
          <p className="leise" style={{ margin: 0 }}>Noch kein eigenes Kartenpaket importiert. Zum Kennenlernen gibt es erfundene Beispielkarten samt PDF.</p>
          <BeispielKnopf />
        </div>
      )}
      {pakete.length > 0 && (
        <>
        {pakete.some((p) => BEISPIEL_PAKET_IDS.includes(p.id)) && (
          <div className="flaeche stapel">
            <p>Die Beispielkarten sind erfunden und nur zum Ausprobieren da.</p>
            <div><button type="button" className="knopf" onClick={() => void beispielWeg()}>Beispiel entfernen</button></div>
          </div>
        )}
        <ul className="liste gruppiert">
          {pakete.map((p) => {
            const dok = dokumente.find((d) => d.dateiname === p.dokumentDateiname);
            return (
              <li key={p.id} className="stapel">
                <div><strong>{p.titel}</strong> <span className="leise">· {istWissenspaket(p.id) ? 'eingebaut, mit Quellen' : `erstellt ${p.erstellt}${p.autor ? ` · von ${p.autor}` : ''}`}</span></div>
                {!p.dokumentDateiname ? null : dok
                  ? <div>Unterlage: <a href={link('dokument', dok.id)}>{dok.titel}</a> <span className="leise">({dok.seiten} Seiten)</span></div>
                  : <div className="stapel"><div>Unterlage: {p.dokumentDateiname} <span className="leise">(PDF nicht importiert)</span></div>
                      <PdfZuordnen dateiname={p.dokumentDateiname} /></div>}
                {!BEISPIEL_PAKET_IDS.includes(p.id) && (
                  <div><button type="button" className="knopf" onClick={() => void entferne(p.id, p.titel)}>Entfernen</button></div>
                )}
              </li>
            );
          })}
        </ul>
        </>
      )}

      <h2>Dokumente</h2>
      {dokumente.length === 0 ? <p className="leise">Noch kein PDF importiert.</p> : (
        <ul className="liste gruppiert">
          {dokumente.map((d) => {
            const thema = themen.get(dokumentThemaId(d));
            return (
              <li key={d.id} className="stapel" style={{ gap: '0.35rem' }}>
                <div>
                  <a href={link('dokument', d.id)}><strong>{d.titel}</strong></a>
                  <span className="leise"> · {d.seiten} Seiten · {d.dateiname}{d.schwerpunkte?.length ? ` · ${spText(d.schwerpunkte)}` : ''}</span>
                </div>
                <div className="knopf-reihe" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="leise" data-testid="pdf-thema">{thema ? <>Thema: <a href={themaLink(thema.id)}>{thema.titel}</a>{thema.modul ? ` · ${thema.modul}` : ''}</> : 'Noch keinem Thema zugeordnet'}</span>
                  <button className="knopf" aria-label={`Thema zuordnen: ${d.titel}`}
                          onClick={() => { setSpOffen({ ids: [d.id], namen: [d.titel], sp: d.schwerpunkte ?? [] }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Zuordnen</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
