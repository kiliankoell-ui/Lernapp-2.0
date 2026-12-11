import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { z } from 'zod';
import { ladeEinstellungen, leseMeta, schreibeMeta, type LernDb } from '../db/db';
import type { Bild, Dokument, Einstellungen, GlossarEintrag, Karte, Konflikt, Lernereignis, Lernpfad, Modul, Paket, Probeklausur, Pruefung, Simulation, Ablaufplan } from '../db/typen';
import { dateiendung } from './bilder';
import { speicherbar, spieleAb } from './fsrs';
import { verdeckungSchema } from './kartenpaket';
import { datumKurz } from './zeit';

// Lernstand-Export/-Import (Bauauftrag §7): Abgleich zwischen Geräten ohne Server.

export const LERNSTAND_FORMAT = 'ota-lernapp-lernstand';

type DokumentMeta = Omit<Dokument, 'daten'> & { datei?: string };
type BildMeta = Omit<Bild, 'daten'> & { datei: string };

export interface Lernstand {
  format: typeof LERNSTAND_FORMAT;
  /** 1 = Phase 1; 2 = Phase 2 (Bilder, Glossar, Prüfungen, Probeklausuren). Version 1 bleibt lesbar. */
  version: 1 | 2;
  exportiertAm: string;
  geraet: string;
  lernpfade: Lernpfad[];
  /** Module und Themen (2026-12-11) */
  module: Modul[];
  karten: Karte[];
  lernereignisse: Lernereignis[];
  konflikte: Konflikt[];
  pakete: Paket[];
  dokumente: DokumentMeta[];
  einstellungen: Einstellungen;
  bilder: BildMeta[];
  glossar: GlossarEintrag[];
  pruefungen: Pruefung[];
  probeklausuren: Probeklausur[];
  simulationen: Simulation[];
  ablaufplaene: Ablaufplan[];
}

/** Kartentypen, die diese App-Version kennt. Unbekannte (neuere App) überspringt der Import, statt abzulehnen. */
const KARTENTYPEN = ['basic', 'cloze', 'mc', 'reihenfolge', 'zuordnung', 'bildverdecken', 'fall'] as const;
const text = z.string().min(1);
const spNummer = z.number().int().min(1).max(8);
const iso = z.iso.datetime({ offset: true });

const karteSchema = z.object({
  id: text, paketId: z.string().optional(), lernpfadId: text, stationId: text,
  typ: z.enum(KARTENTYPEN),
  vorne: z.string(), hinten: z.string().optional(),
  optionen: z.array(z.string()).optional(), richtig: z.array(z.number().int().nonnegative()).optional(),
  elemente: z.array(z.string()).optional(),
  paare: z.array(z.object({ element: z.string(), gruppe: z.string() })).optional(),
  quelle: z.object({ dokumentDateiname: z.string(), seiten: z.array(z.number().int().positive()) }),
  hinweis: z.string().optional(), konfliktIds: z.array(z.string()).optional(),
  herkunft: z.enum(['kartenpaket', 'regel', 'hand', 'ki']),
  status: z.enum(['vorgeschlagen', 'geprueft', 'verworfen', 'gemeldet']),
  geaendertAm: iso, bearbeitet: z.boolean().optional(),
  schwaeche: z.boolean().optional(), schwaecheSeit: iso.optional(),
  bildId: z.string().optional(), verdeckungen: z.array(verdeckungSchema).optional(), modus: z.enum(['eins', 'alle']).optional(), bildHinten: z.boolean().optional(),
  regel: z.object({ name: z.string(), muster: z.string() }).optional(),
  leitfragen: z.array(z.string()).optional(), erwartung: z.array(z.array(z.string())).optional(),
  schwerpunkte: z.array(spNummer).optional(),
  fallArt: z.enum(['muendlich', 'reflexion']).optional(),
  stufe: z.enum(['basis', 'vertiefung']).optional(), hintergrund: z.string().optional(), wortherkunft: z.string().optional(),
  quellen: z.array(z.object({ titel: z.string(), url: z.string() })).optional(),
});

