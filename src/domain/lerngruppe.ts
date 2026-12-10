import { z } from 'zod';
import type { Lernereignis } from '../db/typen';
import { wirksameEreignisse } from './fsrs';
import { wochenSchluessel } from './heute';
import { lerntagSchluessel } from './zeit';

// Lerngruppen-Wochenziel (2026-12-10, Kilian: Ideenliste Punkt 8). Ohne Server und ohne Rangliste: Jede Person teilt
// eine kleine Datei mit ihrem Wochenstand (Name, Woche, Bewertungen, Minuten) – per AirDrop, Messenger, Mail. Die App
// zählt die Beiträge aller zu einem gemeinsamen Ziel zusammen. Angezeigt wird die Summe und wer schon beigetragen hat,
// keine Reihenfolge und keine Einzelzahlen der anderen. Liegt nur lokal (meta.lerngruppe), nie im Lernstand.

export const GRUPPEN_FORMAT = 'ota-lernapp-lerngruppe';
export const STANDARD_ZIEL = 500;

export interface Beitrag { name: string; woche: string; bewertungen: number; minuten: number; stand: string }
export interface Lerngruppe { id: string; name: string; ziel: number; ich: string; beitraege: Beitrag[] }

const beitragSchema = z.object({
  name: z.string().trim().min(1).max(60), woche: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  bewertungen: z.number().int().min(0).max(100_000), minuten: z.number().int().min(0).max(100_000), stand: z.string().datetime(),
});
const dateiSchema = z.object({
  format: z.literal(GRUPPEN_FORMAT), version: z.literal(1),
  gruppe: z.object({ id: z.string().min(1).max(80), name: z.string().trim().min(1).max(80), ziel: z.number().int().min(1).max(100_000) }),
  beitrag: beitragSchema,
});
export type GruppenDatei = z.infer<typeof dateiSchema>;

export const nameSchluessel = (n: string) => n.trim().toLowerCase().replace(/\s+/g, ' ');
export const aktuelleWoche = (jetzt: Date) => wochenSchluessel(lerntagSchluessel(jetzt));

type Ereignis = Pick<Lernereignis, 'id' | 'zeitpunkt' | 'dauerMs'> & { storniert?: string };

/** Eigener Beitrag der laufenden Woche: wirksame Bewertungen, Lernzeit wie auf „Heute“. */
export function eigenerBeitrag(ereignisse: Ereignis[], name: string, jetzt: Date): Beitrag {
  const woche = aktuelleWoche(jetzt);
  const inWoche = (z: string) => wochenSchluessel(lerntagSchluessel(new Date(z))) === woche;
  const ms = ereignisse.filter((e) => inWoche(e.zeitpunkt)).reduce((s, e) => s + e.dauerMs, 0);
  return { name, woche, bewertungen: wirksameEreignisse(ereignisse).filter((e) => inWoche(e.zeitpunkt)).length, minuten: Math.round(ms / 60_000), stand: jetzt.toISOString() };
}

export function neueGruppe(name: string, ziel: number, ich: string, id: string = crypto.randomUUID()): Lerngruppe {
  return { id, name: name.trim(), ziel, ich: ich.trim(), beitraege: [] };
}

export function gruppenDatei(g: Lerngruppe, eigener: Beitrag): GruppenDatei {
  return { format: GRUPPEN_FORMAT, version: 1, gruppe: { id: g.id, name: g.name, ziel: g.ziel }, beitrag: eigener };
}

export function dateiname(g: Pick<Lerngruppe, 'name'>, ich: string): string {
  const s = (t: string) => t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `lerngruppe-${s(g.name) || 'gruppe'}-${s(ich) || 'stand'}.json`;
}

export function pruefeGruppenDatei(text: string): { ok: true; datei: GruppenDatei } | { ok: false; fehler: string } {
  let roh: unknown;
  try { roh = JSON.parse(text); } catch { return { ok: false, fehler: 'Die Datei ist kein gültiges JSON.' }; }
  const r = dateiSchema.safeParse(roh);
  if (!r.success) return { ok: false, fehler: (roh as { format?: string })?.format === GRUPPEN_FORMAT ? 'Die Lerngruppen-Datei ist unvollständig oder beschädigt.' : 'Das ist keine Lerngruppen-Datei.' };
  return { ok: true, datei: r.data };
}

