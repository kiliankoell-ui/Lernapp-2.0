import type { LernDb } from '../db/db';
import type { Bild, Verdeckung } from '../db/typen';

// Bild-Verdecken (Phase 2, M9): reine Hilfen für Bildgröße und Rechtecke.

export const MAX_KANTE = 1600;
/** Kleinste Rechteckgröße (relativ), damit versehentliches Tippen kein Rechteck erzeugt. */
export const MIN_GROESSE = 0.015;

/** Zielgröße, sodass die lange Kante höchstens 1600 px misst (nie vergrößern). */
export function zielMasse(breite: number, hoehe: number, max = MAX_KANTE): { breite: number; hoehe: number } {
  const f = Math.min(1, max / Math.max(breite, hoehe));
  return { breite: Math.max(1, Math.round(breite * f)), hoehe: Math.max(1, Math.round(hoehe * f)) };
}

const begrenze = (v: number) => Math.min(1, Math.max(0, v));

/** Rechteck aus zwei Eckpunkten (relativ 0–1, beliebige Ziehrichtung). */
export function rechteckAus(x1: number, y1: number, x2: number, y2: number): Omit<Verdeckung, 'id'> {
  const a = { x: begrenze(Math.min(x1, x2)), y: begrenze(Math.min(y1, y2)) };
  return { x: a.x, y: a.y, b: begrenze(Math.max(x1, x2)) - a.x, h: begrenze(Math.max(y1, y2)) - a.y };
}

export const grossGenug = (r: Pick<Verdeckung, 'b' | 'h'>) => r.b >= MIN_GROESSE && r.h >= MIN_GROESSE;

/** Nächste stabile Rechteck-ID (o1, o2 …); gelöschte IDs werden nicht wiederverwendet, solange höhere existieren. */
export function naechsteVerdeckungsId(liste: Pick<Verdeckung, 'id'>[]): string {
  const max = Math.max(0, ...liste.map((v) => Number(/^o(\d+)$/.exec(v.id)?.[1] ?? 0)));
  return `o${max + 1}`;
}

/** Verschiebt ein Rechteck, ohne dass es das Bild verlässt. */
export function verschiebe(v: Verdeckung, dx: number, dy: number): Verdeckung {
  return { ...v, x: Math.min(1 - v.b, Math.max(0, v.x + dx)), y: Math.min(1 - v.h, Math.max(0, v.y + dy)) };
}

export async function speichereBild(d: LernDb, bild: Omit<Bild, 'id' | 'erstelltAm'>, jetzt: Date, id: string = crypto.randomUUID()): Promise<Bild> {
  const b: Bild = { ...bild, id, erstelltAm: jetzt.toISOString() };
  await d.bilder.put(b);
  return b;
}

export const dateiendung = (mime: string) => (mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg');

/** data:-URL → Bytes und MIME-Typ (für Bilder in Kartenpaketen). */
export function ausDatenUrl(url: string): { mime: string; daten: ArrayBuffer } | null {
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=\s]+)$/.exec(url);
  if (!m) return null;
  const bin = atob(m[2]!.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { mime: m[1]!, daten: bytes.buffer };
}
