import type { LernDb } from '../db/db';
import type { Herkunft, Karte, Kartentyp, Lernpfad, Status } from '../db/typen';
import { clozeKlartext } from './cloze';
import { pruefeKartenInhalt } from './pruefen';
import { stationFuer } from './regeluebernahme';
import { falte } from './text';

// Eigene Karten von Hand, Kartenbrowser und Sammelaktionen (Phase 2, M8).

export const EIGENE_LERNPFAD: Lernpfad = {
  id: 'eigene', titel: 'Eigene Karten', schwerpunkte: [], stationen: [{ id: 'allgemein', titel: 'Allgemein', reihenfolge: 1 }],
};

export type KartenEntwurf = Pick<Karte, 'typ' | 'vorne' | 'lernpfadId' | 'stationId' | 'quelle'>
  & Partial<Pick<Karte, 'hinten' | 'optionen' | 'richtig' | 'elemente' | 'paare' | 'hinweis' | 'bildId' | 'bildHinten' | 'verdeckungen' | 'modus' | 'leitfragen' | 'erwartung' | 'schwerpunkte' | 'fallArt'>>;

export type ErstellErgebnis = { ok: true; karte: Karte } | { ok: false; fehler: string[] };

/** Bereinigt Leerfelder, die für den Kartentyp keine Rolle spielen. */
export function bereinigeEntwurf(e: KartenEntwurf): KartenEntwurf {
  const k: KartenEntwurf = { ...e, vorne: e.vorne.trim() };
  for (const f of ['hinten', 'hinweis'] as const) {
    const w = k[f]?.trim();
    if (w) k[f] = w; else delete k[f];
  }
  if (k.typ !== 'mc') { delete k.optionen; delete k.richtig; }
  if (k.typ !== 'reihenfolge') delete k.elemente;
  if (k.typ !== 'zuordnung') delete k.paare;
  // Bilder gibt es bei jedem Kartentyp (2026-12-11); Rechtecke und Modus nur beim Bild-Verdecken
  if (k.typ !== 'bildverdecken') { delete k.verdeckungen; delete k.modus; }
  if (!k.bildId) delete k.bildId;
  if (k.typ === 'bildverdecken' || !k.bildId || !k.bildHinten) delete k.bildHinten;
  if (k.typ !== 'fall') { delete k.leitfragen; delete k.erwartung; delete k.schwerpunkte; delete k.fallArt; }
  if (k.typ === 'fall') {
    // Leere Leitfragen samt ihren Erwartungen fallen weg; Erwartungspunkte je Zeile
    const paare = (k.leitfragen ?? []).map((l, i) => ({ l: l.trim(), e: (k.erwartung?.[i] ?? []).map((x) => x.trim()).filter(Boolean) }))
      .filter((p) => p.l || p.e.length);
    k.leitfragen = paare.map((p) => p.l);
    k.erwartung = paare.map((p) => p.e);
    if (!k.schwerpunkte?.length) delete k.schwerpunkte;
    if (k.fallArt !== 'reflexion') delete k.fallArt;
  }
  if (k.typ === 'mc') { k.optionen = (k.optionen ?? []).map((o) => o.trim()).filter(Boolean); k.richtig = [...(k.richtig ?? [])].sort((a, b) => a - b); }
  if (k.typ === 'reihenfolge') k.elemente = (k.elemente ?? []).map((x) => x.trim()).filter(Boolean);
  if (k.typ === 'zuordnung') k.paare = (k.paare ?? []).map((p) => ({ element: p.element.trim(), gruppe: p.gruppe.trim() })).filter((p) => p.element && p.gruppe);
  return k;
}

/** Stellt sicher, dass der Lernpfad „Eigene Karten“ existiert, wenn er gebraucht wird. */
async function sichereLernpfad(d: LernDb, lernpfadId: string, stationId: string): Promise<boolean> {
  const lp = await d.lernpfade.get(lernpfadId);
  if (lp) return lp.stationen.some((s) => s.id === stationId);
  if (lernpfadId !== EIGENE_LERNPFAD.id) return false;
  const neu = structuredClone(EIGENE_LERNPFAD);
  if (!neu.stationen.some((s) => s.id === stationId)) return false;
  await d.lernpfade.put(neu);
  return true;
}

/**
 * Legt eine selbst erstellte Karte an: herkunft 'hand', sofort 'geprueft' (Bauauftrag Phase 2 §2).
 * `herkunft`/`status` lassen sich für Glossar-/KI-Übernahmen überschreiben.
 */
