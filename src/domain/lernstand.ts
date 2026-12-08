import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { z } from 'zod';
import { ladeEinstellungen, schreibeMeta, type LernDb } from '../db/db';
import type { Dokument, Einstellungen, Karte, Konflikt, Lernereignis, Lernpfad, Paket } from '../db/typen';
import { speicherbar, spieleAb } from './fsrs';
import { datumKurz } from './zeit';

// Lernstand-Export/-Import (Bauauftrag §7): Abgleich zwischen Geräten ohne Server.

export const LERNSTAND_FORMAT = 'ota-lernapp-lernstand';

type DokumentMeta = Omit<Dokument, 'daten'> & { datei?: string };

export interface Lernstand {
  format: typeof LERNSTAND_FORMAT;
  version: 1;
  exportiertAm: string;
  geraet: string;
  lernpfade: Lernpfad[];
  karten: Karte[];
  lernereignisse: Lernereignis[];
  konflikte: Konflikt[];
  pakete: Paket[];
  dokumente: DokumentMeta[];
  einstellungen: Einstellungen;
}

const text = z.string().min(1);
const iso = z.iso.datetime({ offset: true });

const karteSchema = z.object({
  id: text, paketId: z.string().optional(), lernpfadId: text, stationId: text,
  typ: z.enum(['basic', 'cloze', 'mc', 'reihenfolge', 'zuordnung']),
  vorne: z.string(), hinten: z.string().optional(),
  optionen: z.array(z.string()).optional(), richtig: z.array(z.number().int().nonnegative()).optional(),
  elemente: z.array(z.string()).optional(),
  paare: z.array(z.object({ element: z.string(), gruppe: z.string() })).optional(),
  quelle: z.object({ dokumentDateiname: z.string(), seiten: z.array(z.number().int().positive()) }),
  hinweis: z.string().optional(), konfliktIds: z.array(z.string()).optional(),
  herkunft: z.enum(['kartenpaket', 'regel', 'hand', 'ki']),
  status: z.enum(['vorgeschlagen', 'geprueft', 'verworfen', 'gemeldet']),
  geaendertAm: iso, bearbeitet: z.boolean().optional(),
});

const lernstandSchema = z.object({
  format: z.literal(LERNSTAND_FORMAT),
  version: z.literal(1),
  exportiertAm: iso,
  geraet: z.string(),
  lernpfade: z.array(z.object({
    id: text, titel: z.string(), schwerpunkte: z.array(z.string()),
    stationen: z.array(z.object({ id: text, titel: z.string(), reihenfolge: z.number() })),
  })),
  karten: z.array(karteSchema),
  lernereignisse: z.array(z.object({
    id: text, karteId: text, abfrageId: text, zeitpunkt: iso,
    bewertung: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    dauerMs: z.number().nonnegative(), geraet: z.string(), storniert: z.string().optional(),
  })),
  konflikte: z.array(z.object({
    id: text, thema: z.string(), aussagen: z.array(z.object({ text: z.string(), seite: z.number() })), aufgeloest: z.string().optional(),
  })),
  pakete: z.array(z.object({
    id: text, titel: z.string(), erstellt: z.string(), dokumentDateiname: z.string(), seiten: z.number(),
    lernpfadId: z.string(), importiertAm: iso,
  })).default([]),
  dokumente: z.array(z.object({
    id: text, titel: z.string(), dateiname: text, seiten: z.number(), sha256: z.string().regex(/^[0-9a-f]{64}$/),
    importiertAm: iso, herkunft: z.enum(['schule', 'haus', 'eigen']), datei: z.string().optional(),
  })).default([]),
  einstellungen: z.object({}).passthrough(),
});

/** Dateiname: lernstand-<geraet>-<datum>.json bzw. .zip */
export function lernstandDateiname(geraet: string, jetzt: Date, zip: boolean): string {
  const g = (geraet || 'geraet').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'geraet';
  return `lernstand-${g}-${datumKurz(jetzt)}.${zip ? 'zip' : 'json'}`;
}

export interface ExportDatei {
  dateiname: string;
  mime: string;
  bytes: Uint8Array;
}

