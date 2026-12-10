import type { Card } from 'ts-fsrs';
import type { Bewertung, Karte, Lernereignis, Lernpfad, Probeklausur, Simulation } from '../db/typen';
import { wirksameEreignisse } from './fsrs';
import { karteSicher, lernpfadFortschritt } from './fortschritt';
import { berechneSerie } from './heute';
import { spUebersicht } from './schwerpunkte';
import { lerntagSchluessel } from './zeit';
import { kurzHash } from './regelimport';

// Spielerisches Lernen (2026-12-10, Kilian: „mehr Gamification, XP, Level, Abzeichen“).
// Alles wird aus vorhandenen Daten berechnet (Lernereignisse, Probeklausuren, Simulationen) – kein eigener Speicher,
// reist also automatisch mit dem Lernstand und bleibt auf allen Geräten gleich. Keine Ranglisten (es gibt keinen Server).

type Ereignis = Pick<Lernereignis, 'id' | 'karteId' | 'abfrageId' | 'zeitpunkt' | 'bewertung' | 'dauerMs'> & { storniert?: string };

// ---------- Erfahrungspunkte ----------
export const XP = {
  bewertung: 10,
  richtig: 5, // Gut/Leicht
  neu: 5, // erste Bewertung einer Abfrage
  tagesziel: 50,
  aufgabe: 20,
  alleAufgaben: 30,
  probeklausur: 100, // + Prozentpunkte
  simulation: 100,
} as const;

export function xpFuerBewertung(b: Bewertung, erste: boolean): number {
  return XP.bewertung + (b >= 3 ? XP.richtig : 0) + (erste ? XP.neu : 0);
}

// ---------- Level ----------
const LEVEL_TITEL = [
  'Neuling', 'Schnupper-Azubi', 'Springer:in', 'Sterilgut-Kenner:in', 'Instrumentier-Azubi', 'Nahtmaterial-Profi',
  'Lagerungs-Ass', 'Instrumentier-Profi', 'Saal-Routinier', 'OP-Allrounder:in', 'Anatomie-Kenner:in', 'Hygiene-Hüter:in',
  'Notfall-Ass', 'Examens-Kandidat:in', 'Examens-Ass', 'Präpkurs-Anwärter:in', 'Physiologie-Fan', 'Physikum-Anwärter:in',
  'Famulus / Famula', 'Medizin-Meister:in',
];

/** Gesamt-XP, ab denen Level `l` (ab 1) erreicht ist: 0, 250, 750, 1500, 2500 … (wächst mit jedem Level). */
export function xpAbLevel(l: number): number {
  return 125 * (l - 1) * l;
}

export interface LevelStand {
  level: number;
  titel: string;
  xp: number;
  /** XP innerhalb des aktuellen Levels und bis zum nächsten */
  imLevel: number;
  bisNaechstes: number;
  anteil: number;
}

export function levelAus(xp: number): LevelStand {
  let level = 1;
  while (xpAbLevel(level + 1) <= xp) level++;
  const ab = xpAbLevel(level);
  const naechstes = xpAbLevel(level + 1);
  return {
    level, xp,
    titel: LEVEL_TITEL[level - 1] ?? `Meister:in Stufe ${level - LEVEL_TITEL.length}`,
    imLevel: xp - ab, bisNaechstes: naechstes - ab, anteil: (xp - ab) / (naechstes - ab),
  };
}

// ---------- Tagesaufgaben ----------
export type AufgabenArt = 'ziel' | 'bewertungen' | 'neu' | 'folge' | 'richtig' | 'wiederholung';
export interface Aufgabe { id: string; art: AufgabenArt; text: string; ziel: number; wert: number; erledigt: boolean; symbol: string }

