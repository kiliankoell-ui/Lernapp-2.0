// Lerngruppe ohne Server (Phase 3, M21): eigene Karten als Kartenpaket v1 teilen.
// Das Paket enthält nur Karteninhalte – keinen Lernstand (Ereignisse, FSRS), keine Flags (schwaeche, status,
// bearbeitet), keine Aufnahmen und keine PDFs, nur Seitenverweise. Bilder reisen als data:-URL; sind Bilder dabei,
// wird die JSON-Datei in ein ZIP gepackt (Base64-Bilder lassen sich gut komprimieren).
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { ladeEinstellungen, leseMeta, schreibeMeta, type LernDb } from '../db/db';
import type { Karte, Lernpfad } from '../db/typen';
import { kartenpaketSchema, type Kartenpaket } from './kartenpaket';
import { kurzHash } from './regelimport';
import { stationsSchwerpunkte } from './schwerpunkte';

export const TEILEN_HINWEIS = 'Nur eigene Karten teilen. Folieninhalte der Schule nicht weitergeben, wenn das nicht erlaubt ist.';

export interface TeilDatei {
  dateiname: string;
  mime: string;
  bytes: Uint8Array;
}

export interface TeilErgebnis {
  datei: TeilDatei;
  paketId: string;
  karten: number;
  /** Karten, die so nicht in ein Paket passen (z. B. Frage ohne Antwort) */
  ausgelassen: number;
}

/** Zufällige, nur lokal gespeicherte Geräte-Kennung: macht die Paket-ID je Gerät eindeutig. */
async function geraeteKennung(d: LernDb): Promise<string> {
  const vorhanden = await leseMeta<string>('geraeteKennung', d);
  if (vorhanden) return vorhanden;
  const neu = crypto.randomUUID();
  await schreibeMeta('geraeteKennung', neu, d);
  return neu;
}

const titelSchluessel = (titel: string) => titel.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Stabile Paket-ID: gleiches Gerät + gleicher Titel = dasselbe Paket. Wer erneut teilt, aktualisiert so beim
 * Empfänger dasselbe Paket (Karten-IDs bleiben die Karten-IDs des Absenders).
 */
export async function teilPaketId(d: LernDb, titel: string): Promise<string> {
  return `geteilt-${kurzHash(`${await geraeteKennung(d)}|${titelSchluessel(titel)}`)}`;
}

export function dateiSlug(titel: string): string {
  return titel.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'karten';
}

