import { useRef, useState } from 'react';
import { db } from '../../db/db';
import { herunterladen } from '../dienste/herunterladen';
import { exportiereLernstand, importiereLernstand, type ExportDatei, type LernstandImport } from '../../domain/lernstand';
import { ACCEPT_LERNSTAND } from '../dateitypen';


function teilbar(d: ExportDatei): File | null {
  const datei = new File([d.bytes as BlobPart], d.dateiname, { type: d.mime });
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [datei] }) ? datei : null;
}

export function LernstandBereich() {
  const [mitPdfs, setMitPdfs] = useState(false);
  const [datei, setDatei] = useState<ExportDatei | null>(null);
  const [arbeitet, setArbeitet] = useState(false);
  const [ergebnis, setErgebnis] = useState<LernstandImport | null>(null);
  const [teilenFehler, setTeilenFehler] = useState('');
  const eingabe = useRef<HTMLInputElement>(null);

  async function vorbereiten() {
    setArbeitet(true);
    setTeilenFehler('');
    try {
      setDatei(await exportiereLernstand(db, { mitPdfs }));
    } catch (e) {
      setTeilenFehler(`Export fehlgeschlagen: ${(e as Error).message}`);
    } finally {
      setArbeitet(false);
    }
  }

  async function teilen(d: ExportDatei) {
    const f = teilbar(d);
    if (!f) return herunterladen(d);
    try {
      await navigator.share({ files: [f], title: d.dateiname });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setTeilenFehler('Teilen hat nicht geklappt – nutze „Als Datei speichern“.');
    }
  }

  async function importieren(f: File | undefined) {
    if (!f) return;
    setArbeitet(true);
    try {
      setErgebnis(await importiereLernstand(db, new Uint8Array(await f.arrayBuffer())));
    } catch (e) {
      setErgebnis({ ok: false, fehler: [`Unerwarteter Fehler: ${(e as Error).message}`] });
    } finally {
      setArbeitet(false);
    }
  }

  return (
    <div className="stapel">
      <p className="leise">So überträgst du deinen Fortschritt auf ein anderes Gerät: hier exportieren, dort importieren.
        Zweimal importieren schadet nicht – nichts wird doppelt.</p>
      <label className="schalter">
        <input type="checkbox" checked={mitPdfs} onChange={(e) => { setMitPdfs(e.target.checked); setDatei(null); }} />
        PDFs mit einpacken (Datei wird groß, als ZIP)
      </label>
      {!datei ? (
        <>
          <button className="knopf primaer" disabled={arbeitet} onClick={() => void vorbereiten()}>Lernstand exportieren</button>
          {teilenFehler && <p className="fehler" role="alert">{teilenFehler}</p>}
        </>
      ) : (
        <div className="flaeche stapel" data-testid="export-bereit">
          <div>Bereit: <strong>{datei.dateiname}</strong></div>
          <div className="knopf-reihe">
            {teilbar(datei) && <button className="knopf primaer" onClick={() => void teilen(datei)}>Teilen (z. B. AirDrop)</button>}
            <button className="knopf" onClick={() => herunterladen(datei)}>Als Datei speichern</button>
          </div>
          {teilenFehler && <p className="fehler">{teilenFehler}</p>}
        </div>
      )}

      <button className="knopf" disabled={arbeitet} onClick={() => eingabe.current?.click()}>Lernstand importieren</button>
      <input ref={eingabe} type="file" accept={ACCEPT_LERNSTAND} hidden aria-label="Lernstand-Datei wählen"
             onChange={(e) => { void importieren(e.target.files?.[0]); e.target.value = ''; }} />
      {ergebnis && (ergebnis.ok ? (
        <div className="flaeche" role="status" data-testid="import-ergebnis">
          <strong className="erfolg">Lernstand{ergebnis.geraet ? ` von „${ergebnis.geraet}“` : ''} übernommen.</strong>
          {ergebnis.warnung && <p className="hinweis" data-testid="import-warnung">{ergebnis.warnung}</p>}
          {ergebnis.arten.length === 0 ? <p className="leise">Die Datei war leer.</p> : (
            <table className="tabelle" data-testid="import-zusammenfassung">
              <thead><tr><th scope="col">Art</th><th scope="col">neu</th><th scope="col">aktualisiert</th><th scope="col">unverändert</th></tr></thead>
              <tbody>
                {ergebnis.arten.map((a) => (
                  <tr key={a.art}><th scope="row">{a.art}</th><td>{a.neu}</td><td>{a.aktualisiert}</td><td>{a.unveraendert}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="hinweis" role="alert">
          <strong className="fehler">Der Lernstand wurde nicht importiert.</strong>
          <ul>{ergebnis.fehler.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}