export async function erstelleLernstand(d: LernDb, jetzt: Date): Promise<{ lernstand: Lernstand; dokumente: Dokument[] }> {
  const [lernpfade, karten, lernereignisse, konflikte, pakete, dokumente, einstellungen] = await Promise.all([
    d.lernpfade.toArray(), d.karten.toArray(), d.lernereignisse.orderBy('zeitpunkt').toArray(), d.konflikte.toArray(),
    d.pakete.toArray(), d.dokumente.toArray(), ladeEinstellungen(d),
  ]);
  const lernstand: Lernstand = {
    format: LERNSTAND_FORMAT, version: 1, exportiertAm: jetzt.toISOString(), geraet: einstellungen.geraeteName,
    lernpfade, karten, lernereignisse, konflikte, pakete, einstellungen,
    dokumente: dokumente.map(({ daten: _daten, ...meta }) => meta),
  };
  return { lernstand, dokumente };
}

/** Erzeugt die Exportdatei. Mit PDFs als ZIP (lernstand.json + pdfs/<sha256>.pdf). */
export async function exportiereLernstand(d: LernDb, optionen: { mitPdfs: boolean; jetzt?: Date }): Promise<ExportDatei> {
  const jetzt = optionen.jetzt ?? new Date();
  const { lernstand, dokumente } = await erstelleLernstand(d, jetzt);
  const zip = optionen.mitPdfs && dokumente.length > 0;
  const dateiname = lernstandDateiname(lernstand.geraet, jetzt, zip);
  let ergebnis: ExportDatei;
  if (zip) {
    const inhalt: Zippable = {};
    for (const dok of dokumente) {
      const pfad = `pdfs/${dok.sha256}.pdf`;
      lernstand.dokumente.find((m) => m.id === dok.id)!.datei = pfad;
      inhalt[pfad] = [new Uint8Array(dok.daten), { level: 0 }]; // PDFs sind schon komprimiert
    }
    inhalt['lernstand.json'] = [strToU8(JSON.stringify(lernstand, null, 1)), { level: 6 }];
    ergebnis = { dateiname, mime: 'application/zip', bytes: zipSync(inhalt) };
  } else {
    ergebnis = { dateiname, mime: 'application/json', bytes: strToU8(JSON.stringify(lernstand, null, 1)) };
  }
  await schreibeMeta('letzterExport', jetzt.toISOString(), d);
  return ergebnis;
}

export interface ImportBericht {
  geraet: string;
  ereignisseNeu: number;
  ereignisseVorhanden: number;
  kartenNeu: number;
  kartenAktualisiert: number;
  kartenUnveraendert: number;
  dokumenteNeu: number;
  neuBerechnet: number;
}

export type LernstandImport = ({ ok: true } & ImportBericht) | { ok: false; fehler: string[] };

function lese(bytes: Uint8Array): { ok: true; roh: unknown; pdfs: Record<string, Uint8Array> } | { ok: false; fehler: string[] } {
  const istZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  let jsonText: string;
  let pdfs: Record<string, Uint8Array> = {};
  if (istZip) {
    let dateien: Record<string, Uint8Array>;
    try { dateien = unzipSync(bytes); } catch { return { ok: false, fehler: ['Die ZIP-Datei ist beschädigt.'] }; }
    const json = dateien['lernstand.json'];
    if (!json) return { ok: false, fehler: ['In der ZIP-Datei fehlt „lernstand.json“.'] };
    jsonText = strFromU8(json);
    pdfs = dateien;
  } else {
    jsonText = strFromU8(bytes);
  }
  try {
    return { ok: true, roh: JSON.parse(jsonText), pdfs };
  } catch {
    return { ok: false, fehler: ['Die Datei ist keine gültige JSON-Datei (vielleicht beschädigt oder unvollständig).'] };
  }
}