const simulationSchema = z.object({
  id: text, art: z.enum(['muendlich', 'reflexion', 'ablaufplan', 'fallvorstellung']), titel: z.string(),
  begonnenAm: iso, beendetAm: iso, dauerMin: z.number(), pruefungId: z.string().optional(), schwerpunkte: z.array(spNummer),
  fragen: z.array(z.object({
    karteId: z.string(), leitfrage: z.number(), antwort: z.string().optional(), genannt: z.array(z.number().int().nonnegative()),
    erwartungen: z.number(), zeitMs: z.number(),
  })),
  ablaufplanId: z.string().optional(),
  vergleich: z.array(z.object({ abschnitt: z.string(), fehlend: z.array(z.string()), ueberzaehlig: z.array(z.string()), treffer: z.number(), muster: z.number() })).optional(),
  anteil: z.number(), geaendertAm: iso,
});

const ablaufplanSchema = z.object({
  id: text, titel: z.string(), eingriff: z.string(), muster: z.boolean(), art: z.enum(['ablaufplan', 'fallvorstellung']),
  abschnitte: z.array(z.object({ id: z.string(), titel: z.string(),
    zeilen: z.array(z.object({ id: z.string(), text: z.string(), karteId: z.string().optional() })) })),
  geaendertAm: iso, geloescht: z.boolean().optional(),
});

const lernstandSchema = z.object({
  format: z.literal(LERNSTAND_FORMAT),
  version: z.union([z.literal(1), z.literal(2)]),
  exportiertAm: iso,
  geraet: z.string(),
  lernpfade: z.array(z.object({
    id: text, titel: z.string(), schwerpunkte: z.array(z.union([spNummer, z.string()])),
    stationen: z.array(z.object({ id: text, titel: z.string(), reihenfolge: z.number(), schwerpunkte: z.array(spNummer).optional() })),
    geaendertAm: iso.optional(),
    modulId: z.string().optional(), eigenerTitel: z.boolean().optional(), zusammengelegtIn: z.string().optional(),
  })),
  module: z.array(z.object({
    id: text, titel: z.string(), schwerpunkte: z.array(spNummer).optional(), geaendertAm: iso, geloescht: z.boolean().optional(),
  })).default([]),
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
    lernpfadId: z.string(), importiertAm: iso, autor: z.string().optional(),
  })).default([]),
  dokumente: z.array(z.object({
    id: text, titel: z.string(), dateiname: text, seiten: z.number(), sha256: z.string().regex(/^[0-9a-f]{64}$/),
    importiertAm: iso, herkunft: z.enum(['schule', 'haus', 'eigen']), datei: z.string().optional(),
    schwerpunkte: z.array(spNummer).optional(), lernpfadId: z.string().optional(),
  })).default([]),
  einstellungen: z.object({}).passthrough(),
  bilder: z.array(z.object({
    id: text, mime: z.enum(['image/webp', 'image/jpeg', 'image/png']), breite: z.number(), hoehe: z.number(), erstelltAm: iso, datei: text,
  })).default([]),
  glossar: z.array(z.object({
    id: text, deutsch: z.string(), fachbegriff: z.string(), seiten: z.array(z.number()), dokumentDateiname: z.string().optional(), geaendertAm: iso,
    karteIds: z.array(z.string()).optional(), bearbeitet: z.boolean().optional(), geloescht: z.boolean().optional(),
  })).default([]),
  pruefungen: z.array(z.object({
    id: text, titel: z.string(), art: z.enum(['schulklausur', 'zwischenpruefung', 'staatlich_schriftlich', 'staatlich_muendlich', 'staatlich_praktisch', 'sonstige']),
    datum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), uhrzeit: z.string().optional(), ort: z.string().optional(), notiz: z.string().optional(),
    stationIds: z.array(z.string()), ergebnis: z.string().optional(), geaendertAm: iso, geloescht: z.boolean().optional(),
    schwerpunkte: z.array(spNummer).optional(), klausur: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    themen: z.array(z.string()).optional(),
  })).default([]),
  probeklausuren: z.array(z.object({
    id: text, pruefungId: z.string().optional(), titel: z.string(), begonnenAm: iso, abgegebenAm: iso, zeitlimitMin: z.number(),
    fragen: z.array(z.object({
      karteId: text, stationKey: z.string(), typ: z.string(),
      punkte: z.number(), ergebnis: z.enum(['richtig', 'teilweise', 'falsch']), markiert: z.boolean().optional(),
    })),
    punkte: z.number(), maxPunkte: z.number(), prozent: z.number(), note: z.number(), geaendertAm: iso,
  })).default([]),
  /** Phase 3: Prüfungssimulationen (ohne Aufnahmen – die bleiben immer auf dem Gerät) */
  simulationen: z.array(simulationSchema).default([]),
  /** Phase 3: Ablaufpläne und Fallvorstellungen (fiktiv) */
  ablaufplaene: z.array(ablaufplanSchema).default([]),
});

