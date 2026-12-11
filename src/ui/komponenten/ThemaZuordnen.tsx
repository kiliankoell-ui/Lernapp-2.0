import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import { aktiveModule, dokumentThemaId, legeModulAn, legeThemaAn, legeThemenZusammen, ordneDokumentZu, sichtbareThemen } from '../../domain/module';
import { setzeDokumentSchwerpunkte } from '../../domain/schwerpunktzuordnung';
import { SpWahl } from './SpWahl';

// Module und Themen (2026-12-11): Nach dem PDF-Import (oder später aus der Bibliothek) fragt die App, in welches Modul
// und Thema das PDF gehört. „Eigenes Thema“ = wie bisher ein Lernpfad je PDF.

const NEU = '__neu';
const EIGEN = '__eigen';

export interface ZuordnenAuftrag { ids: string[]; namen: string[]; sp: number[] }

export function ThemaZuordnen({ auftrag, onFertig }: { auftrag: ZuordnenAuftrag; onFertig: () => void }) {
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), [], []);
  const module = useLiveQuery(() => db.module.toArray(), [], []);
  // Vorbelegung: Modul/Thema, dem das (erste) PDF schon zugeordnet ist
  const vorher = useLiveQuery(async () => {
    const dok = await db.dokumente.get(auftrag.ids[0]!);
    return dok?.lernpfadId ? (await db.lernpfade.get(dok.lernpfadId)) ?? null : null;
  }, [auftrag.ids[0]]);
  const [modulWahl, setModulWahl] = useState<string | null>(null);
  const [themaWahl, setThemaWahl] = useState<string | null>(null);
  const [modulTitel, setModulTitel] = useState('');
  const [themaTitel, setThemaTitel] = useState(auftrag.namen.length === 1 ? auftrag.namen[0]! : '');
  const [sp, setSp] = useState(auftrag.sp);
  const [fehler, setFehler] = useState('');
  if (vorher === undefined) return null;

  const aktiv = aktiveModule(module);
  const modul = modulWahl ?? (vorher?.modulId && aktiv.some((m) => m.id === vorher.modulId) ? vorher.modulId : '');
  const themen = modul === NEU ? [] : sichtbareThemen(lernpfade)
    .filter((lp) => (modul ? lp.modulId === modul : !lp.modulId || !aktiv.some((m) => m.id === lp.modulId)))
    // der automatische Lernpfad eines dieser PDFs ist kein Ziel (das wäre „eigenes Thema“)
    .filter((lp) => !auftrag.ids.some((id) => lp.id === `regel/${id}`))
    .sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  const vorThema = vorher && themen.some((t) => t.id === vorher.id) ? vorher.id : null;
  const thema = themaWahl ?? vorThema ?? (modul ? NEU : EIGEN);
  const eins = auftrag.namen.length === 1;

  async function speichern() {
    const jetzt = new Date();
    if (modul === NEU && !modulTitel.trim()) { setFehler('Bitte einen Namen für das neue Modul eingeben.'); return; }
    if (thema === NEU && !themaTitel.trim()) { setFehler('Bitte einen Namen für das neue Thema eingeben.'); return; }
    let modulId: string | undefined = modul || undefined;
    if (modul === NEU) modulId = (await legeModulAn(db, modulTitel, jetzt)).id;
    let themaId: string | undefined;
    if (thema === NEU) themaId = (await legeThemaAn(db, themaTitel, modulId, jetzt)).id;
    else if (thema !== EIGEN) themaId = thema;

    for (const id of auftrag.ids) {
      const dok = await db.dokumente.get(id);
      if (!dok) continue;
      const alt = dokumentThemaId(dok);
      if (themaId) {
        await ordneDokumentZu(db, id, themaId);
        // Karten aus dem bisherigen eigenen Lernpfad dieses PDFs ziehen mit um
        if (alt === `regel/${id}` && alt !== themaId && await db.lernpfade.get(alt)) await legeThemenZusammen(db, alt, themaId, jetzt);
      } else if (dok.lernpfadId) {
        await db.dokumente.update(id, { lernpfadId: undefined });
      }
      // eigenes Thema in einem Modul: den automatischen Lernpfad dem Modul zuordnen
      if (!themaId && modulId) {
        const lp = await db.lernpfade.get(`regel/${id}`);
        if (lp && lp.modulId !== modulId) await db.lernpfade.put({ ...lp, modulId, geaendertAm: jetzt.toISOString() });
      }
      if (sp.length || (dok.schwerpunkte?.length ?? 0) > 0) await setzeDokumentSchwerpunkte(db, id, sp, jetzt);
    }
    if (!themaId && modulId) {
      // PDFs ohne bisherigen Lernpfad: Modul merken, bis die ersten Karten vorgeschlagen werden
      for (const id of auftrag.ids) {
        if (!(await db.lernpfade.get(`regel/${id}`))) {
          const dok = await db.dokumente.get(id);
          if (dok) await db.lernpfade.put({ id: `regel/${id}`, titel: dok.titel, schwerpunkte: [...(dok.schwerpunkte ?? [])], stationen: [], modulId, geaendertAm: jetzt.toISOString() });
        }
      }
    }
    onFertig();
  }

  return (
    <div className="flaeche stapel" data-testid="sp-zuordnen">
      <strong>Wohin gehört {eins ? `„${auftrag.namen[0]}“` : `diese ${auftrag.namen.length} PDFs`}?</strong>
      <p className="leise" style={{ margin: 0 }}>Mehrere PDFs eines Themas landen im selben Thema; aus ihren Abschnitten werden die Stationen.</p>
      <label className="beschriftung">Modul
        <select value={modul} onChange={(e) => { setModulWahl(e.target.value); setThemaWahl(null); setFehler(''); }}>
          <option value="">Ohne Modul</option>
          {aktiv.map((m) => <option key={m.id} value={m.id}>{m.titel}</option>)}
          <option value={NEU}>Neues Modul …</option>
        </select>
      </label>
      {modul === NEU && (
        <label className="beschriftung">Name des neuen Moduls
          <input type="text" value={modulTitel} onChange={(e) => setModulTitel(e.target.value)} placeholder="z. B. Modul 4 – Verdauung" />
        </label>
      )}
      <label className="beschriftung">Thema
        <select value={thema} onChange={(e) => { setThemaWahl(e.target.value); setFehler(''); }}>
          <option value={EIGEN}>{eins ? 'Eigenes Thema für dieses PDF' : 'Je PDF ein eigenes Thema'}</option>
          {themen.map((t) => <option key={t.id} value={t.id}>{t.titel}</option>)}
          <option value={NEU}>Neues Thema …</option>
        </select>
      </label>
      {thema === NEU && (
        <label className="beschriftung">Name des neuen Themas
          <input type="text" value={themaTitel} onChange={(e) => setThemaTitel(e.target.value)} placeholder="z. B. Magen" />
        </label>
      )}
      <SpWahl wert={sp} onAendern={setSp} legende="Kompetenzschwerpunkt (optional)" />
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
      <div className="knopf-reihe">
        <button className="knopf primaer" onClick={() => void speichern()}>Zuordnung speichern</button>
        <button className="knopf" onClick={onFertig}>Überspringen</button>
      </div>
    </div>
  );
}
