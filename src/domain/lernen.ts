import type { Card } from 'ts-fsrs';
import type { LernDb } from '../db/db';
import type { Bewertung, Karte, Lernereignis, Lernpfad } from '../db/typen';
import { abfragenFuerKarte, type Abfrage } from './abfragen';
import { bewerte, normalisiereCard, speicherbar, spieleAb, wirksameEreignisse } from './fsrs';
import { aktualisiereSchwaeche } from './probeklausur';
import { vorrangStationen } from './pruefungen';
import { pruefungsModus } from './pruefungsmodus';
import { leseMeta } from '../db/db';
import { lerntagBeginn, naechsterLerntagBeginn } from './zeit';

/** Lernkarten mit Kurzzeit-Schritten dürfen bis zu 20 Minuten vorgezogen werden (wie Anki). */
export const LERN_VORLAUF_MS = 20 * 60 * 1000;
/** Lange Pausen verfälschen sonst Tagesziel und Statistik. */
export const MAX_DAUER_MS = 60 * 1000;

export interface WarteschlangenEingabe {
  karten: Karte[];
  lernpfade: Lernpfad[];
  zustaende: Map<string, Card>;
  /** Anzahl der heute schon erstmals gelernten Abfragen. */
  neueHeute: number;
  neueProTag: number;
  jetzt: Date;
  /** Zuletzt gezeigte Abfrage – wird nicht sofort wiederholt, wenn es Alternativen gibt. */
  zuletzt?: string;
  /** Stationen (`lernpfadId/stationId`), deren neue Karten zuerst kommen (Stoff der nächsten Prüfung). */
  vorrang?: Set<string>;
  /** Prüfungsmodus: nur neue Karten aus dem Stoff (oder gar keine), fällige Wiederholungen des Stoffs zuerst. */
  pruefungsModus?: { stoff: Set<string>; neueErlaubt: boolean };
}

export interface Warteschlange {
  faellig: Abfrage[];
  neu: Abfrage[];
  /** Lernkarten, die erst in Kürze fällig werden (innerhalb des Vorlaufs). */
  baldFaellig: Abfrage[];
  /** Fällig im Laufe des heutigen Lerntags (für die Anzeige auf „Heute“). */
  faelligHeute: number;
  neuVerfuegbar: number;
}

function stationsRang(lernpfade: Lernpfad[]): Map<string, number> {
  const rang = new Map<string, number>();
  lernpfade.forEach((lp, i) => lp.stationen.forEach((s) => rang.set(`${lp.id}/${s.id}`, i * 1000 + s.reihenfolge)));
  return rang;
}

/** Nur angenommene Karten kommen in die Abfrage (gemeldete verschwinden sofort). */
export function baueWarteschlange(e: WarteschlangenEingabe): Warteschlange {
  const rang = stationsRang(e.lernpfade);
  const aktiv = e.karten
    .filter((k) => k.status === 'geprueft')
    // Neue Fall-Karten (Prüfungsübung mit langen Situationen) nach den übrigen neuen Karten, sonst nach Station
    .sort((a, b) => Number(a.typ === 'fall') - Number(b.typ === 'fall')
      || (rang.get(`${a.lernpfadId}/${a.stationId}`) ?? 1e9) - (rang.get(`${b.lernpfadId}/${b.stationId}`) ?? 1e9)
      || a.id.localeCompare(b.id));
  const t = e.jetzt.getTime();
  const tagesEnde = naechsterLerntagBeginn(e.jetzt).getTime();
  const faellig: { a: Abfrage; due: number }[] = [];
  const bald: { a: Abfrage; due: number }[] = [];
  const neuAlle: Abfrage[] = [];
  let faelligHeute = 0;
  for (const k of aktiv) {
    for (const a of abfragenFuerKarte(k)) {
      const z = e.zustaende.get(a.abfrageId);
      if (!z) { neuAlle.push(a); continue; }
      const due = z.due.getTime();
      if (due < tagesEnde) faelligHeute++;
      if (due <= t) faellig.push({ a, due });
      else if (due <= t + LERN_VORLAUF_MS) bald.push({ a, due });
    }
  }
  faellig.sort((x, y) => x.due - y.due);
  const pm = e.pruefungsModus;
  const stationVon = new Map(aktiv.map((k) => [k.id, `${k.lernpfadId}/${k.stationId}`]));
  const imStoff = (a: Abfrage) => !!pm?.stoff.has(stationVon.get(a.karteId) ?? '');
  if (pm) {
    faellig.sort((x, y) => Number(!imStoff(x.a)) - Number(!imStoff(y.a))); // stabil: innerhalb nach Fälligkeit
    const nurStoff = pm.neueErlaubt ? neuAlle.filter(imStoff) : [];
    neuAlle.length = 0;
    neuAlle.push(...nurStoff);
  }
  if (e.vorrang?.size) {
    const v = e.vorrang;
    const station = new Map(aktiv.map((k) => [k.id, `${k.lernpfadId}/${k.stationId}`]));
    const prio = (a: Abfrage) => (v.has(station.get(a.karteId) ?? '') ? 0 : 1);
    neuAlle.sort((x, y) => prio(x) - prio(y)); // stabil: innerhalb der Gruppen bleibt die Stationsreihenfolge
  }
  bald.sort((x, y) => x.due - y.due);
  const neuVerfuegbar = Math.max(0, e.neueProTag - e.neueHeute);
  return {
    faellig: faellig.map((x) => x.a),
    neu: neuAlle.slice(0, neuVerfuegbar),
    baldFaellig: bald.map((x) => x.a),
    faelligHeute,
    neuVerfuegbar: Math.min(neuVerfuegbar, neuAlle.length),
  };
}