/** Dateiname: lernstand-<geraet>-<JJJJ-MM-TT-HHmm>.json bzw. .zip (Zeit, damit mehrere Exporte am Tag unterscheidbar sind) */
export function lernstandDateiname(geraet: string, jetzt: Date, zip: boolean): string {
  const g = (geraet || 'geraet').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'geraet';
  const zeit = `${String(jetzt.getHours()).padStart(2, '0')}${String(jetzt.getMinutes()).padStart(2, '0')}`;
  return `lernstand-${g}-${datumKurz(jetzt)}-${zeit}.${zip ? 'zip' : 'json'}`;
}

export interface ExportDatei {
  dateiname: string;
  mime: string;
  bytes: Uint8Array;
}

export const bildPfad = (b: Pick<Bild, 'id' | 'mime'>) => `bilder/${encodeURIComponent(b.id)}.${dateiendung(b.mime)}`;

export async function erstelleLernstand(d: LernDb, jetzt: Date): Promise<{ lernstand: Lernstand; dokumente: Dokument[]; bilder: Bild[] }> {
  // Bewusst NICHT exportiert: aufnahmen (bleiben auf dem Gerät), regelfeedback, KI-Daten, meta (Phase 3 §2)
  const [lernpfade, module, karten, lernereignisse, konflikte, pakete, dokumente, einstellungen, bilder, glossar, pruefungen, probeklausuren, simulationen, ablaufplaene] = await Promise.all([
    d.lernpfade.toArray(), d.module.toArray(), d.karten.toArray(), d.lernereignisse.orderBy('zeitpunkt').toArray(), d.konflikte.toArray(),
    d.pakete.toArray(), d.dokumente.toArray(), ladeEinstellungen(d), d.bilder.toArray(), d.glossar.toArray(), d.pruefungen.toArray(),
    d.probeklausuren.toArray(), d.simulationen.toArray(), d.ablaufplaene.toArray(),
  ]);
  const lernstand: Lernstand = {
    format: LERNSTAND_FORMAT, version: 2, exportiertAm: jetzt.toISOString(), geraet: einstellungen.geraeteName,
    lernpfade, module, karten, lernereignisse, konflikte, pakete, einstellungen, glossar, pruefungen, probeklausuren, simulationen, ablaufplaene,
    dokumente: dokumente.map(({ daten: _daten, ...meta }) => meta),
    bilder: bilder.map(({ daten: _daten, ...meta }) => ({ ...meta, datei: bildPfad(meta) })),
  };
  return { lernstand, dokumente, bilder };
}

/**
 * Erzeugt die Exportdatei. Mit PDFs oder Bildern als ZIP (lernstand.json + pdfs/<sha256>.pdf +
 * bilder/<id>.webp). Bilder gehören zu Karten und kommen deshalb immer mit.
 */