export async function erstelleKarte(
  d: LernDb, entwurf: KartenEntwurf, jetzt: Date, art: { herkunft: Herkunft; status: Status } = { herkunft: 'hand', status: 'geprueft' },
): Promise<ErstellErgebnis> {
  const e = bereinigeEntwurf(entwurf);
  const fehler = pruefeKartenInhalt(e);
  if (fehler.length) return { ok: false, fehler };
  if (!(await sichereLernpfad(d, e.lernpfadId, e.stationId))) return { ok: false, fehler: ['Bitte eine gültige Station wählen.'] };
  const karte: Karte = { ...e, id: crypto.randomUUID(), herkunft: art.herkunft, status: art.status, geaendertAm: jetzt.toISOString() };
  await d.karten.add(karte);
  return { ok: true, karte };
}

/** Speichert einen vollständig bearbeiteten Karteninhalt (Editor). */
export async function speichereKarte(d: LernDb, id: string, entwurf: KartenEntwurf, jetzt: Date): Promise<string[]> {
  const alt = await d.karten.get(id);
  if (!alt) return ['Karte nicht gefunden.'];
  const e = bereinigeEntwurf(entwurf);
  const fehler = pruefeKartenInhalt(e);
  if (fehler.length) return fehler;
  if (!(await sichereLernpfad(d, e.lernpfadId, e.stationId))) return ['Bitte eine gültige Station wählen.'];
  const neu: Karte = { id: alt.id, herkunft: alt.herkunft, status: alt.status, geaendertAm: jetzt.toISOString(), bearbeitet: true, ...e };
  for (const f of ['paketId', 'konfliktIds', 'schwaeche', 'schwaecheSeit'] as const) if (alt[f] !== undefined) (neu as unknown as Record<string, unknown>)[f] = alt[f];
  await d.karten.put(neu);
  return [];
}

/** Neue Station in einem vorhandenen Lernpfad anlegen (oder vorhandene gleichen Titels nehmen). */
export async function legeStationAn(d: LernDb, lernpfadId: string, titel: string): Promise<string | null> {
  if (!titel.trim()) return null;
  let id: string | null = null;
  await d.transaction('rw', d.lernpfade, async () => {
    const lp = (await d.lernpfade.get(lernpfadId)) ?? (lernpfadId === EIGENE_LERNPFAD.id ? structuredClone(EIGENE_LERNPFAD) : undefined);
    if (!lp) return;
    id = stationFuer(lp, titel).id;
    await d.lernpfade.put(lp);
  });
  return id;
}

// ---------- Kartenbrowser ----------

export interface KartenFilter {
  /** `${lernpfadId}/${stationId}` */
  station?: string;
  typ?: Kartentyp;
  status?: Status;
  herkunft?: Herkunft;
  konflikt?: boolean;
  schwaeche?: boolean;
  suche?: string;
}

/** Durchsuchbarer Text einer Karte (gefaltet). */
export function karteSuchtext(k: Karte): string {
  return falte([
    k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne, k.hinten ?? '', k.hinweis ?? '', ...(k.optionen ?? []), ...(k.elemente ?? []),
    ...(k.paare ?? []).flatMap((p) => [p.element, p.gruppe]), ...(k.verdeckungen ?? []).map((v) => v.text ?? ''),
  ].join(' \n '));
}

export function filtereKarten(karten: Karte[], f: KartenFilter, suchtext: (k: Karte) => string = karteSuchtext): Karte[] {
  const woerter = f.suche ? falte(f.suche).split(/\s+/).filter(Boolean) : [];
  return karten.filter((k) => {
    if (f.station && `${k.lernpfadId}/${k.stationId}` !== f.station) return false;
    if (f.typ && k.typ !== f.typ) return false;
    if (f.status && k.status !== f.status) return false;
    if (f.herkunft && k.herkunft !== f.herkunft) return false;
    if (f.konflikt && !k.konfliktIds?.length) return false;
    if (f.schwaeche && !k.schwaeche) return false;
    if (woerter.length) {
      const t = suchtext(k);
      if (!woerter.every((w) => t.includes(w))) return false;
    }
    return true;
  });
}

async function aendere(d: LernDb, ids: string[], aenderung: Partial<Karte>, jetzt: Date): Promise<void> {
  const zeit = jetzt.toISOString();
  await d.transaction('rw', d.karten, async () => {
    for (const id of ids) await d.karten.update(id, { ...aenderung, geaendertAm: zeit });
  });
}

/** Sammelaktion: Station ändern (gilt als Bearbeitung → Paket-Re-Import überschreibt nicht). */
export async function stationAendern(d: LernDb, ids: string[], lernpfadId: string, stationId: string, jetzt: Date): Promise<void> {
  await aendere(d, ids, { lernpfadId, stationId, bearbeitet: true }, jetzt);
}

/** Sammelaktion: zurück in die Prüf-Warteschlange. */
export async function zurueckInWarteschlange(d: LernDb, ids: string[], jetzt: Date): Promise<void> {
  await aendere(d, ids, { status: 'vorgeschlagen' }, jetzt);
}