export type Uebernahme = { art: 'beigetreten' | 'aktualisiert' | 'aelter' | 'eigener'; gruppe: Lerngruppe } | { art: 'andere-gruppe'; gruppe: Lerngruppe | null };

/**
 * Nimmt einen geteilten Stand auf. Ohne Gruppe: beitreten (eigener Name wird danach gewählt, Vorgabe `ich`).
 * Je Person (Name, ohne Groß-/Kleinschreibung) und Woche zählt der jüngste Stand.
 */
export function uebernimm(g: Lerngruppe | null, d: GruppenDatei, ich: string): Uebernahme {
  if (g && g.id !== d.gruppe.id) return { art: 'andere-gruppe', gruppe: g };
  // Beitritt: ohne Namen oder mit dem Namen der einladenden Person einen eigenen wählen (sonst gälte ihr Stand als „eigener“)
  if (!g && (!ich.trim() || nameSchluessel(ich) === nameSchluessel(d.beitrag.name))) ich = ich.trim() ? `${ich.trim()} 2` : 'Ich';
  const basis: Lerngruppe = g ?? { id: d.gruppe.id, name: d.gruppe.name, ziel: d.gruppe.ziel, ich, beitraege: [] };
  if (nameSchluessel(d.beitrag.name) === nameSchluessel(basis.ich)) return { art: 'eigener', gruppe: basis };
  const gleich = (b: Beitrag) => nameSchluessel(b.name) === nameSchluessel(d.beitrag.name) && b.woche === d.beitrag.woche;
  const alt = basis.beitraege.find(gleich);
  if (alt && alt.stand >= d.beitrag.stand) return { art: 'aelter', gruppe: basis };
  const gruppe: Lerngruppe = { ...basis, name: d.gruppe.name, ziel: d.gruppe.ziel, beitraege: [...basis.beitraege.filter((b) => !gleich(b)), d.beitrag] };
  return { art: g ? 'aktualisiert' : 'beigetreten', gruppe };
}

export interface WochenStand {
  woche: string;
  summe: number;
  ziel: number;
  anteil: number;
  minuten: number;
  /** Alphabetisch, ohne Zahlen der anderen (keine Rangliste) */
  mitglieder: { name: string; ich: boolean }[];
  eigene: number;
}

export function wochenStand(g: Lerngruppe, eigener: Beitrag, jetzt: Date): WochenStand {
  const woche = aktuelleWoche(jetzt);
  const andere = g.beitraege.filter((b) => b.woche === woche && nameSchluessel(b.name) !== nameSchluessel(g.ich));
  const summe = eigener.bewertungen + andere.reduce((s, b) => s + b.bewertungen, 0);
  const mitglieder = [{ name: g.ich, ich: true }, ...andere.map((b) => ({ name: b.name, ich: false }))]
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return {
    woche, summe, ziel: g.ziel, anteil: Math.min(1, summe / g.ziel), eigene: eigener.bewertungen,
    minuten: eigener.minuten + andere.reduce((s, b) => s + b.minuten, 0), mitglieder,
  };
}

/** Alte Wochen aufräumen (nur die laufende und die vorige Woche bleiben). */
export function raeumeAuf(g: Lerngruppe, jetzt: Date): Lerngruppe {
  const woche = aktuelleWoche(jetzt);
  const [j, m, t] = woche.split('-').map(Number);
  const vor = new Date(j!, m! - 1, t! - 7, 12);
  const vorige = `${vor.getFullYear()}-${String(vor.getMonth() + 1).padStart(2, '0')}-${String(vor.getDate()).padStart(2, '0')}`;
  return { ...g, beitraege: g.beitraege.filter((b) => b.woche >= vorige) };
}