/** Merkt den Zeitpunkt der letzten Sicherung (für die Sicherungs-Erinnerung). */
export async function merkeExport(jetzt: Date, d: LernDb): Promise<void> {
  await schreibeMeta('letzterExport', jetzt.toISOString(), d);
}

export async function exportiereLernstand(d: LernDb, optionen: { mitPdfs: boolean; jetzt?: Date; merken?: boolean }): Promise<ExportDatei> {
  const jetzt = optionen.jetzt ?? new Date();
  const { lernstand, dokumente, bilder } = await erstelleLernstand(d, jetzt);
  const zip = (optionen.mitPdfs && dokumente.length > 0) || bilder.length > 0;
  const dateiname = lernstandDateiname(lernstand.geraet, jetzt, zip);
  let ergebnis: ExportDatei;
  if (zip) {
    const inhalt: Zippable = {};
    for (const b of bilder) inhalt[bildPfad(b)] = [new Uint8Array(b.daten), { level: 0 }];
    if (optionen.mitPdfs) for (const dok of dokumente) {
      const pfad = `pdfs/${dok.sha256}.pdf`;
      lernstand.dokumente.find((m) => m.id === dok.id)!.datei = pfad;
      inhalt[pfad] = [new Uint8Array(dok.daten), { level: 0 }]; // PDFs sind schon komprimiert
    }
    inhalt['lernstand.json'] = [strToU8(JSON.stringify(lernstand, null, 1)), { level: 6 }];
    ergebnis = { dateiname, mime: 'application/zip', bytes: zipSync(inhalt) };
  } else {
    ergebnis = { dateiname, mime: 'application/json', bytes: strToU8(JSON.stringify(lernstand, null, 1)) };
  }
  // merken: false = nur vorbereiten (Schnell-Sicherung auf „Heute“); gemerkt wird erst nach dem Teilen/Speichern
  if (optionen.merken !== false) await merkeExport(jetzt, d);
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
  bilderNeu: number;
  /** Zusammenfassung je Art (Phase 3, M17): neu / aktualisiert / unverändert */
  arten: ImportArt[];
  /** Hinweis (blockiert nicht), z. B. wenn die Datei älter ist als der letzte Import vom selben Gerät */
  warnung?: string;
}

export interface ImportArt {
  art: string;
  neu: number;
  aktualisiert: number;
  unveraendert: number;
}

/** meta-Schlüssel: je Quellgerät der Exportzeitpunkt des jüngsten importierten Lernstands (lokal, nicht exportiert) */
export const META_LETZTE_IMPORTE = 'letzteImporte';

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