const POOL: { art: Exclude<AufgabenArt, 'ziel'>; ziele: number[]; text: (n: number) => string; symbol: string }[] = [
  { art: 'bewertungen', ziele: [15, 20, 30], text: (n) => `Bewerte ${n} Karten`, symbol: '🃏' },
  { art: 'neu', ziele: [3, 5], text: (n) => `Lerne ${n} neue Karten`, symbol: '🌱' },
  { art: 'folge', ziele: [5, 8], text: (n) => `Schaffe ${n} richtige in Folge`, symbol: '⚡' },
  { art: 'richtig', ziele: [10, 15], text: (n) => `Beantworte ${n} Karten mit Gut oder Leicht`, symbol: '✅' },
  { art: 'wiederholung', ziele: [8, 12], text: (n) => `Wiederhole ${n} bekannte Karten`, symbol: '🔁' },
];

/** Die drei Aufgaben eines Lerntags: immer „Tagesziel erreichen“ plus zwei weitere, fest aus dem Datum gewählt. */
export function aufgabenFuer(tag: string): Omit<Aufgabe, 'wert' | 'erledigt'>[] {
  const h = parseInt(kurzHash('aufgaben|' + tag).slice(0, 8), 36) >>> 0;
  const a = h % POOL.length;
  const b = (a + 1 + ((h >>> 8) % (POOL.length - 1))) % POOL.length;
  return [
    { id: 'ziel', art: 'ziel', text: 'Erreiche dein Tagesziel', ziel: 1, symbol: '🎯' },
    ...[a, b].map((i, j) => {
      const p = POOL[i]!;
      const n = p.ziele[(h >>> (16 + j * 4)) % p.ziele.length]!;
      return { id: p.art, art: p.art, text: p.text(n), ziel: n, symbol: p.symbol };
    }),
  ];
}

/** Längste Folge Gut/Leicht in zeitlicher Reihenfolge. */
function laengsteFolge(liste: { bewertung: Bewertung }[]): number {
  let max = 0;
  let akt = 0;
  for (const e of liste) { akt = e.bewertung >= 3 ? akt + 1 : 0; max = Math.max(max, akt); }
  return max;
}

interface TagDaten { ereignisse: Ereignis[]; alle: Ereignis[]; erste: Set<string>; ms: number }

function werteAufgaben(tag: string, d: TagDaten, zielMin: number): Aufgabe[] {
  return aufgabenFuer(tag).map((a) => {
    let wert = 0;
    switch (a.art) {
      case 'ziel': wert = zielMin > 0 && d.ms >= zielMin * 60_000 ? 1 : 0; break;
      case 'bewertungen': wert = d.ereignisse.length; break;
      case 'neu': wert = d.ereignisse.filter((e) => d.erste.has(e.id)).length; break;
      case 'folge': wert = laengsteFolge(d.ereignisse); break;
      case 'richtig': wert = d.ereignisse.filter((e) => e.bewertung >= 3).length; break;
      case 'wiederholung': wert = d.ereignisse.filter((e) => !d.erste.has(e.id)).length; break;
    }
    return { ...a, wert: Math.min(wert, a.ziel), erledigt: wert >= a.ziel };
  });
}

// ---------- Abzeichen ----------
export const SP_MIN_KARTEN = 20;
export interface Abzeichen {
  id: string;
  symbol: string;
  titel: string;
  text: string;
  wert: number;
  ziel: number;
  erreicht: boolean;
  /** Große Momente (lange Serien, viele Karten, ganzer Schwerpunkt …): am Sitzungsende mit Rückblick gefeiert */
  meilenstein?: boolean;
}

/** Gesamt-Rückblick für Meilensteine */
export interface Gesamt { ersterTag: string | null; lerntage: number; bewertungen: number; minuten: number; sicher: number }

export interface ErfolgeEingabe {
  ereignisse: Ereignis[];
  karten: Karte[];
  lernpfade: Lernpfad[];
  zustaende: Map<string, Card>;
  probeklausuren: Probeklausur[];
  simulationen: Simulation[];
  tageszielMin: number;
  jetzt: Date;
}

