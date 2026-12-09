import type { LernDb } from '../db/db';
import { istSpNummer, mitSchwerpunkten } from './schwerpunkte';

// SP-Zuordnung speichern (Phase 3, M18). Jede Änderung setzt `geaendertAm`, damit der Abgleich die jüngere übernimmt.

const sauber = (sp: readonly number[]) => [...new Set(sp)].filter(istSpNummer).sort((a, b) => a - b);

/** Lernpfad-ID, unter der Regel- und KI-Vorschläge eines Dokuments landen */
export const dokumentLernpfadId = (dokumentId: string) => `regel/${dokumentId}`;

export async function setzeLernpfadSchwerpunkte(d: LernDb, lernpfadId: string, sp: readonly number[], jetzt: Date): Promise<void> {
  const lp = await d.lernpfade.get(lernpfadId);
  if (!lp) return;
  await d.lernpfade.put({ ...lp, schwerpunkte: mitSchwerpunkten(lp.schwerpunkte, sp), geaendertAm: jetzt.toISOString() });
}

/** `sp = undefined`: Station folgt wieder dem Lernpfad */
export async function setzeStationsSchwerpunkte(d: LernDb, lernpfadId: string, stationId: string, sp: readonly number[] | undefined, jetzt: Date): Promise<void> {
  const lp = await d.lernpfade.get(lernpfadId);
  if (!lp) return;
  const stationen = lp.stationen.map((st) => {
    if (st.id !== stationId) return st;
    const { schwerpunkte: _alt, ...rest } = st;
    return sp ? { ...rest, schwerpunkte: sauber(sp) } : rest;
  });
  await d.lernpfade.put({ ...lp, stationen, geaendertAm: jetzt.toISOString() });
}

/** SP eines Dokuments (beim PDF-Import gewählt); der Lernpfad des Dokuments übernimmt sie, falls es ihn schon gibt. */
export async function setzeDokumentSchwerpunkte(d: LernDb, dokumentId: string, sp: readonly number[], jetzt: Date): Promise<void> {
  await d.transaction('rw', d.dokumente, d.lernpfade, async () => {
    const dok = await d.dokumente.get(dokumentId);
    if (!dok) return;
    await d.dokumente.update(dokumentId, { schwerpunkte: sauber(sp) });
    await setzeLernpfadSchwerpunkte(d, dokumentLernpfadId(dokumentId), sp, jetzt);
  });
}
