import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../../db/db';
import type { Karte } from '../../db/typen';
import {
  euro, KI_MODELLE, kiBereit, ladeKiEinstellungen, ladeVerbrauch, naechsterMonatserster, rufeKi, speichereKiEinstellungen, STANDARD_KI,
  type KiEinstellungen,
} from '../../domain/ki';
import { bewerteAntwort, erklaereKarte, type KiBewertung } from '../../domain/kifunktionen';
import { link } from '../../router';

export function useKi(): KiEinstellungen {
  return useLiveQuery(() => ladeKiEinstellungen(db), [], STANDARD_KI);
}

export function useKiVerbrauch(): number {
  return useLiveQuery(() => ladeVerbrauch(db, new Date()), [], 0);
}

/** Kommazahl-Feld (deutsch), speichert nur gültige Werte. */
function DezimalFeld({ label, wert, onWert, schritt = '0.01' }: { label: string; wert: number; onWert: (n: number) => void; schritt?: string }) {
  const [text, setText] = useState(String(wert).replace('.', ','));
  useEffect(() => setText(String(wert).replace('.', ',')), [wert]);
  return (
    <label className="beschriftung">{label}
      <input type="text" inputMode="decimal" value={text} data-schritt={schritt}
             onChange={(e) => {
               setText(e.target.value);
               const n = Number(e.target.value.replace(',', '.'));
               if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= 0) onWert(n);
             }} />
    </label>
  );
}

