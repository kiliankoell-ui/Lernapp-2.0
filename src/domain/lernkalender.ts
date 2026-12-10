import type { Lernereignis } from '../db/typen';
import { wochenSchluessel } from './heute';
import { lerntagSchluessel } from './zeit';

// Lernkalender (2026-12-10, nachts): Lerntage der letzten Wochen als Raster (Spalten = Wochen Mo–So, wie eine
// Aktivitätsübersicht). Stufe nach Lernzeit im Verhältnis zum Tagesziel – das Ziel ist der Maßstab, kein Vergleich mit anderen.
// Lernzeit zählt wie auf „Heute“ auch zurückgenommene Bewertungen.

export const KALENDER_WOCHEN = 26;

export interface KalenderTag {
  tag: string;
  minuten: number;
  bewertungen: number;
  /** 0 = nicht gelernt, 1 = < halbes Ziel, 2 = < Ziel, 3 = Ziel, 4 = doppeltes Ziel */
  stufe: 0 | 1 | 2 | 3 | 4;
  zukunft: boolean;
}

export interface Lernkalender {
  wochen: KalenderTag[][];
  lerntage: number;
  zielTage: number;
  minuten: number;
  /** Monatswechsel: Spaltenindex und Monatsname (für die Beschriftung) */
  monate: { spalte: number; name: string }[];
}

const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

function plusTage(tag: string, n: number): string {
  const [j, m, d] = tag.split('-').map(Number);
  const x = new Date(j!, m! - 1, d! + n, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

export function stufeFuer(minuten: number, bewertungen: number, zielMin: number): KalenderTag['stufe'] {
  if (bewertungen === 0 && minuten === 0) return 0;
  const ziel = Math.max(1, zielMin);
  if (minuten >= 2 * ziel) return 4;
  if (minuten >= ziel) return 3;
  if (minuten >= ziel / 2) return 2;
  return 1;
}

export function lernkalender(
  ereignisse: Pick<Lernereignis, 'id' | 'zeitpunkt' | 'dauerMs' | 'storniert'>[],
  tageszielMin: number, jetzt: Date, wochen = KALENDER_WOCHEN,
): Lernkalender {
  const heute = lerntagSchluessel(jetzt);
  const start = plusTage(wochenSchluessel(heute), -7 * (wochen - 1));
  const daten = new Map<string, { ms: number; n: number }>();
  const storniert = new Set(ereignisse.filter((e) => e.storniert).map((e) => e.storniert!));
  for (const e of ereignisse) {
    const t = lerntagSchluessel(new Date(e.zeitpunkt));
    if (t < start || t > heute) continue;
    const d = daten.get(t) ?? { ms: 0, n: 0 };
    d.ms += e.dauerMs;
    if (!e.storniert && !storniert.has(e.id)) d.n++;
    daten.set(t, d);
  }
  const raster: KalenderTag[][] = [];
  const monate: Lernkalender['monate'] = [];
  let lerntage = 0, zielTage = 0, minutenSumme = 0;
  let letzterMonat = -1;
  for (let w = 0; w < wochen; w++) {
    const spalte: KalenderTag[] = [];
    for (let i = 0; i < 7; i++) {
      const tag = plusTage(start, w * 7 + i);
      const d = daten.get(tag);
      const minuten = Math.round((d?.ms ?? 0) / 60_000);
      const bewertungen = d?.n ?? 0;
      const stufe = stufeFuer(minuten, bewertungen, tageszielMin);
      if (stufe > 0) lerntage++;
      if (stufe >= 3) zielTage++;
      minutenSumme += minuten;
      spalte.push({ tag, minuten, bewertungen, stufe, zukunft: tag > heute });
    }
    const monat = Number(spalte[0]!.tag.slice(5, 7)) - 1;
    if (monat !== letzterMonat) { monate.push({ spalte: w, name: MONATE[monat]! }); letzterMonat = monat; }
    raster.push(spalte);
  }
  return { wochen: raster, lerntage, zielTage, minuten: minutenSumme, monate };
}