export function pruefeLernstand(roh: unknown): { ok: true; lernstand: Lernstand; uebersprungen: number } | { ok: false; fehler: string[] } {
  if (typeof roh !== 'object' || roh === null || (roh as { format?: unknown }).format !== LERNSTAND_FORMAT) {
    return { ok: false, fehler: ['Die Datei ist kein Lernstand der OTA-Lern-App. (Kartenpakete importierst du in der Bibliothek.)'] };
  }
  // Tolerant (Phase 3): Karten eines unbekannten Typs (aus einer neueren App-Version) werden übersprungen,
  // statt die ganze Datei abzulehnen. Ihre Lernereignisse bleiben (sie schaden nicht und fehlen sonst später).
  let uebersprungen = 0;
  const karten = (roh as { karten?: unknown }).karten;
  if (Array.isArray(karten)) {
    const bekannt = karten.filter((k) => !(k && typeof k === 'object' && typeof (k as { typ?: unknown }).typ === 'string'
      && !(KARTENTYPEN as readonly string[]).includes((k as { typ: string }).typ)));
    uebersprungen = karten.length - bekannt.length;
    roh = { ...(roh as object), karten: bekannt };
  }
  const r = lernstandSchema.safeParse(roh);
  if (r.success) return { ok: true, lernstand: r.data as unknown as Lernstand, uebersprungen };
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
    kartenUnveraendert: 0, dokumenteNeu: 0, neuBerechnet: 0, bilderNeu: 0, arten: [] };
  const zaehler = new Map<string, ImportArt>();
  const zaehle = (art: string, wie: 'neu' | 'aktualisiert' | 'unveraendert') => {
    const z = zaehler.get(art) ?? { art, neu: 0, aktualisiert: 0, unveraendert: 0 };
    z[wie]++;
    zaehler.set(art, z);
  };
  const importe = (await leseMeta<Record<string, string>>(META_LETZTE_IMPORTE, d)) ?? {};
  const bisher = importe[ls.geraet];
  if (bisher && ls.exportiertAm < bisher) {
    b.warnung = `Diese Datei von „${ls.geraet || 'unbekanntes Gerät'}“ ist älter als der zuletzt von dort importierte Lernstand. `
      + 'Es geht nichts verloren, aber neuere Fortschritte fehlen darin vielleicht – nimm lieber den neuesten Export.';
  }

  if (pruefung.uebersprungen) {
    b.warnung = [b.warnung, `${pruefung.uebersprungen} ${pruefung.uebersprungen === 1 ? 'Karte hat' : 'Karten haben'} einen Kartentyp, den diese App-Version `
      + 'noch nicht kennt, und wurde übersprungen. Aktualisiere die App und importiere die Datei noch einmal.'].filter(Boolean).join(' ');
  }
  await d.transaction('rw', [d.lernpfade, d.module, d.karten, d.lernereignisse, d.fsrs, d.konflikte, d.pakete, d.dokumente, d.bilder, d.glossar, d.pruefungen, d.probeklausuren, d.simulationen, d.ablaufplaene], async () => {
    for (const s of ls.simulationen) {
      const alt = await d.simulationen.get(s.id);
      if (!alt || s.geaendertAm > alt.geaendertAm) { await d.simulationen.put(s); zaehle('Simulationen', alt ? 'aktualisiert' : 'neu'); }
      else zaehle('Simulationen', 'unveraendert');
    }
    for (const a of ls.ablaufplaene) {
      const alt = await d.ablaufplaene.get(a.id);
      if (!alt || a.geaendertAm > alt.geaendertAm) { await d.ablaufplaene.put(a); zaehle('Ablaufpläne', alt ? 'aktualisiert' : 'neu'); }
      else zaehle('Ablaufpläne', 'unveraendert');
    }
    for (const pk of ls.probeklausuren) {
      const alt = await d.probeklausuren.get(pk.id);
      if (!alt || pk.geaendertAm > alt.geaendertAm) { await d.probeklausuren.put(pk); zaehle('Probeklausuren', alt ? 'aktualisiert' : 'neu'); }
      else zaehle('Probeklausuren', 'unveraendert');
    }
    // Prüfungen: jüngere Änderung gewinnt (auch Löschmarkierungen)
    for (const p of ls.pruefungen) {
      const alt = await d.pruefungen.get(p.id);
      if (!alt || p.geaendertAm > alt.geaendertAm) { await d.pruefungen.put(p); zaehle('Prüfungstermine', alt ? 'aktualisiert' : 'neu'); }
      else zaehle('Prüfungstermine', 'unveraendert');
    }
    // Bilder (Bild-Verdecken): fehlende per id übernehmen
    for (const meta of ls.bilder) {
      const bytesBild = gelesen.pdfs[meta.datei];
      if (!bytesBild) continue;
      if (await d.bilder.get(meta.id)) { zaehle('Bilder', 'unveraendert'); continue; }
      const { datei: _datei, ...rest } = meta;
      await d.bilder.add({ ...rest, daten: bytesBild.slice().buffer as ArrayBuffer });
      b.bilderNeu++;
      zaehle('Bilder', 'neu');
    }
    // Glossar: jüngere Änderung gewinnt, Seiten vereinigen
    for (const g of ls.glossar) {
      const alt = await d.glossar.get(g.id);
      if (!alt) { await d.glossar.add(g); zaehle('Glossar', 'neu'); }
      else {
        const seiten = [...new Set([...alt.seiten, ...g.seiten])].sort((x, y) => x - y);
        const basis = g.geaendertAm > alt.geaendertAm ? g : alt;
        const karteIds = [...new Set([...(alt.karteIds ?? []), ...(g.karteIds ?? [])])];
        const neuKarten = karteIds.length !== (alt.karteIds?.length ?? 0);
        if (seiten.length !== alt.seiten.length || basis !== alt || neuKarten) {
          await d.glossar.put({ ...basis, seiten, ...(karteIds.length ? { karteIds } : {}) });
          zaehle('Glossar', 'aktualisiert');
        }
        else zaehle('Glossar', 'unveraendert');
      }
    }
    // Module: jüngere Änderung gewinnt (auch Löschmarkierungen)
    for (const m of ls.module) {
      const alt = await d.module.get(m.id);
      if (!alt || m.geaendertAm > alt.geaendertAm) { await d.module.put(m); zaehle('Module', alt ? 'aktualisiert' : 'neu'); }
      else zaehle('Module', 'unveraendert');
    }
    // Lernpfade: fehlende anlegen, fehlende Stationen ergänzen
    for (const lp of ls.lernpfade) {
      const alt = await d.lernpfade.get(lp.id);
      if (!alt) { await d.lernpfade.add(lp); zaehle('Lernpfade', 'neu'); continue; }
      const fehlend = lp.stationen.filter((s) => !alt.stationen.some((a) => a.id === s.id));
      // SP-Zuordnung (Phase 3): jüngeres geaendertAm gewinnt; Stationen werden wie bisher vereinigt
      const juenger = !!lp.geaendertAm && (!alt.geaendertAm || lp.geaendertAm > alt.geaendertAm);
      if (fehlend.length || juenger) {
        // Kopfdaten (Titel, SP, Modul, Zusammenlegung) vom jüngeren Stand; fehlende Angaben entfallen dabei
        const { stationen: _st, ...kopf } = lp;
        const { modulId: _m, eigenerTitel: _e, zusammengelegtIn: _z, ...altOhne } = alt;
        const basis = juenger ? { ...altOhne, ...kopf } : alt;
        const stationen = alt.stationen.map((st) => {
          const neu = juenger ? lp.stationen.find((x) => x.id === st.id) : undefined;
          if (!neu) return st;
          const { schwerpunkte: _sp, ...rest } = st;
          return neu.schwerpunkte ? { ...rest, schwerpunkte: neu.schwerpunkte } : rest;
        });
        await d.lernpfade.put({ ...basis, stationen: [...stationen, ...fehlend].sort((x, y) => x.reihenfolge - y.reihenfolge) });
        zaehle('Lernpfade', 'aktualisiert');
      } else zaehle('Lernpfade', 'unveraendert');
    }
    // Konflikte
    for (const k of ls.konflikte) {
      const alt = await d.konflikte.get(k.id);
      if (!alt) { await d.konflikte.add(k); zaehle('Widersprüche', 'neu'); }
      else if (k.aufgeloest && !alt.aufgeloest) { await d.konflikte.put({ ...alt, aufgeloest: k.aufgeloest }); zaehle('Widersprüche', 'aktualisiert'); }
      else zaehle('Widersprüche', 'unveraendert');
    }
    // Pakete
    for (const p of ls.pakete) {
      const alt = await d.pakete.get(p.id);
      if (!alt || alt.importiertAm < p.importiertAm) { await d.pakete.put(p); zaehle('Kartenpakete', alt ? 'aktualisiert' : 'neu'); }
      else zaehle('Kartenpakete', 'unveraendert');
    }
    // Karten: jüngere Änderung gewinnt
    const alteKarten = await d.karten.bulkGet(ls.karten.map((k) => k.id));
    for (let i = 0; i < ls.karten.length; i++) {
      const neu = ls.karten[i]!;
      const alt = alteKarten[i];
      if (!alt) { await d.karten.add(neu); b.kartenNeu++; zaehle('Karten', 'neu'); }
      else if (neu.geaendertAm > alt.geaendertAm) { await d.karten.put(neu); b.kartenAktualisiert++; zaehle('Karten', 'aktualisiert'); }
      else { b.kartenUnveraendert++; zaehle('Karten', 'unveraendert'); }
    }
    // Lernereignisse: per id vereinigen (nur anhängen)
    const vorhanden = await d.lernereignisse.bulkGet(ls.lernereignisse.map((e) => e.id));
    const neueEreignisse = ls.lernereignisse.filter((_, i) => !vorhanden[i]);
    b.ereignisseNeu = neueEreignisse.length;
    b.ereignisseVorhanden = ls.lernereignisse.length - neueEreignisse.length;
    if (ls.lernereignisse.length) zaehler.set('Lernereignisse', { art: 'Lernereignisse', neu: b.ereignisseNeu, aktualisiert: 0, unveraendert: b.ereignisseVorhanden });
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
      // Thema-Zuordnung eines PDFs, das hier schon liegt (ohne eigene Zuordnung), übernehmen – auch ohne PDF im Export
      if (meta.lernpfadId) {
        const hier = await d.dokumente.where('dateiname').equals(meta.dateiname).first();
        if (hier && !hier.lernpfadId) await d.dokumente.update(hier.id, { lernpfadId: meta.lernpfadId });
      }
      if (!meta.datei || !gelesen.pdfs[meta.datei]) continue;
      if (await d.dokumente.where('dateiname').equals(meta.dateiname).count()) { zaehle('PDFs', 'unveraendert'); continue; }
      const bytesPdf = gelesen.pdfs[meta.datei]!;
      const { datei: _datei, ...rest } = meta;
      const id = (await d.dokumente.get(meta.id)) ? crypto.randomUUID() : meta.id;
      await d.dokumente.add({ ...rest, id, daten: bytesPdf.slice().buffer as ArrayBuffer });
      b.dokumenteNeu++;
      zaehle('PDFs', 'neu');
    }
  });
  const reihenfolge = ['Karten', 'Lernereignisse', 'Lernpfade', 'Module', 'Kartenpakete', 'PDFs', 'Bilder', 'Glossar', 'Widersprüche', 'Prüfungstermine', 'Probeklausuren', 'Simulationen', 'Ablaufpläne'];
  b.arten = [...zaehler.values()].sort((x, y) => reihenfolge.indexOf(x.art) - reihenfolge.indexOf(y.art));
  if (!bisher || ls.exportiertAm > bisher) await schreibeMeta(META_LETZTE_IMPORTE, { ...importe, [ls.geraet]: ls.exportiertAm }, d);
  return { ok: true, ...b };
}

/**
 * Alles löschen: leert alle Tabellen (Datenbank bleibt geöffnet). Ausnahme: der KI-Verbrauch des laufenden
 * Monats bleibt, sonst ließe sich der Monatsdeckel durch Löschen umgehen (das Geld ist ja ausgegeben).
 * Er enthält nur Zeitpunkt, Modell, Token und Betrag – keine Inhalte.
 */
export async function allesLoeschen(d: LernDb, jetzt: Date = new Date()): Promise<void> {
  const monatsanfang = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1).toISOString();
  await d.transaction('rw', d.tables, async () => {
    for (const t of d.tables) {
      if (t.name === 'kiverbrauch') await d.kiverbrauch.where('zeitpunkt').below(monatsanfang).delete();
      else await t.clear();
    }
  });
}