export interface Erfolge {
  xp: number;
  stand: LevelStand;
  heute: { xp: number; aufgaben: Aufgabe[]; bewertungen: number; minuten: number; zielMin: number };
  abzeichen: Abzeichen[];
  /** Längste Lern-Serie (mit Jokern) bisher */
  besteSerie: number;
  /** XP je Lerntag (JJJJ-MM-TT), z. B. für den Wochenrückblick */
  xpTage: Map<string, number>;
  gesamt: Gesamt;
}

export function berechneErfolge(e: ErfolgeEingabe): Erfolge {
  const sortiert = [...e.ereignisse].sort((a, b) => (a.zeitpunkt < b.zeitpunkt ? -1 : a.zeitpunkt > b.zeitpunkt ? 1 : 0));
  const wirksam = wirksameEreignisse(sortiert);
  const heuteTag = lerntagSchluessel(e.jetzt);

  // je Lerntag: wirksame Ereignisse, Lernzeit (auch zurückgenommene, wie „Heute“), erste Bewertungen
  const gesehen = new Set<string>();
  const erste = new Set<string>();
  const tage = new Map<string, TagDaten>();
  const tagVon = (z: string) => lerntagSchluessel(new Date(z));
  const holeTag = (t: string) => {
    let d = tage.get(t);
    if (!d) { d = { ereignisse: [], alle: [], erste, ms: 0 }; tage.set(t, d); }
    return d;
  };
  for (const x of sortiert) { const d = holeTag(tagVon(x.zeitpunkt)); d.alle.push(x); d.ms += x.dauerMs; }
  let xp = 0;
  let xpHeute = 0;
  const xpTage = new Map<string, number>();
  const bucheTag = (t: string, p: number) => xpTage.set(t, (xpTage.get(t) ?? 0) + p);
  for (const x of wirksam) {
    const t = tagVon(x.zeitpunkt);
    const istErste = !gesehen.has(x.abfrageId);
    if (istErste) { gesehen.add(x.abfrageId); erste.add(x.id); }
    holeTag(t).ereignisse.push(x);
    const p = xpFuerBewertung(x.bewertung, istErste);
    xp += p;
    bucheTag(t, p);
    if (t === heuteTag) xpHeute += p;
  }
  let zielTage = 0;
  let heuteAufgaben: Aufgabe[] = [];
  for (const [t, d] of tage) {
    const aufgaben = werteAufgaben(t, d, e.tageszielMin);
    const ziel = aufgaben[0]!.erledigt;
    if (ziel) zielTage++;
    let bonus = aufgaben.filter((a) => a.erledigt).length * XP.aufgabe + (ziel ? XP.tagesziel : 0);
    if (aufgaben.every((a) => a.erledigt)) bonus += XP.alleAufgaben;
    xp += bonus;
    if (bonus) bucheTag(t, bonus);
    if (t === heuteTag) { xpHeute += bonus; heuteAufgaben = aufgaben; }
  }
  const heuteDaten = tage.get(heuteTag);
  if (!heuteDaten) heuteAufgaben = werteAufgaben(heuteTag, { ereignisse: [], alle: [], erste, ms: 0 }, e.tageszielMin);

  for (const pk of e.probeklausuren) {
    const p = XP.probeklausur + Math.round(pk.prozent);
    xp += p;
    bucheTag(tagVon(pk.abgegebenAm), p);
    if (tagVon(pk.abgegebenAm) === heuteTag) xpHeute += p;
  }
  for (const s of e.simulationen) {
    xp += XP.simulation;
    bucheTag(tagVon(s.beendetAm), XP.simulation);
    if (tagVon(s.beendetAm) === heuteTag) xpHeute += XP.simulation;
  }

  // Serien: längste je bis zu einem Lerntag berechnete Serie (Joker wie auf „Heute“)
  const lerntage = [...tage.entries()].filter(([, d]) => d.ereignisse.length > 0).map(([t]) => t).sort();
  const lerntagSet = new Set<string>();
  let besteSerie = 0;
  for (const t of lerntage) {
    lerntagSet.add(t);
    const [j, m, d] = t.split('-').map(Number);
    besteSerie = Math.max(besteSerie, berechneSerie(lerntagSet, new Date(j!, m! - 1, d!, 12)).tage);
  }
  besteSerie = Math.max(besteSerie, berechneSerie(new Set(lerntage), e.jetzt).tage);

  const sicher = e.karten.filter((k) => k.status === 'geprueft' && karteSicher(k, e.zustaende, e.jetzt)).length;
  const stationenGeschafft = e.lernpfade.flatMap((l) => lernpfadFortschritt(l, e.karten, e.zustaende, e.jetzt)).filter((s) => s.geschafft).length;
  const stunde = (z: string) => new Date(z).getHours();
  const frueh = wirksam.some((x) => { const h = stunde(x.zeitpunkt); return h >= 4 && h < 7; });
  const spaet = wirksam.some((x) => { const h = stunde(x.zeitpunkt); return h >= 22 || h < 4; });
  const wochenende = lerntage.some((t) => {
    const [j, m, d] = t.split('-').map(Number);
    const so = new Date(j!, m! - 1, d!, 12);
    if (so.getDay() !== 0) return false;
    const sa = new Date(j!, m! - 1, d! - 1, 12);
    return lerntagSet.has(lerntagSchluessel(sa));
  });
  const eigene = e.karten.filter((k) => k.herkunft === 'hand' && !k.id.startsWith('ablauf/')).length;
  const karteNachId = new Map(e.karten.map((k) => [k.id, k]));
  const vertiefung = wirksam.filter((x) => karteNachId.get(x.karteId)?.stufe === 'vertiefung').length;
  const folge = laengsteFolge(wirksam);
  const muendlich = e.simulationen.filter((s) => s.art === 'muendlich').length;
  const praktisch = e.simulationen.filter((s) => s.art !== 'muendlich').length;
  const besteNote = Math.min(99, ...e.probeklausuren.map((p) => p.note));

  // Schwerpunkt komplett sicher: mindestens 20 Karten (ohne verworfene), alle sicher
  const spSicher = spUebersicht(e.lernpfade, e.karten, e.zustaende, e.jetzt).filter((u) => u.karten >= SP_MIN_KARTEN && u.sicher === u.karten).length;
  const level = levelAus(xp).level;

  const z = (id: string, symbol: string, titel: string, text: string, wert: number, ziel: number, meilenstein = false): Abzeichen =>
    ({ id, symbol, titel, text, wert: Math.min(wert, ziel), ziel, erreicht: wert >= ziel, ...(meilenstein ? { meilenstein } : {}) });
  const abzeichen: Abzeichen[] = [
    z('start', '🌱', 'Erster Schritt', 'Bewerte deine erste Karte.', wirksam.length, 1),
    z('b100', '📚', 'Fleißig', 'Bewerte 100 Karten.', wirksam.length, 100),
    z('b1000', '🏋️', 'Unermüdlich', 'Bewerte 1.000 Karten.', wirksam.length, 1000, true),
    z('b5000', '🏃', 'Karten-Marathon', 'Bewerte 5.000 Karten.', wirksam.length, 5000, true),
    z('b10000', '🌌', 'Zehntausend', 'Bewerte 10.000 Karten.', wirksam.length, 10_000, true),
    z('s3', '🔥', 'Feuer gefangen', 'Lerne 3 Tage in Serie.', besteSerie, 3),
    z('s7', '📅', 'Eine Woche dran', 'Lerne 7 Tage in Serie.', besteSerie, 7),
    z('s30', '🌙', 'Monats-Serie', 'Lerne 30 Tage in Serie.', besteSerie, 30, true),
    z('s100', '💯', 'Hundert Tage', 'Lerne 100 Tage in Serie.', besteSerie, 100, true),
    z('s365', '🎆', 'Ein ganzes Jahr', 'Lerne 365 Tage in Serie.', besteSerie, 365, true),
    z('tage100', '📆', 'Hundert Lerntage', 'Lerne an 100 Tagen – Serie egal.', lerntage.length, 100, true),
    z('ziel1', '🎯', 'Volltreffer', 'Erreiche dein Tagesziel.', zielTage, 1),
    z('ziel10', '🏹', 'Zielstrebig', 'Erreiche dein Tagesziel an 10 Tagen.', zielTage, 10),
    z('f10', '⚡', 'Im Lauf', '10 richtige Antworten in Folge.', folge, 10),
    z('f25', '🚀', 'Unaufhaltsam', '25 richtige Antworten in Folge.', folge, 25),
    z('sicher50', '🧠', 'Sitzt!', '50 Karten sicher im Langzeitgedächtnis.', sicher, 50),
    z('sicher250', '🏛️', 'Wissensspeicher', '250 Karten sicher im Langzeitgedächtnis.', sicher, 250, true),
    z('sp', '🎓', 'Schwerpunkt gemeistert', `Alle Karten eines Kompetenzschwerpunkts sicher (mindestens ${SP_MIN_KARTEN}).`, spSicher, 1, true),
    z('level10', '👑', 'Level 10', 'Erreiche Level 10.', level, 10, true),
    z('station', '🏁', 'Station geschafft', 'Bringe eine Station auf 80 % sicher.', stationenGeschafft, 1),
    z('station5', '🗺️', 'Pfadfinder:in', 'Schaffe 5 Stationen.', stationenGeschafft, 5),
    z('klausur', '📝', 'Klausur-Probe', 'Schreibe eine Probeklausur.', e.probeklausuren.length, 1),
    z('note2', '🏅', 'Glänzend', 'Schaffe in einer Probeklausur Note 2 oder besser.', besteNote <= 2 ? 1 : 0, 1),
    z('muendlich', '🎤', 'Prüfungsgespräch', 'Übe eine mündliche Prüfung.', muendlich, 1),
    z('praktisch', '🧭', 'Praxis-Probe', 'Übe einen Ablaufplan oder eine Fallvorstellung.', praktisch, 1),
    z('eigene', '✍️', 'Selbst gemacht', 'Lege 5 eigene Karten an.', eigene, 5),
    z('vertiefung', '🩺', 'Blick ins Medizinstudium', 'Bewerte 20 Karten der Stufe „Vertiefung“.', vertiefung, 20),
    z('frueh', '🌅', 'Frühaufsteher:in', 'Lerne vor 7 Uhr morgens.', frueh ? 1 : 0, 1),
    z('spaet', '🦉', 'Nachteule', 'Lerne nach 22 Uhr.', spaet ? 1 : 0, 1),
    z('wochenende', '☀️', 'Wochenend-Held:in', 'Lerne an einem Samstag und dem Sonntag danach.', wochenende ? 1 : 0, 1),
  ];

  return {
    xp,
    stand: levelAus(xp),
    heute: {
      xp: xpHeute, aufgaben: heuteAufgaben, bewertungen: heuteDaten?.ereignisse.length ?? 0,
      minuten: Math.round((heuteDaten?.ms ?? 0) / 60_000), zielMin: e.tageszielMin,
    },
    abzeichen,
    besteSerie,
    xpTage,
    gesamt: {
      ersterTag: lerntage[0] ?? null, lerntage: lerntage.length, bewertungen: wirksam.length, sicher,
      minuten: Math.round(sortiert.reduce((s, x) => s + x.dauerMs, 0) / 60_000),
    },
  };
}

/** Neu erreichte Abzeichen und Level-Aufstieg zwischen zwei Ständen (für das Sitzungsende). */
export function neuErreicht(vorher: Erfolge, nachher: Erfolge): { abzeichen: Abzeichen[]; levelAuf: boolean; xp: number } {
  const alt = new Set(vorher.abzeichen.filter((a) => a.erreicht).map((a) => a.id));
  return {
    abzeichen: nachher.abzeichen.filter((a) => a.erreicht && !alt.has(a.id)),
    levelAuf: nachher.stand.level > vorher.stand.level,
    xp: nachher.xp - vorher.xp,
  };
}
