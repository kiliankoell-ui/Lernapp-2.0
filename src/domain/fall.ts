import type { LernDb } from '../db/db';
import type { Aufnahme, Karte, Lernpfad, Simulation, SimulationsFrage } from '../db/typen';
import { stationsSchwerpunkte } from './schwerpunkte';

// Mündliche Prüfung: Fall-Karten und Prüfungssimulation „Mündlich“ (Phase 3, M19).

export const PATIENTENDATEN_HINWEIS = 'Nur fiktive Fälle, keine Patientendaten.';

/** Bewertungsvorschlag aus dem Anteil genannter Erwartungspunkte: ≥ 80 % Gut, 50–79 % Schwer, < 50 % Nochmal */
export function fallBewertungsVorschlag(genannt: number, gesamt: number): 1 | 2 | 3 {
  const a = gesamt > 0 ? genannt / gesamt : 0;
  return a >= 0.8 ? 3 : a >= 0.5 ? 2 : 1;
}

/** SP eines Falls: eigene Angabe, sonst die der Station */
export function fallSchwerpunkte(k: Pick<Karte, 'schwerpunkte' | 'lernpfadId' | 'stationId'>, lernpfade: Lernpfad[]): number[] {
  if (k.schwerpunkte?.length) return k.schwerpunkte;
  const lp = lernpfade.find((l) => l.id === k.lernpfadId);
  const st = lp?.stationen.find((s) => s.id === k.stationId);
  return lp && st ? stationsSchwerpunkte(lp, st) : [];
}

export const SIMULATION_MIN = { von: 30, bis: 45, standard: 30 };
export const MUENDLICHE_SP = [3, 4, 6];

/** Zufall mit festem Startwert (mulberry32) – testbar */
export function zufall(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fälle für eine Simulation: angenommene Fall-Karten der gewählten SP (ohne SP-Wahl: alle), zufällig gemischt.
 * Ein Fall ohne SP-Zuordnung zählt nur, wenn keine SP gewählt sind.
 */
export function waehleFaelle(karten: Karte[], lernpfade: Lernpfad[], sp: number[], anzahl: number, rnd: () => number,
  art: 'muendlich' | 'reflexion' = 'muendlich'): Karte[] {
  const ziel = new Set(sp);
  const passend = karten.filter((k) => k.typ === 'fall' && k.status === 'geprueft' && k.leitfragen?.length
    && (k.fallArt ?? 'muendlich') === art
    && (!ziel.size || fallSchwerpunkte(k, lernpfade).some((n) => ziel.has(n))));
  const gemischt = passend.map((k) => ({ k, r: rnd() })).sort((a, b) => a.r - b.r).map((x) => x.k);
  return gemischt.slice(0, anzahl);
}

export interface FallErgebnis {
  karteId: string;
  titel: string;
  schwerpunkte: number[];
  genannt: number;
  erwartungen: number;
  anteil: number;
  fehlend: { leitfrage: string; punkte: string[] }[];
  zeitMs: number;
}

export interface SimulationsAuswertung {
  faelle: FallErgebnis[];
  /** je SP: genannt / Erwartungen */
  jeSp: { sp: number; genannt: number; erwartungen: number; anteil: number }[];
  anteil: number;
}

const kurz = (t: string, n = 60) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

/** Auswertung: abgehakte Punkte je Fall und SP, Zeit je Frage, fehlende Punkte. */
export function werteSimulationAus(faelle: Karte[], fragen: SimulationsFrage[], lernpfade: Lernpfad[]): SimulationsAuswertung {
  const ergebnisse: FallErgebnis[] = faelle.map((k) => {
    const eigene = fragen.filter((f) => f.karteId === k.id);
    const genannt = eigene.reduce((s, f) => s + f.genannt.length, 0);
    const erwartungen = (k.erwartung ?? []).reduce((s, e) => s + e.length, 0);
    const fehlend = (k.leitfragen ?? []).map((l, i) => {
      const f = eigene.find((x) => x.leitfrage === i + 1);
      return { leitfrage: l, punkte: (k.erwartung?.[i] ?? []).filter((_, j) => !f?.genannt.includes(j)) };
    }).filter((x) => x.punkte.length);
    return { karteId: k.id, titel: kurz(k.vorne), schwerpunkte: fallSchwerpunkte(k, lernpfade), genannt, erwartungen,
      anteil: erwartungen ? genannt / erwartungen : 0, fehlend, zeitMs: eigene.reduce((s, f) => s + f.zeitMs, 0) };
  });
  const sp = [...new Set(ergebnisse.flatMap((e) => e.schwerpunkte))].sort((a, b) => a - b);
  const jeSp = sp.map((n) => {
    const t = ergebnisse.filter((e) => e.schwerpunkte.includes(n));
    const genannt = t.reduce((s, e) => s + e.genannt, 0), erwartungen = t.reduce((s, e) => s + e.erwartungen, 0);
    return { sp: n, genannt, erwartungen, anteil: erwartungen ? genannt / erwartungen : 0 };
  });
  const g = ergebnisse.reduce((s, e) => s + e.genannt, 0), m = ergebnisse.reduce((s, e) => s + e.erwartungen, 0);
  return { faelle: ergebnisse, jeSp, anteil: m ? g / m : 0 };
}

/**
 * Speichert eine Simulation. Wie bei der Probeklausur keine FSRS-Bewertung; Fälle unter 50 % bekommen `schwaeche`.
 * Gibt die Zahl der markierten Fälle zurück.
 */
export async function speichereSimulation(d: LernDb, sim: Simulation, auswertung: SimulationsAuswertung): Promise<number> {
  const schwach = auswertung.faelle.filter((f) => f.anteil < 0.5).map((f) => f.karteId);
  await d.transaction('rw', d.simulationen, d.karten, async () => {
    await d.simulationen.put(sim);
    for (const id of schwach) await d.karten.update(id, { schwaeche: true, schwaecheSeit: sim.beendetAm, geaendertAm: sim.beendetAm });
  });
  return schwach.length;
}

// ---------- Aufnahmen (bleiben immer auf dem Gerät) ----------

export const AUFNAHME_TAGE = 30;

export async function speichereAufnahme(d: LernDb, a: Aufnahme): Promise<void> {
  await d.aufnahmen.put(a);
}

/** Löscht Aufnahmen, die älter als 30 Tage sind (beim App-Start). Gibt die Anzahl zurück. */
export async function raeumeAufnahmenAuf(d: LernDb, jetzt: Date): Promise<number> {
  const grenze = new Date(jetzt.getTime() - AUFNAHME_TAGE * 86_400_000).toISOString();
  return d.aufnahmen.where('erstelltAm').below(grenze).delete();
}
