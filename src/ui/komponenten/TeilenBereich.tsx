import { useEffect, useState } from 'react';
import { db, ladeEinstellungen } from '../../db/db';
import { TEILEN_HINWEIS, teileKarten, type TeilErgebnis } from '../../domain/teilen';
import { herunterladen } from '../dienste/herunterladen';

// Lerngruppe (Phase 3, M21): Karten als Kartenpaket teilen – zweistufig wie der Lernstand-Export
// (Safari verlangt für navigator.share eine frische Nutzeraktion; das Erzeugen davor ist asynchron).

function teilbar(d: TeilErgebnis['datei']): File | null {
  const datei = new File([d.bytes as BlobPart], d.dateiname, { type: d.mime });
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [datei] }) ? datei : null;
}

export function TeilenBereich({ karteIds, titelVorschlag, onSchliessen }: { karteIds: string[]; titelVorschlag: string; onSchliessen: () => void }) {
  const [titel, setTitel] = useState(titelVorschlag);
  const [autor, setAutor] = useState<string | null>(null);
  const [ergebnis, setErgebnis] = useState<TeilErgebnis | null>(null);
  const [fehler, setFehler] = useState('');
  const [arbeitet, setArbeitet] = useState(false);

  useEffect(() => { void ladeEinstellungen().then((e) => setAutor((a) => a ?? e.geraeteName)); }, []);
  useEffect(() => { setTitel(titelVorschlag); setErgebnis(null); }, [titelVorschlag, karteIds.length]);

  async function erzeugen() {
    setArbeitet(true);
    setFehler('');
    try {
      const r = await teileKarten(db, { karteIds, titel, autor: autor ?? '', jetzt: new Date() });
      if (!r) setFehler('Keine dieser Karten lässt sich teilen (verworfen oder unvollständig).');
      setErgebnis(r);
    } catch (e) {
      setFehler(`Paket konnte nicht erzeugt werden: ${(e as Error).message}`);
    } finally {
      setArbeitet(false);
    }
  }

  async function teilen(d: TeilErgebnis['datei']) {
    const f = teilbar(d);
    if (!f) return herunterladen(d);
    try {
      await navigator.share({ files: [f], title: d.dateiname });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setFehler('Teilen hat nicht geklappt – nutze „Als Datei speichern“.');
    }
  }

  return (
    <div className="flaeche stapel" data-testid="teilen-bereich">
      <h2 style={{ margin: 0 }}>Als Kartenpaket teilen</h2>
      <p className="hinweis" data-testid="teilen-hinweis">{TEILEN_HINWEIS}</p>
      <p className="leise">Das Paket enthält nur die Karten ({karteIds.length}) – keinen Lernstand, keine Schwächen-Markierungen,
        keine Aufnahmen und keine PDFs (nur Seitenangaben). Gleicher Titel = beim Empfänger wird dasselbe Paket aktualisiert.</p>
      <label className="beschriftung">Titel des Pakets
        <input type="text" value={titel} onChange={(e) => { setTitel(e.target.value); setErgebnis(null); }} maxLength={120} />
      </label>
      <label className="beschriftung">Autor (sehen die anderen in „Prüfen“)
        <input type="text" value={autor ?? ''} onChange={(e) => { setAutor(e.target.value); setErgebnis(null); }} maxLength={80} placeholder="z. B. dein Vorname" />
      </label>
      {!ergebnis ? (
        <div className="knopf-reihe">
          <button className="knopf primaer" disabled={arbeitet || !titel.trim()} onClick={() => void erzeugen()}>Paket erzeugen</button>
          <button className="knopf" onClick={onSchliessen}>Abbrechen</button>
        </div>
      ) : (
        <div className="stapel" data-testid="teilen-bereit">
          <div>Bereit: <strong>{ergebnis.datei.dateiname}</strong> · {ergebnis.karten} Karten
            {ergebnis.ausgelassen > 0 && <span className="leise"> · {ergebnis.ausgelassen} ausgelassen (unvollständig, z. B. Frage ohne Antwort)</span>}</div>
          <div className="knopf-reihe">
            {teilbar(ergebnis.datei) && <button className="knopf primaer" onClick={() => void teilen(ergebnis.datei)}>Teilen (z. B. AirDrop)</button>}
            <button className="knopf" onClick={() => herunterladen(ergebnis.datei)}>Als Datei speichern</button>
            <button className="knopf" onClick={onSchliessen}>Fertig</button>
          </div>
        </div>
      )}
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
    </div>
  );
}
