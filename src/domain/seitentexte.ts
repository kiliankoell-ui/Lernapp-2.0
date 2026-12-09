import type { LernDb } from '../db/db';
import type { Seitentext } from '../db/typen';
import type { SeitenInhalt, ZeilenLayout } from './regelimport';

export const seitentextId = (dokumentId: string, seite: number) => `${dokumentId}#${seite}`;

/** Speichert den ausgelesenen Text aller Seiten eines Dokuments (ersetzt vorhandenen, behält KI-Merker).
 *  Phase 3: je Seite wahlweise nur Zeilen oder Zeilen mit Lage (x, Schrifthöhe) für den Regel-Import. */
export async function speichereSeitentexte(d: LernDb, dokumentId: string,
  seitenListe: (string[] | { zeilen: string[]; layout?: ZeilenLayout[] })[]): Promise<void> {
  const zeilenJeSeite = seitenListe.map((s) => (Array.isArray(s) ? { zeilen: s } : s));
  await d.transaction('rw', d.seitentexte, async () => {
    const alt = new Map((await d.seitentexte.where('dokumentId').equals(dokumentId).toArray()).map((s) => [s.seite, s]));
    await d.seitentexte.where('dokumentId').equals(dokumentId).delete();
    const neu: Seitentext[] = zeilenJeSeite.map(({ zeilen, layout }, i) => {
      const s: Seitentext = { id: seitentextId(dokumentId, i + 1), dokumentId, seite: i + 1, zeilen, text: zeilen.join('\n') };
      if (layout && layout.length === zeilen.length) s.layout = layout;
      if (alt.get(i + 1)?.kiAusgewertet && alt.get(i + 1)?.text === s.text) s.kiAusgewertet = true;
      return s;
    });
    await d.seitentexte.bulkPut(neu);
  });
}

export async function ladeSeitenInhalte(d: LernDb, dokumentId: string): Promise<SeitenInhalt[]> {
  const alle = await d.seitentexte.where('dokumentId').equals(dokumentId).toArray();
  return alle.sort((a, b) => a.seite - b.seite).map((s) => (s.layout ? { seite: s.seite, zeilen: s.zeilen, layout: s.layout } : { seite: s.seite, zeilen: s.zeilen }));
}

export async function hatSeitentexte(d: LernDb, dokumentId: string): Promise<boolean> {
  return (await d.seitentexte.where('dokumentId').equals(dokumentId).count()) > 0;
}