export function pruefeLernstand(roh: unknown): { ok: true; lernstand: Lernstand } | { ok: false; fehler: string[] } {
  if (typeof roh !== 'object' || roh === null || (roh as { format?: unknown }).format !== LERNSTAND_FORMAT) {
    return { ok: false, fehler: ['Die Datei ist kein Lernstand der OTA-Lern-App. (Kartenpakete importierst du in der Bibliothek.)'] };
  }
  const r = lernstandSchema.safeParse(roh);
  if (r.success) return { ok: true, lernstand: r.data as unknown as Lernstand };
  return {
    ok: false,
    fehler: r.error.issues.slice(0, 10).map((i) => `${i.path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`)).join('').replace(/^\./, '') || 'Datei'}: ${i.code === 'invalid_type' && i.input === undefined ? 'fehlt' : 'ungültig'}`),
  };
}

/**
 * Vereinigt einen Lernstand mit dem lokalen (idempotent):
 * Ereignisse per id vereinigen, bei Karten gewinnt die jüngere Änderung, FSRS-Zustände betroffener
 * Abfragen werden durch Abspielen aller Ereignisse neu berechnet. Lokale Einstellungen bleiben.
 */
export async function importiereLernstand(d: LernDb, bytes: Uint8Array): Promise<LernstandImport> {
  const gelesen = lese(bytes);
  if (!gelesen.ok) return gelesen;
  const pruefung = pruefeLernstand(gelesen.roh);
  if (!pruefung.ok) return pruefung;
  const ls = pruefung.lernstand;
  const b: ImportBericht = { geraet: ls.geraet, ereignisseNeu: 0, ereignisseVorhanden: 0, kartenNeu: 0, kartenAktualisiert: 0,
    kartenUnveraendert: 0, dokumenteNeu: 0, neuBerechnet: 0 };

  await d.transaction('rw', [d.lernpfade, d.karten, d.lernereignisse, d.fsrs, d.konflikte, d.pakete, d.dokumente], async () => {
    // Lernpfade: fehlende anlegen, fehlende Stationen ergänzen
    for (const lp of ls.lernpfade) {
      const alt = await d.lernpfade.get(lp.id);
      if (!alt) { await d.lernpfade.add(lp); continue; }
      const fehlend = lp.stationen.filter((s) => !alt.stationen.some((a) => a.id === s.id));
      if (fehlend.length) await d.lernpfade.put({ ...alt, stationen: [...alt.stationen, ...fehlend].sort((x, y) => x.reihenfolge - y.reihenfolge) });
    }
    // Konflikte
    for (const k of ls.konflikte) {
      const alt = await d.konflikte.get(k.id);
      if (!alt) await d.konflikte.add(k);
      else if (k.aufgeloest && !alt.aufgeloest) await d.konflikte.put({ ...alt, aufgeloest: k.aufgeloest });
    }
    // Pakete
    for (const p of ls.pakete) {
      const alt = await d.pakete.get(p.id);
      if (!alt || alt.importiertAm < p.importiertAm) await d.pakete.put(p);
    }
    // Karten: jüngere Änderung gewinnt
    const alteKarten = await d.karten.bulkGet(ls.karten.map((k) => k.id));
    for (let i = 0; i < ls.karten.length; i++) {
      const neu = ls.karten[i]!;
      const alt = alteKarten[i];
      if (!alt) { await d.karten.add(neu); b.kartenNeu++; }
      else if (neu.geaendertAm > alt.geaendertAm) { await d.karten.put(neu); b.kartenAktualisiert++; }
      else b.kartenUnveraendert++;
    }
    // Lernereignisse: per id vereinigen (nur anhängen)
    const vorhanden = await d.lernereignisse.bulkGet(ls.lernereignisse.map((e) => e.id));
    const neueEreignisse = ls.lernereignisse.filter((_, i) => !vorhanden[i]);
    b.ereignisseNeu = neueEreignisse.length;
    b.ereignisseVorhanden = ls.lernereignisse.length - neueEreignisse.length;
    if (neueEreignisse.length) await d.lernereignisse.bulkAdd(neueEreignisse);
    // FSRS-Zustände betroffener Abfragen aus allen Ereignissen neu berechnen
    const betroffen = [...new Set(neueEreignisse.map((e) => e.abfrageId))];
    for (const abfrageId of betroffen) {
      const alle = await d.lernereignisse.where('abfrageId').equals(abfrageId).toArray();
      const card = spieleAb(alle);
      if (card) await d.fsrs.put({ abfrageId, karteId: alle[0]!.karteId, card: speicherbar(card) });
      else await d.fsrs.delete(abfrageId);
    }
    b.neuBerechnet = betroffen.length;
    // Dokumente (nur aus ZIP mit PDF-Inhalt); vorhandene Dateinamen werden nicht überschrieben
    for (const meta of ls.dokumente) {
      if (!meta.datei || !gelesen.pdfs[meta.datei]) continue;
      if (await d.dokumente.where('dateiname').equals(meta.dateiname).count()) continue;
      const bytesPdf = gelesen.pdfs[meta.datei]!;
      const { datei: _datei, ...rest } = meta;
      const id = (await d.dokumente.get(meta.id)) ? crypto.randomUUID() : meta.id;
      await d.dokumente.add({ ...rest, id, daten: bytesPdf.slice().buffer as ArrayBuffer });
      b.dokumenteNeu++;
    }
  });
  return { ok: true, ...b };
}

/** Alles löschen: leert alle Tabellen (Datenbank bleibt geöffnet). */
export async function allesLoeschen(d: LernDb): Promise<void> {
  await d.transaction('rw', d.tables, async () => {
    for (const t of d.tables) await t.clear();
  });
}
