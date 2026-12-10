import type { Card } from 'ts-fsrs';
import type { Einstellungen, Karte, Lernereignis, Lernpfad, Pruefung } from '../db/typen';
import { baueWarteschlange, neueAbfragenHeute } from './lernen';
import { effektiveNeueProTag, vorrangStationen } from './pruefungen';
import { pruefungsModus } from './pruefungsmodus';
import { lerntagBeginn, lerntagSchluessel } from './zeit';
import { wirksameEreignisse } from './fsrs';

export const JOKER_PRO_WOCHE = 2;
/** Sicherungs-Erinnerung auch nach so vielen neuen Lernereignissen seit dem letzten Export (Phase 3, M17) */
export const EXPORT_ERINNERUNG_EREIGNISSE = 200;
export const EXPORT_ERINNERUNG_TAGE = 7;

/** Lokales Datum aus einem Schlüssel JJJJ-MM-TT (12 Uhr, damit Sommerzeit egal ist). */
function ausSchluessel(s: string): Date {
  const [j, m, t] = s.split('-').map(Number);
  return new Date(j!, m! - 1, t!, 12);
}
function schluessel(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Montag der Kalenderwoche als Schlüssel. */
export function wochenSchluessel(tag: string): string {
  const d = ausSchluessel(tag);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return schluessel(d);
}

export interface Serie {
  tage: number;
  /** In der laufenden Kalenderwoche noch verfügbare Joker. */
  jokerUebrig: number;
  heuteGelernt: boolean;
  /** Laufende Kalenderwoche Mo–So für die Wochenpunkte auf „Heute“. */
  woche: WochenTag[];
}

export interface WochenTag {
  tag: string;
  kurz: string;
  status: 'gelernt' | 'joker' | 'verpasst' | 'heute' | 'spaeter';
}

const KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * Lern-Serie: zusammenhängende Lerntage bis heute. Bis zu zwei Tage ohne Lernen pro Kalenderwoche
 * (Mo–So) werden als Joker überbrückt. Heute noch nicht gelernt bricht die Serie nicht.
 * Ein Tag zählt als gelernt, sobald mindestens eine Karte bewertet wurde.
 */
export function berechneSerie(lerntage: Set<string>, jetzt: Date): Serie {
  const heute = lerntagSchluessel(jetzt);
  const heuteGelernt = lerntage.has(heute);
  const joker = new Map<string, number>();
  const ersterTag = [...lerntage].sort()[0];
  let tage = 0;
  if (ersterTag) {
    const d = ausSchluessel(heute);
    if (!heuteGelernt) d.setDate(d.getDate() - 1);
    for (let s = schluessel(d); s >= ersterTag; d.setDate(d.getDate() - 1), s = schluessel(d)) {
      if (lerntage.has(s)) { tage++; continue; }
      const w = wochenSchluessel(s);
      const genutzt = joker.get(w) ?? 0;
      if (genutzt >= JOKER_PRO_WOCHE) break;
      joker.set(w, genutzt + 1);
    }
  }
  const jokerUebrig = tage > 0 ? JOKER_PRO_WOCHE - (joker.get(wochenSchluessel(heute)) ?? 0) : JOKER_PRO_WOCHE;
  // Wochenpunkte: ein vergangener Tag ohne Lernen ist „joker“, wenn die laufende Serie ihn überbrückt.
  const serienStart = (() => {
    if (tage === 0) return heute;
    const d = ausSchluessel(heute);
    if (!heuteGelernt) d.setDate(d.getDate() - 1);
    let gezaehlt = 0, start = schluessel(d);
    while (gezaehlt < tage) { const s = schluessel(d); if (lerntage.has(s)) { gezaehlt++; start = s; } d.setDate(d.getDate() - 1); }
    return start;
  })();
  const montag = ausSchluessel(wochenSchluessel(heute));
  const woche: WochenTag[] = KURZ.map((kurz, i) => {
    const d = new Date(montag); d.setDate(montag.getDate() + i);
    const tag = schluessel(d);
    const status: WochenTag['status'] = lerntage.has(tag) ? 'gelernt' : tag === heute ? 'heute' : tag > heute ? 'spaeter'
      : tage > 0 && tag > serienStart ? 'joker' : 'verpasst';
    return { tag, kurz, status };
  });
  return { tage, jokerUebrig, heuteGelernt, woche };
}

export interface HeuteZahlen {
  faelligHeute: number;
  neuHeute: number;
  gelerntMin: number;
  tageszielMin: number;
  zielAnteil: number;
  bewertungenHeute: number;
  serie: Serie;
  pruefWartend: number;
  /** Sicherungs-Erinnerung: nie exportiert, Export älter als 7 Tage oder ≥ 200 neue Lernereignisse seither */
  exportHinweis: 'nie' | 'alt' | 'viele' | null;
  kartenGesamt: number;
}

export interface HeuteEingabe {
  karten: Karte[];
  lernpfade: Lernpfad[];
  zustaende: Map<string, Card>;
  ereignisse: (Pick<Lernereignis, 'abfrageId' | 'zeitpunkt' | 'dauerMs'> & { id?: string; storniert?: string })[];
  einstellungen: Pick<Einstellungen, 'tageszielMin' | 'neueProTag' | 'neuePlan'>;
  /** Prüfungstermine: Stoff der nächsten Prüfung zuerst */
  pruefungen?: Pruefung[];
  /** Prüfungs-ID, für die der Prüfungsmodus ausgeschaltet wurde (meta.pruefungsmodusAus) */
  pruefungsmodusAus?: string;
  letzterExport?: string;
  jetzt: Date;
}

export function berechneHeute(e: HeuteEingabe): HeuteZahlen {
  const beginn = lerntagBeginn(e.jetzt).toISOString();
  const heute = e.ereignisse.filter((x) => x.zeitpunkt >= beginn);
  // Lernzeit zählt auch zurückgenommene Bewertungen (die Zeit wurde gelernt); Zählungen nur wirksame.
  const gelerntMs = heute.reduce((s, x) => s + x.dauerMs, 0);
  const wirksam = wirksameEreignisse(e.ereignisse.map((x, i) => ({ ...x, id: x.id ?? `#${i}` })));
  const wirksamHeute = wirksam.filter((x) => x.zeitpunkt >= beginn);
  const w = baueWarteschlange({
    karten: e.karten, lernpfade: e.lernpfade, zustaende: e.zustaende, jetzt: e.jetzt,
    neueHeute: neueAbfragenHeute(e.ereignisse, e.jetzt).size, neueProTag: effektiveNeueProTag(e.einstellungen, e.jetzt),
    vorrang: vorrangStationen(e.pruefungen ?? [], e.jetzt, e.lernpfade),
    pruefungsModus: pruefungsModus(e.pruefungen ?? [], e.lernpfade, e.jetzt, e.pruefungsmodusAus) ?? undefined,
  });
  const lerntage = new Set(wirksam.map((x) => lerntagSchluessel(new Date(x.zeitpunkt))));
  let exportHinweis: HeuteZahlen['exportHinweis'] = null;
  if (e.ereignisse.length > 0) {
    if (!e.letzterExport) exportHinweis = 'nie';
    else if (e.jetzt.getTime() - new Date(e.letzterExport).getTime() > EXPORT_ERINNERUNG_TAGE * 86_400_000) exportHinweis = 'alt';
    else if (e.ereignisse.filter((x) => x.zeitpunkt > e.letzterExport!).length >= EXPORT_ERINNERUNG_EREIGNISSE) exportHinweis = 'viele';
  }
  const gelerntMin = Math.round(gelerntMs / 60000);
  return {
    faelligHeute: w.faelligHeute,
    neuHeute: w.neuVerfuegbar,
    gelerntMin,
    tageszielMin: e.einstellungen.tageszielMin,
    zielAnteil: e.einstellungen.tageszielMin > 0 ? Math.min(1, gelerntMs / (e.einstellungen.tageszielMin * 60000)) : 1,
    bewertungenHeute: wirksamHeute.length,
    serie: berechneSerie(lerntage, e.jetzt),
    pruefWartend: e.karten.filter((k) => k.status === 'vorgeschlagen' || k.status === 'gemeldet').length,
    exportHinweis,
    kartenGesamt: e.karten.length,
  };
}