/** Einstellungen → KI (Bauauftrag §3.8). */
export function KiBereich() {
  const gespeichert = useKi();
  // Änderungen sofort anzeigen (die Datenbank meldet sich erst einen Moment später zurück)
  const [entwurf, setEntwurf] = useState<Partial<KiEinstellungen>>({});
  const e: KiEinstellungen = { ...gespeichert, ...entwurf };
  const verbrauch = useKiVerbrauch();
  const [schluessel, setSchluessel] = useState(e.schluessel);
  const [test, setTest] = useState<string | null>(null);
  useEffect(() => setSchluessel(gespeichert.schluessel), [gespeichert.schluessel]);
  const speichere = (teil: Partial<KiEinstellungen>) => {
    setEntwurf((x) => ({ ...x, ...teil }));
    void speichereKiEinstellungen(db, teil);
  };
  const anteil = e.deckelEuro > 0 ? Math.min(1, verbrauch / e.deckelEuro) : 1;
  const gesperrt = verbrauch >= e.deckelEuro;

  async function verbindungTesten() {
    setTest('Verbindung wird getestet …');
    const r = await rufeKi(db, { zweck: 'test', system: 'Antworte nur mit „OK“.', nachrichten: [{ role: 'user', content: 'Test' }] }, new Date());
    setTest(r.ok ? `Verbindung klappt (Kosten ${euro(r.euro)}).` : r.meldung);
  }

  return (
    <div className="stapel" data-testid="ki-bereich">
      <p className="leise">Alles funktioniert ohne KI. Eingeschaltet ruft die App die Anthropic-API auf (nur dann, nur diese Adresse)
        und schickt dabei Karten- und Folientext mit.</p>
      <label className="schalter">
        <input type="checkbox" checked={e.an} onChange={(ev) => speichere({ an: ev.target.checked })} />
        KI-Funktionen einschalten
      </label>
      <label className="beschriftung">API-Schlüssel (Anthropic)
        <input type="password" autoComplete="off" spellCheck={false} value={schluessel} placeholder="sk-ant-…"
               onChange={(ev) => setSchluessel(ev.target.value)} onBlur={() => speichere({ schluessel: schluessel.trim() })} />
      </label>
      <p className="hinweis">Der Schlüssel ist auf diesem Gerät gespeichert. Setze beim Anbieter zusätzlich ein Ausgabenlimit.</p>
      <label className="beschriftung">Modell
        <select value={e.modell} onChange={(ev) => speichere({ modell: ev.target.value })}>
          {KI_MODELLE.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <label className="beschriftung">Modell für den Tutor
        <select value={e.tutorModell} onChange={(ev) => speichere({ tutorModell: ev.target.value })}>
          {KI_MODELLE.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <DezimalFeld label="Monatsdeckel in Euro" wert={e.deckelEuro} onWert={(n) => speichere({ deckelEuro: n })} />
      <div className="stapel" data-testid="ki-verbrauch">
        <span>Verbrauch {monatName(new Date())}: <strong>{euro(verbrauch)}</strong> von {euro(e.deckelEuro)}</span>
        <div className="balken" role="meter" aria-label="KI-Verbrauch dieses Monats" aria-valuemin={0} aria-valuemax={e.deckelEuro} aria-valuenow={verbrauch}>
          <span style={{ width: `${anteil * 100}%`, background: gesperrt ? 'var(--gefahr)' : undefined }} />
        </div>
        {gesperrt && <p className="fehler" role="alert">Monatsdeckel erreicht – KI gesperrt bis {naechsterMonatserster(new Date()).toLocaleDateString('de-DE')}.</p>}
      </div>
      <button type="button" className="knopf" onClick={() => void verbindungTesten()} disabled={!kiBereit(e)}>Verbindung testen</button>
      {test && <p role="status" data-testid="ki-test">{test}</p>}

      <details className="feld">
        <summary>Preistabelle</summary>
        <DezimalFeld label="Umrechnung: Euro je US-Dollar" wert={e.usdZuEur} onWert={(n) => speichere({ usdZuEur: n })} />
        <table className="ki-preise">
          <thead><tr><th>Modell</th><th>Eingabe $ / 1 Mio.</th><th>Ausgabe $ / 1 Mio.</th><th>in Euro (Ein / Aus)</th></tr></thead>
          <tbody>
            {KI_MODELLE.map((m) => {
              const p = e.preise[m.id] ?? m;
              const setze = (teil: Partial<typeof p>) => speichere({ preise: { ...e.preise, [m.id]: { eingabeUsd: p.eingabeUsd, ausgabeUsd: p.ausgabeUsd, ...teil } } });
              return (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td><DezimalFeld label={`Eingabe ${m.name}`} wert={p.eingabeUsd} onWert={(n) => setze({ eingabeUsd: n })} /></td>
                  <td><DezimalFeld label={`Ausgabe ${m.name}`} wert={p.ausgabeUsd} onWert={(n) => setze({ ausgabeUsd: n })} /></td>
                  <td>{euro(p.eingabeUsd * e.usdZuEur)} / {euro(p.ausgabeUsd * e.usdZuEur)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button type="button" className="knopf" onClick={() => speichere({ preise: STANDARD_KI.preise, usdZuEur: STANDARD_KI.usdZuEur })}>Standardpreise wiederherstellen</button>
      </details>
    </div>
  );
}

function monatName(d: Date) {
  return d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
}

/** Text mit einfachen Absätzen (KI-Antworten). */
export function KiText({ text }: { text: string }) {
  return <div className="ki-text">{text.split(/\n{2,}/).map((a, i) => <p key={i} style={{ whiteSpace: 'pre-line' }}>{a.replace(/\*\*(.+?)\*\*/g, '$1')}</p>)}</div>;
}

/** „Erklär mir das“ an einer Karte. Unsichtbar, solange die KI aus ist. */
export function ErklaerKnopf({ karte }: { karte: Karte }) {
  const e = useKi();
  const [zustand, setZustand] = useState<{ text?: string; fehler?: string; laedt?: boolean } | null>(null);
  useEffect(() => setZustand(null), [karte.id]);
  if (!kiBereit(e)) return null;
  async function erklaeren() {
    setZustand({ laedt: true });
    const r = await erklaereKarte(db, karte, new Date());
    setZustand(r.ok ? { text: r.text } : { fehler: r.meldung });
  }
  return (
    <div className="stapel">
      {!zustand?.text && (
        <button type="button" className="knopf" onClick={() => void erklaeren()} disabled={zustand?.laedt}>
          {zustand?.laedt ? 'KI erklärt …' : 'Erklär mir das'}
        </button>
      )}
      {zustand?.fehler && <p className="fehler" role="alert">{zustand.fehler}</p>}
      {zustand?.text && (
        <div className="flaeche ki-antwort" data-testid="ki-erklaerung">
          <strong>Erklärung (KI)</strong>
          <KiText text={zustand.text} />
        </div>
      )}
    </div>
  );
}

const ERGEBNIS_TEXT: Record<KiBewertung['ergebnis'], string> = { richtig: 'richtig', teilweise: 'teilweise richtig', falsch: 'falsch' };

/** KI vergleicht eine eingetippte Antwort mit der Musterantwort (basic-Karten). */
export function AntwortBewerten({ karte, antwort, onErgebnis }: { karte: Karte; antwort: string; onErgebnis: (b: KiBewertung) => void }) {
  const e = useKi();
  const [zustand, setZustand] = useState<{ bewertung?: KiBewertung; fehler?: string; laedt?: boolean } | null>(null);
  useEffect(() => setZustand(null), [karte.id]);
  if (!kiBereit(e) || karte.typ !== 'basic' || !antwort.trim()) return null;
  async function bewerten() {
    setZustand({ laedt: true });
    const r = await bewerteAntwort(db, karte, antwort, new Date());
    if (r.ok) { setZustand({ bewertung: r.bewertung }); onErgebnis(r.bewertung); } else setZustand({ fehler: r.meldung });
  }
  return (
    <div className="stapel" data-testid="ki-bewertung">
      {!zustand?.bewertung && (
        <button type="button" className="knopf" onClick={() => void bewerten()} disabled={zustand?.laedt}>
          {zustand?.laedt ? 'KI bewertet …' : 'Antwort bewerten (KI)'}
        </button>
      )}
      {zustand?.fehler && <p className="fehler" role="alert">{zustand.fehler}</p>}
      {zustand?.bewertung && (
        <p className="flaeche ki-antwort" role="status">
          KI-Vorschlag: <strong>{ERGEBNIS_TEXT[zustand.bewertung.ergebnis]}</strong>
          {zustand.bewertung.begruendung && <> – {zustand.bewertung.begruendung}</>}
        </p>
      )}
    </div>
  );
}

/** Hinweis, wo man die KI einschaltet. */
export function KiAusHinweis({ was }: { was: string }) {
  return <p className="leise">{was} braucht die KI. Einschalten unter <a href={link('einstellungen')}>Einstellungen → KI</a>.</p>;
}
