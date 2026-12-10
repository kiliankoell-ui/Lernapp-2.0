import type { LernDb } from '../db/db';
import type { GlossarEintrag, Karte, Lernereignis, Lernpfad } from '../db/typen';
import { wirksameEreignisse } from './fsrs';
import { kurzHash } from './regelimport';
import { falte, suchWoerter } from './text';

// Verwechslungs-Paare (2026-12-10, Kilian: Ideenliste Punkt 6). Begriffe, die man leicht vertauscht – ähnlich geschrieben
// (Ileum/Ilium, Perineum/Peritoneum, Hypo-/Hyper-) oder nur ein Wort anders (A. gastrica sinistra/dextra) –, werden aus
// Glossar und kurzen Antworten gefunden. Paare, bei denen schon „Nochmal“ kam, stehen oben. Auf Wunsch entsteht je Paar eine
// Gegenüberstellungs-Karte (Zuordnung) in „Prüfen“.

export const VERWECHSLUNG_LERNPFAD = { id: 'verwechslungen', titel: 'Verwechslungsgefahr', station: { id: 'aehnlich', titel: 'Ähnliche Begriffe' } } as const;

export interface Begriff {
  /** `g:<glossarId>` oder `k:<karteId>` */
  schluessel: string;
  /** Deutsch bzw. Frage */
  frage: string;
  /** Fachbegriff bzw. kurze Antwort */
  antwort: string;
  karteIds: string[];
}