/** Reihenfolge: fällige Wiederholungen, dann neue Karten, zuletzt vorgezogene Lernschritte. */
export function naechsteAbfrage(e: WarteschlangenEingabe): Abfrage | null {
  const w = baueWarteschlange(e);
  const kandidaten = [...w.faellig, ...w.neu, ...w.baldFaellig];
  return kandidaten.find((a) => a.abfrageId !== e.zuletzt) ?? kandidaten[0] ?? null;
}

/** Abfragen, die heute erstmals gelernt wurden (erstes Ereignis liegt im heutigen Lerntag). */
export function neueAbfragenHeute(ereignisse: (Pick<Lernereignis, 'abfrageId' | 'zeitpunkt'> & { id?: string; storniert?: string })[], jetzt: Date): Set<string> {
  const beginn = lerntagBeginn(jetzt).toISOString();
  const erstes = new Map<string, string>();
  const wirksam = ereignisse.some((e) => e.storniert) ? wirksameEreignisse(ereignisse.map((e, i) => ({ ...e, id: e.id ?? `#${i}` }))) : ereignisse;
  for (const ev of wirksam) {
    const alt = erstes.get(ev.abfrageId);
    if (!alt || ev.zeitpunkt < alt) erstes.set(ev.abfrageId, ev.zeitpunkt);
  }
  return new Set([...erstes].filter(([, z]) => z >= beginn).map(([id]) => id));
}

/** Liest alles, was für die Warteschlange nötig ist, frisch aus der Datenbank. */
export async function ladeWarteschlangenEingabe(d: LernDb, neueProTag: number, jetzt: Date, zuletzt?: string): Promise<WarteschlangenEingabe> {
  const [karten, lernpfade, fsrs, pruefungen] = await Promise.all([
    d.karten.where('status').equals('geprueft').toArray(),
    d.lernpfade.toArray(),
    d.fsrs.toArray(),
    d.pruefungen.toArray(),
  ]);
  const heute = await d.lernereignisse.where('zeitpunkt').aboveOrEqual(lerntagBeginn(jetzt).toISOString()).toArray();
  const kandidaten = [...new Set(heute.map((e) => e.abfrageId))];
  const fruehere = kandidaten.length
    ? await d.lernereignisse.where('abfrageId').anyOf(kandidaten).and((e) => e.zeitpunkt < lerntagBeginn(jetzt).toISOString()).toArray()
    : [];
  const neueHeute = neueAbfragenHeute([...heute, ...fruehere], jetzt).size;
  const pm = pruefungsModus(pruefungen, lernpfade, jetzt, await leseMeta<string>('pruefungsmodusAus', d));
  return {
    karten, lernpfade, neueProTag, neueHeute, jetzt, zuletzt, vorrang: vorrangStationen(pruefungen, jetzt, lernpfade),
    pruefungsModus: pm ?? undefined,
    zustaende: new Map(fsrs.map((z) => [z.abfrageId, normalisiereCard(z.card)])),
  };
}