function zuDatenUrl(mime: string, daten: ArrayBuffer): string {
  const bytes = new Uint8Array(daten);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

type PaketKarte = Kartenpaket['karten'][number];

async function paketKarte(d: LernDb, k: Karte, station: string): Promise<Record<string, unknown> | null> {
  const basis: Record<string, unknown> = {
    id: k.id, station, typ: k.typ, vorne: k.vorne,
    quelle: { seiten: k.quelle.seiten, dokumentDateiname: k.quelle.dokumentDateiname ?? '' },
  };
  if (k.hinten) basis.hinten = k.hinten;
  if (k.hinweis) basis.hinweis = k.hinweis;
  if (k.stufe) basis.stufe = k.stufe;
  if (k.hintergrund) basis.hintergrund = k.hintergrund;
  if (k.wortherkunft) basis.wortherkunft = k.wortherkunft;
  if (k.quellen?.length) basis.quellen = k.quellen.filter((q) => q.url.startsWith('https://'));
  // Bild bei anderen Kartentypen (2026-12-11): fehlt es auf dem Gerät, geht die Karte ohne Bild mit
  if (k.typ !== 'bildverdecken' && k.bildId) {
    const bild = await d.bilder.get(k.bildId);
    if (bild) { basis.bild = zuDatenUrl(bild.mime, bild.daten); if (k.bildHinten) basis.bildHinten = true; }
  }
  switch (k.typ) {
    case 'mc': return { ...basis, optionen: k.optionen, richtig: k.richtig };
    case 'reihenfolge': return { ...basis, elemente: k.elemente };
    case 'zuordnung': return { ...basis, paare: k.paare };
    case 'bildverdecken': {
      const bild = k.bildId ? await d.bilder.get(k.bildId) : undefined;
      if (!bild) return null;
      return { ...basis, bild: zuDatenUrl(bild.mime, bild.daten), verdeckungen: k.verdeckungen, modus: k.modus ?? 'eins' };
    }
    case 'fall': {
      const f: Record<string, unknown> = { ...basis, situation: k.vorne, leitfragen: k.leitfragen, erwartung: k.erwartung };
      if (k.schwerpunkte?.length) f.schwerpunkte = k.schwerpunkte;
      if (k.fallArt === 'reflexion') f.fallArt = 'reflexion';
      return f;
    }
    default: return basis;
  }
}

/** Baut das Paket-Objekt (ohne Datei). Ungeeignete Karten fallen heraus und werden gezählt. */
export async function baueTeilpaket(
  d: LernDb, optionen: { karteIds: string[]; titel: string; autor: string; jetzt: Date },
): Promise<{ paket: Kartenpaket; ausgelassen: number } | null> {
  const titel = optionen.titel.trim() || 'Geteilte Karten';
  const alle = (await d.karten.bulkGet(optionen.karteIds)).filter((k): k is Karte => !!k && k.status !== 'verworfen');
  if (!alle.length) return null;
  const lernpfade = await d.lernpfade.toArray();
  const lpReihe = new Map(lernpfade.map((lp, i) => [lp.id, i]));

  // Stationen: je (Lernpfad, Station) der Karten eine; Name mit Lernpfad, wenn Karten aus mehreren Lernpfaden kommen
  const quellPfade = new Set(alle.map((k) => k.lernpfadId));
  const stationen = new Map<string, { id: string; titel: string; reihe: [number, number]; schwerpunkte?: number[] }>();
  for (const k of alle) {
    const id = `${k.lernpfadId}/${k.stationId}`;
    if (stationen.has(id)) continue;
    const lp: Lernpfad | undefined = lernpfade.find((x) => x.id === k.lernpfadId);
    const st = lp?.stationen.find((s) => s.id === k.stationId);
    const name = st?.titel ?? k.stationId;
    const sp = lp && st ? stationsSchwerpunkte(lp, st) : [];
    stationen.set(id, {
      id, titel: quellPfade.size > 1 && lp ? `${lp.titel} › ${name}` : name,
      reihe: [lpReihe.get(k.lernpfadId) ?? 999, st?.reihenfolge ?? 999],
      ...(sp.length ? { schwerpunkte: sp } : {}),
    });
  }
  const stationsListe = [...stationen.values()]
    .sort((a, b) => a.reihe[0] - b.reihe[0] || a.reihe[1] - b.reihe[1] || a.titel.localeCompare(b.titel))
    .map((s, i) => ({ id: s.id, titel: s.titel, reihenfolge: i + 1, ...(s.schwerpunkte ? { schwerpunkte: s.schwerpunkte } : {}) }));

  // Gemeinsame Unterlage: die häufigste; Seitenzahl = höchste vorkommende Seite
  const zaehler = new Map<string, number>();
  for (const k of alle) if (k.quelle.dokumentDateiname) zaehler.set(k.quelle.dokumentDateiname, (zaehler.get(k.quelle.dokumentDateiname) ?? 0) + 1);
  const haeufigste = [...zaehler.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const dok = haeufigste ? await d.dokumente.where('dateiname').equals(haeufigste).first() : undefined;
  const maxSeite = Math.max(1, dok?.seiten ?? 0, ...alle.filter((k) => k.quelle.dokumentDateiname === haeufigste).flatMap((k) => k.quelle.seiten));

  const karten: Record<string, unknown>[] = [];
  for (const k of alle) {
    const pk = await paketKarte(d, k, `${k.lernpfadId}/${k.stationId}`);
    if (pk) karten.push(pk);
  }
  const paketId = await teilPaketId(d, titel);
  const roh = (liste: Record<string, unknown>[]) => ({
    format: 'ota-lernapp-kartenpaket', version: 1,
    paket: {
      id: paketId, titel, erstellt: optionen.jetzt.toISOString().slice(0, 10),
      ...(optionen.autor.trim() ? { autor: optionen.autor.trim().slice(0, 80) } : {}),
      ...(haeufigste ? { quelle: { dokumentDateiname: haeufigste, seiten: maxSeite } } : {}),
    },
    lernpfad: { id: paketId, titel, schwerpunkte: [], stationen: stationsListe.filter((s) => liste.some((k) => k.station === s.id)) },
    konflikte: [],
    karten: liste,
  });

  // Karten, die das Paketschema nicht erfüllen (z. B. Frage ohne Antwort, Lückentext ohne Lücke), fallen heraus.
  let liste = karten;
  for (let runde = 0; runde < 3 && liste.length; runde++) {
    const r = kartenpaketSchema.safeParse(roh(liste));
    if (r.success) return { paket: r.data, ausgelassen: alle.length - liste.length };
    const schlecht = new Set(r.error.issues.filter((i) => i.path[0] === 'karten' && typeof i.path[1] === 'number').map((i) => i.path[1] as number));
    if (!schlecht.size) break;
    liste = liste.filter((_, i) => !schlecht.has(i));
  }
  return null;
}

/** Erzeugt die Datei zum Teilen (JSON, mit Bildern ZIP). */
export async function teileKarten(
  d: LernDb, optionen: { karteIds: string[]; titel: string; autor?: string; jetzt: Date },
): Promise<TeilErgebnis | null> {
  const autor = optionen.autor ?? (await ladeEinstellungen(d)).geraeteName;
  const r = await baueTeilpaket(d, { ...optionen, autor });
  if (!r) return null;
  const json = JSON.stringify(r.paket, null, 1);
  const name = `${dateiSlug(r.paket.paket.titel)}.kartenpaket`;
  const mitBildern = r.paket.karten.some((k: PaketKarte) => !!k.bild);
  const datei: TeilDatei = mitBildern
    ? { dateiname: `${name}.zip`, mime: 'application/zip', bytes: zipSync({ [`${name}.json`]: strToU8(json) }) }
    : { dateiname: `${name}.json`, mime: 'application/json', bytes: strToU8(json) };
  return { datei, paketId: r.paket.paket.id, karten: r.paket.karten.length, ausgelassen: r.ausgelassen };
}

/** Text eines Kartenpakets aus JSON- oder ZIP-Bytes (ZIP: erste *.json-Datei). */
export function kartenpaketText(bytes: Uint8Array): { ok: true; text: string } | { ok: false; fehler: string } {
  const istZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!istZip) return { ok: true, text: strFromU8(bytes) };
  let dateien: Record<string, Uint8Array>;
  try { dateien = unzipSync(bytes); } catch { return { ok: false, fehler: 'Die ZIP-Datei ist beschädigt.' }; }
  const eintrag = Object.keys(dateien).sort().find((n) => /\.json$/i.test(n) && !n.includes('/'));
  if (!eintrag) return { ok: false, fehler: 'In der ZIP-Datei steckt kein Kartenpaket (.json).' };
  return { ok: true, text: strFromU8(dateien[eintrag]!) };
}