export interface VerwechslungsPaar {
  id: string;
  a: Begriff;
  b: Begriff;
  grund: 'ähnlich geschrieben' | 'ein Wort anders';
  /** „Nochmal“-Bewertungen der beteiligten Karten */
  fehler: number;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let vorher = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const jetzt = [i];
    for (let j = 1; j <= b.length; j++) {
      jetzt[j] = Math.min(vorher[j]! + 1, jetzt[j - 1]! + 1, vorher[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    vorher = jetzt;
  }
  return vorher[b.length]!;
}

const norm = (t: string) => suchWoerter(t).join(' ');

/** Grund, warum zwei Begriffe leicht zu verwechseln sind – oder null. */
export function aehnlich(x: string, y: string): VerwechslungsPaar['grund'] | null {
  const a = norm(x);
  const b = norm(y);
  if (!a || !b || a === b) return null;
  const ta = a.split(' ');
  const tb = b.split(' ');
  if (ta.length >= 2 && ta.length === tb.length) {
    const anders = ta.filter((w, i) => w !== tb[i]).length;
    if (anders === 1) return 'ein Wort anders';
  }
  if (ta.length !== tb.length) return null;
  const kurz = Math.min(a.length, b.length);
  const d = levenshtein(a, b);
  if (kurz >= 4 && d <= 2 && d / Math.max(a.length, b.length) <= 0.25) return 'ähnlich geschrieben';
  return null;
}

const KURZE_ANTWORT_WOERTER = 4;
const MAX_FRAGE = 140;

/** Begriffe aus dem Glossar und aus Basic-Karten mit kurzer Antwort (ohne Satz). */
export function begriffeAus(glossar: GlossarEintrag[], karten: Karte[]): Begriff[] {
  const aktiv = new Map(karten.filter((k) => k.status !== 'verworfen').map((k) => [k.id, k]));
  const begriffe: Begriff[] = [];
  const abgedeckt = new Set<string>();
  for (const g of glossar) {
    if (g.geloescht || !g.deutsch.trim() || !g.fachbegriff.trim()) continue;
    const ids = (g.karteIds ?? []).filter((id) => aktiv.has(id));
    ids.forEach((id) => abgedeckt.add(id));
    begriffe.push({ schluessel: `g:${g.id}`, frage: g.deutsch, antwort: g.fachbegriff, karteIds: ids });
  }
  for (const k of aktiv.values()) {
    if (k.typ !== 'basic' || abgedeckt.has(k.id) || k.lernpfadId === VERWECHSLUNG_LERNPFAD.id) continue;
    const antwort = (k.hinten ?? '').trim();
    if (!antwort || /[.!?]$/.test(antwort) || antwort.includes('\n') || suchWoerter(antwort).length > KURZE_ANTWORT_WOERTER) continue;
    if (k.vorne.length > MAX_FRAGE) continue;
    begriffe.push({ schluessel: `k:${k.id}`, frage: k.vorne.trim(), antwort, karteIds: [k.id] });
  }
  return begriffe;
}

/** „Nochmal“ je Karte (wirksame Bewertungen). */
export function fehlerJeKarte(ereignisse: (Pick<Lernereignis, 'id' | 'karteId' | 'bewertung'> & { storniert?: string })[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of wirksameEreignisse(ereignisse)) if (e.bewertung === 1) m.set(e.karteId, (m.get(e.karteId) ?? 0) + 1);
  return m;
}

export const paarId = (a: string, b: string) => `${VERWECHSLUNG_LERNPFAD.id}/${kurzHash([falte(a), falte(b)].sort().join('|'))}`;

/**
 * Findet Paare. Vorfilter: gleiche ersten zwei Buchstaben (Tippähnlichkeit) bzw. gleicher Rest bis auf ein Wort –
 * so bleibt es auch bei tausenden Begriffen schnell. Gleiche Antworten (Dubletten) bilden kein Paar.
 */
export function findeVerwechslungen(begriffe: Begriff[], fehler: Map<string, number> = new Map()): VerwechslungsPaar[] {
  // je Antwort nur ein Begriff (der erste)
  const eindeutig = new Map<string, Begriff>();
  for (const b of begriffe) { const n = norm(b.antwort); if (n && !eindeutig.has(n)) eindeutig.set(n, b); }
  const liste = [...eindeutig.entries()];
  const kandidaten = new Map<string, [Begriff, Begriff]>();
  const merke = (x: Begriff, y: Begriff) => {
    const id = paarId(x.antwort, y.antwort);
    if (!kandidaten.has(id)) kandidaten.set(id, norm(x.antwort) < norm(y.antwort) ? [x, y] : [y, x]);
  };
  const eimer = new Map<string, [string, Begriff][]>();
  const wortEimer = new Map<string, [string, Begriff][]>();
  for (const e of liste) {
    const [n] = e;
    const k = `${n.split(' ').length}|${n.slice(0, 2)}`;
    eimer.set(k, [...(eimer.get(k) ?? []), e]);
    const w = n.split(' ');
    if (w.length >= 2) w.forEach((_, i) => { const s = w.map((x, j) => (j === i ? '*' : x)).join(' '); wortEimer.set(s, [...(wortEimer.get(s) ?? []), e]); });
  }
  for (const gruppe of [...eimer.values(), ...wortEimer.values()]) {
    for (let i = 0; i < gruppe.length; i++) {
      for (let j = i + 1; j < gruppe.length; j++) {
        const [, x] = gruppe[i]!;
        const [, y] = gruppe[j]!;
        if (falte(x.frage) === falte(y.frage)) continue;
        if (aehnlich(x.antwort, y.antwort)) merke(x, y);
      }
    }
  }
  const zaehle = (b: Begriff) => b.karteIds.reduce((s, id) => s + (fehler.get(id) ?? 0), 0);
  return [...kandidaten].map(([id, [a, b]]) => ({ id, a, b, grund: aehnlich(a.antwort, b.antwort)!, fehler: zaehle(a) + zaehle(b) }))
    .sort((p, q) => q.fehler - p.fehler || p.a.antwort.localeCompare(q.a.antwort, 'de'));
}

const kuerze = (t: string, n = 90) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** Gegenüberstellungs-Karte: Zuordnung „Was gehört zu welchem Begriff?“ */
export function verwechslungsKarte(p: VerwechslungsPaar, jetzt: Date): Karte {
  return {
    id: p.id, lernpfadId: VERWECHSLUNG_LERNPFAD.id, stationId: VERWECHSLUNG_LERNPFAD.station.id, typ: 'zuordnung',
    vorne: `Nicht verwechseln: ${p.a.antwort} oder ${p.b.antwort}?`,
    paare: [{ element: kuerze(p.a.frage), gruppe: p.a.antwort }, { element: kuerze(p.b.frage), gruppe: p.b.antwort }],
    quelle: { dokumentDateiname: '', seiten: [] },
    hintergrund: p.grund === 'ein Wort anders' ? 'Die beiden Begriffe unterscheiden sich nur in einem Wort – genau hinsehen.' : 'Die beiden Begriffe sind fast gleich geschrieben – auf die Buchstaben achten.',
    herkunft: 'regel', status: 'vorgeschlagen', geaendertAm: jetzt.toISOString(),
  };
}

/** Legt Gegenüberstellungs-Karten an (vorhandene bleiben unangetastet). */
export async function legeVerwechslungsKartenAn(d: LernDb, paare: VerwechslungsPaar[], jetzt: Date): Promise<{ neu: number; vorhanden: number }> {
  const bericht = { neu: 0, vorhanden: 0 };
  await d.transaction('rw', d.karten, d.lernpfade, async () => {
    const lp: Lernpfad = (await d.lernpfade.get(VERWECHSLUNG_LERNPFAD.id)) ?? {
      id: VERWECHSLUNG_LERNPFAD.id, titel: VERWECHSLUNG_LERNPFAD.titel, schwerpunkte: [],
      stationen: [{ id: VERWECHSLUNG_LERNPFAD.station.id, titel: VERWECHSLUNG_LERNPFAD.station.titel, reihenfolge: 1 }],
    };
    if (!lp.stationen.some((s) => s.id === VERWECHSLUNG_LERNPFAD.station.id)) {
      lp.stationen = [...lp.stationen, { id: VERWECHSLUNG_LERNPFAD.station.id, titel: VERWECHSLUNG_LERNPFAD.station.titel, reihenfolge: lp.stationen.length + 1 }];
    }
    for (const p of paare) {
      if (await d.karten.get(p.id)) { bericht.vorhanden++; continue; }
      await d.karten.put(verwechslungsKarte(p, jetzt));
      bericht.neu++;
    }
    lp.geaendertAm = jetzt.toISOString();
    await d.lernpfade.put(lp);
  });
  return bericht;
}