export interface BewertungsEingabe {
  abfrage: Abfrage;
  bewertung: Bewertung;
  dauerMs: number;
  geraet: string;
  jetzt: Date;
}

/** Hängt ein Lernereignis an und aktualisiert den FSRS-Cache der Abfrage. */
export async function bewerteAbfrage(d: LernDb, e: BewertungsEingabe): Promise<{ ereignis: Lernereignis; card: Card }> {
  const ereignis: Lernereignis = {
    id: crypto.randomUUID(),
    karteId: e.abfrage.karteId,
    abfrageId: e.abfrage.abfrageId,
    zeitpunkt: e.jetzt.toISOString(),
    bewertung: e.bewertung,
    dauerMs: Math.max(0, Math.min(MAX_DAUER_MS, Math.round(e.dauerMs))),
    geraet: e.geraet || 'unbekannt',
  };
  let card!: Card;
  await d.transaction('rw', d.lernereignisse, d.fsrs, async () => {
    const alt = await d.fsrs.get(e.abfrage.abfrageId);
    card = bewerte(alt ? normalisiereCard(alt.card) : undefined, e.bewertung, e.jetzt);
    await d.lernereignisse.add(ereignis);
    await d.fsrs.put({ abfrageId: e.abfrage.abfrageId, karteId: e.abfrage.karteId, card: speicherbar(card) });
  });
  await aktualisiereSchwaeche(d, e.abfrage.karteId, e.jetzt);
  return { ereignis, card };
}

/**
 * Rückgängig: neutralisiert ein Lernereignis durch ein Storno-Ereignis (nur anhängen, kein Löschen) und
 * berechnet den FSRS-Zustand der Abfrage aus den verbleibenden Ereignissen neu.
 */
export async function storniereEreignis(d: LernDb, ereignisId: string, geraet: string, jetzt: Date): Promise<Lernereignis | null> {
  let storno: Lernereignis | null = null;
  await d.transaction('rw', d.lernereignisse, d.fsrs, async () => {
    const alt = await d.lernereignisse.get(ereignisId);
    if (!alt || alt.storniert) return;
    const alle = await d.lernereignisse.where('abfrageId').equals(alt.abfrageId).toArray();
    if (alle.some((e) => e.storniert === ereignisId)) return;
    storno = {
      id: crypto.randomUUID(), karteId: alt.karteId, abfrageId: alt.abfrageId, zeitpunkt: jetzt.toISOString(),
      bewertung: alt.bewertung, dauerMs: 0, geraet: geraet || 'unbekannt', storniert: ereignisId,
    };
    await d.lernereignisse.add(storno);
    const card = spieleAb([...alle, storno]);
    if (card) await d.fsrs.put({ abfrageId: alt.abfrageId, karteId: alt.karteId, card: speicherbar(card) });
    else await d.fsrs.delete(alt.abfrageId);
  });
  return storno;
}

/** Kurzform eines Intervalls für die Anzeige unter den Bewertungsknöpfen. */
export function intervallText(von: Date, bis: Date): string {
  const min = Math.max(1, Math.round((bis.getTime() - von.getTime()) / 60000));
  if (min < 60) return `${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `${std} Std.`;
  const tage = Math.round(min / 1440);
  if (tage < 31) return tage === 1 ? '1 Tag' : `${tage} Tage`;
  const monate = Math.round(tage / 30.4);
  if (monate < 12) return `${monate} Mon.`;
  return `${(tage / 365).toFixed(1).replace('.', ',')} J.`;
}

/** Auswertung der interaktiven Kartentypen. */
export function mcRichtig(richtig: number[] = [], gewaehlt: number[]): boolean {
  const a = [...richtig].sort((x, y) => x - y);
  const b = [...new Set(gewaehlt)].sort((x, y) => x - y);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function reihenfolgeRichtig(elemente: string[] = [], antwort: string[]): boolean {
  return elemente.length === antwort.length && elemente.every((e, i) => e === antwort[i]);
}

export function zuordnungRichtig(paare: { element: string; gruppe: string }[] = [], antwort: Record<number, string>): boolean {
  return paare.every((p, i) => antwort[i] === p.gruppe);
}

/** Vorgeschlagene Bewertung nach Auflösung: richtig = Gut, falsch = Nochmal (änderbar). */
export const vorschlag = (richtig: boolean): Bewertung => (richtig ? 3 : 1);

export function mische<T>(liste: T[], zufall: () => number = Math.random): T[] {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
