import type { Karte, Lernereignis, Lernpfad } from '../db/typen';
import { wirksameEreignisse } from './fsrs';
import { wochenSchluessel } from './heute';
import { lerntagSchluessel } from './zeit';

// Wochenrückblick (2026-12-10, Kilian): ab Montag eine Karte auf „Heute“ mit der Vorwoche –
// Lernzeit (mit Vergleich zur Woche davor), Lerntage, Bewertungen, XP, Trefferquote, schwächste Station
// und ein konkreter Vorschlag. Alles aus den Lernereignissen berechnet, nichts gespeichert.

type Ereignis = Pick<Lernereignis, 'id' | 'karteId' | 'abfrageId' | 'zeitpunkt' | 'bewertung' | 'dauerMs'> & { storniert?: string };

export interface StationsQuote { titel: string; quote: number; wiederholungen: number }

export interface Wochenrueckblick {
  /** Montag der zurückliegenden Woche (JJJJ-MM-TT) */
  woche: string;
  minuten: number;
  vorwocheMinuten: number;
  tage: number;
  bewertungen: number;
  neu: number;
  xp: number;
  /** Anteil Gut/Leicht an den Wiederholungen (null ohne Wiederholungen) */
  trefferquote: number | null;
  schwaechste?: StationsQuote;
  staerkste?: StationsQuote;
  vorschlag: string;
}

const MIN_WIEDERHOLUNGEN = 5;

function plusTage(tag: string, n: number): string {
  const [j, m, d] = tag.split('-').map(Number);
  const x = new Date(j!, m! - 1, d! + n, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

export function wochenRueckblick(e: { ereignisse: Ereignis[]; karten: Karte[]; lernpfade: Lernpfad[]; xpTage: Map<string, number>; jetzt: Date }): Wochenrueckblick | null {
  const dieseWoche = wochenSchluessel(lerntagSchluessel(e.jetzt));
  const woche = plusTage(dieseWoche, -7);
  const vorwoche = plusTage(dieseWoche, -14);
  const tagVon = (z: string) => lerntagSchluessel(new Date(z));
  const inWoche = (t: string, start: string) => t >= start && t < plusTage(start, 7);

  const sortiert = [...e.ereignisse].sort((a, b) => a.zeitpunkt.localeCompare(b.zeitpunkt));
  let ms = 0;
  let msVor = 0;
  for (const x of sortiert) {
    const t = tagVon(x.zeitpunkt);
    if (inWoche(t, woche)) ms += x.dauerMs;
    else if (inWoche(t, vorwoche)) msVor += x.dauerMs;
  }

  const station = new Map(e.karten.map((k) => [k.id, `${k.lernpfadId}/${k.stationId}`]));
  const titel = new Map<string, string>();
  for (const lp of e.lernpfade) for (const s of lp.stationen) titel.set(`${lp.id}/${s.id}`, `${lp.titel} › ${s.titel}`);

  const gesehen = new Set<string>();
  const tage = new Set<string>();
  let bewertungen = 0;
  let neu = 0;
  let wdh = 0;
  let treffer = 0;
  const jeStation = new Map<string, { w: number; t: number }>();
  for (const x of wirksameEreignisse(sortiert)) {
    const erste = !gesehen.has(x.abfrageId);
    gesehen.add(x.abfrageId);
    const t = tagVon(x.zeitpunkt);
    if (!inWoche(t, woche)) continue;
    tage.add(t);
    bewertungen++;
    if (erste) { neu++; continue; }
    wdh++;
    if (x.bewertung >= 3) treffer++;
    const s = station.get(x.karteId);
    if (!s) continue;
    const q = jeStation.get(s) ?? { w: 0, t: 0 };
    q.w++;
    if (x.bewertung >= 3) q.t++;
    jeStation.set(s, q);
  }
  if (bewertungen === 0) return null;

  let xp = 0;
  for (let i = 0; i < 7; i++) xp += e.xpTage.get(plusTage(woche, i)) ?? 0;

  const quoten = [...jeStation].filter(([, q]) => q.w >= MIN_WIEDERHOLUNGEN)
    .map(([k, q]) => ({ titel: titel.get(k) ?? k, quote: q.t / q.w, wiederholungen: q.w }))
    .sort((a, b) => a.quote - b.quote || b.wiederholungen - a.wiederholungen || a.titel.localeCompare(b.titel, 'de'));
  const schwaechste = quoten[0];
  const staerkste = quoten.length > 1 ? quoten[quoten.length - 1] : undefined;
  const minuten = Math.round(ms / 60_000);
  const vorwocheMinuten = Math.round(msVor / 60_000);

  let vorschlag: string;
  if (tage.size < 4) vorschlag = 'Versuch diese Woche, an mindestens 4 Tagen kurz zu lernen – schon „Nur 5 Minuten“ zählt für die Serie.';
  else if (schwaechste && schwaechste.quote < 0.7) vorschlag = `Nimm dir „${schwaechste.titel}“ noch einmal vor: Dort saßen nur ${Math.round(schwaechste.quote * 100)} % der Wiederholungen.`;
  else if (vorwocheMinuten > 0 && minuten < vorwocheMinuten * 0.8) vorschlag = 'Etwas weniger Lernzeit als in der Woche davor – ein fester Zeitpunkt am Tag hilft, dranzubleiben.';
  else if (neu === 0) vorschlag = 'Nur Wiederholungen – nimm diese Woche ein paar neue Karten dazu, damit der Stoff wächst.';
  else vorschlag = 'Starke Woche! Bleib im Rhythmus – Wiederholen zur richtigen Zeit ist der größte Hebel.';

  return {
    woche, minuten, vorwocheMinuten, tage: tage.size, bewertungen, neu, xp,
    trefferquote: wdh ? treffer / wdh : null, schwaechste, staerkste, vorschlag,
  };
}
