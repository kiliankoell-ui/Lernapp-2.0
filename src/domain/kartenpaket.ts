import { z } from 'zod';
import type { LernDb } from '../db/db';
import type { Karte, Konflikt, Lernpfad, Paket } from '../db/typen';
import { lueckenNummern } from './cloze';
import { ausDatenUrl } from './bilder';

// Schema für *.kartenpaket.json (Bauauftrag §5).

const spNummer = z.number().int().min(1).max(8);
export const FALL_MIN_LEITFRAGEN = 2;
export const FALL_MAX_LEITFRAGEN = 6;
const text = z.string().trim().min(1);

// Phase 3 (M21): Eigene Karten ohne Unterlage (keine Seiten, Dateiname leer) können geteilt werden.
const quelleKarte = z.object({
  seiten: z.array(z.number().int().positive()),
  dokumentDateiname: z.string().trim().optional(),
});

const basisKarte = {
  id: text,
  station: text,
  vorne: text,
  hinten: z.string().optional(),
  quelle: quelleKarte,
  hinweis: z.string().optional(),
  konflikte: z.array(text).optional(),
  // Wissenspaket (2026-12-10): Stufe Basis (OTA) / Vertiefung (Medizinstudium), Hintergrund, Wortherkunft, Quellen
  stufe: z.enum(['basis', 'vertiefung']).optional(),
  hintergrund: z.string().trim().max(2000).optional(),
  wortherkunft: z.string().trim().max(500).optional(),
  quellen: z.array(z.object({ titel: text, url: z.string().url().startsWith('https://') })).max(10).optional(),
  // 2026-12-11: Bild bei jedem Kartentyp (data:-URL); `bildHinten` = erst nach dem Aufdecken zeigen
  bild: z.string().startsWith('data:image/').optional(),
  bildHinten: z.boolean().optional(),
};

const anteil = z.number().min(0).max(1);
export const verdeckungSchema = z.object({ id: z.string().regex(/^o\d+$/), x: anteil, y: anteil, b: anteil, h: anteil, text: z.string().optional() });

const karteSchema = z.discriminatedUnion('typ', [
  z.object({ ...basisKarte, typ: z.literal('basic'), hinten: text }),
  z.object({ ...basisKarte, typ: z.literal('cloze') }),
  z.object({
    ...basisKarte, typ: z.literal('mc'),
    optionen: z.array(text).min(2), richtig: z.array(z.number().int().nonnegative()).min(1),
  }),
  z.object({ ...basisKarte, typ: z.literal('reihenfolge'), elemente: z.array(text).min(2) }),
  z.object({
    ...basisKarte, typ: z.literal('zuordnung'),
    paare: z.array(z.object({ element: text, gruppe: text })).min(2),
  }),
  z.object({
    ...basisKarte, typ: z.literal('bildverdecken'),
    /** Bild als data:-URL (image/webp, image/jpeg oder image/png, Base64) */
    bild: z.string().startsWith('data:image/'),
    verdeckungen: z.array(verdeckungSchema).min(1),
    modus: z.enum(['eins', 'alle']).default('eins'),
  }),
  // Phase 3 (M19): mündlicher Prüfungsfall. `situation` (oder `vorne`) = fiktiver Fall, je Leitfrage Erwartungspunkte.
  z.object({
    ...basisKarte, typ: z.literal('fall'), vorne: text.optional(), situation: text.optional(),
    leitfragen: z.array(text).min(FALL_MIN_LEITFRAGEN).max(FALL_MAX_LEITFRAGEN),
    erwartung: z.array(z.array(text).min(1)),
    schwerpunkte: z.array(spNummer).optional(),
    fallArt: z.enum(['muendlich', 'reflexion']).optional(),
  }),
]);

export const kartenpaketSchema = z.object({
  format: z.literal('ota-lernapp-kartenpaket'),
  version: z.literal(1),
  paket: z.object({
    id: text,
    titel: text,
    erstellt: text,
    // Geteilte Pakete (M21): Autor; ohne gemeinsame Unterlage fehlt `quelle`
    autor: z.string().trim().max(80).optional(),
    quelle: z.object({ dokumentDateiname: text, seiten: z.number().int().positive() }).optional(),
  }),
  lernpfad: z.object({
    id: text,
    titel: text,
    // Phase 3: Zahlen 1–8 = Kompetenzschwerpunkte, Texte = freie Angaben (rückwärtskompatibel)
    schwerpunkte: z.array(z.union([spNummer, z.string()])).default([]),
    stationen: z.array(z.object({ id: text, titel: text, reihenfolge: z.number(), schwerpunkte: z.array(spNummer).optional() })).min(1),
  }),
  konflikte: z.array(z.object({
    id: text,
    thema: text,
    aussagen: z.array(z.object({ text: text, seite: z.number().int().positive() })).min(2),
  })).default([]),
  karten: z.array(karteSchema).min(1),
}).superRefine((p, ctx) => {
  const stationen = new Set(p.lernpfad.stationen.map((s) => s.id));
  const konflikte = new Set(p.konflikte.map((k) => k.id));
  const ids = new Set<string>();
  p.karten.forEach((k, i) => {
    const pfad = ['karten', i];
    if (ids.has(k.id)) ctx.addIssue({ code: 'custom', path: [...pfad, 'id'], message: `Karten-ID „${k.id}“ kommt doppelt vor` });
    ids.add(k.id);
    if (!stationen.has(k.station)) ctx.addIssue({ code: 'custom', path: [...pfad, 'station'], message: `Station „${k.station}“ gibt es im Lernpfad nicht` });
    for (const kid of k.konflikte ?? []) {
      if (!konflikte.has(kid)) ctx.addIssue({ code: 'custom', path: [...pfad, 'konflikte'], message: `Widerspruch „${kid}“ ist nicht beschrieben` });
    }
    if (k.typ === 'cloze' && lueckenNummern(k.vorne).length === 0) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'vorne'], message: 'Lückentext ohne Lücke ({{c1::…}} fehlt)' });
    }
    if (k.typ === 'mc' && k.richtig.some((r) => r >= k.optionen.length)) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'richtig'], message: 'Richtige Antwort verweist auf eine Option, die es nicht gibt' });
    }
    if (k.bild !== undefined && !ausDatenUrl(k.bild)) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'bild'], message: 'Bild ist keine gültige data:-URL (WebP, JPEG oder PNG, Base64)' });
    }
    if (k.typ === 'bildverdecken' && new Set(k.verdeckungen.map((v) => v.id)).size !== k.verdeckungen.length) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'verdeckungen'], message: 'Rechteck-IDs kommen doppelt vor' });
    }
    if (k.typ === 'fall' && !k.situation && !k.vorne) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'situation'], message: 'Fall ohne Situation' });
    }
    if (k.typ === 'fall' && k.erwartung.length !== k.leitfragen.length) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'erwartung'], message: 'Je Leitfrage braucht es eine Liste mit Erwartungspunkten' });
    }
    if (k.typ === 'zuordnung' && new Set(k.paare.map((x) => x.gruppe)).size < 2) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'paare'], message: 'Zuordnung braucht mindestens zwei Gruppen' });
    }
    for (const s of k.quelle.seiten) {
      if (k.quelle.dokumentDateiname === undefined && p.paket.quelle && s > p.paket.quelle.seiten) {
        ctx.addIssue({ code: 'custom', path: [...pfad, 'quelle', 'seiten'], message: `Seite ${s} liegt hinter dem Ende der Unterlage (${p.paket.quelle.seiten} Seiten)` });
      }
    }
    if (k.quelle.seiten.length > 0 && !(k.quelle.dokumentDateiname ?? p.paket.quelle?.dokumentDateiname)) {
      ctx.addIssue({ code: 'custom', path: [...pfad, 'quelle'], message: 'Seitenangabe ohne Unterlage (Dateiname fehlt)' });
    }
  });
});

export type Kartenpaket = z.infer<typeof kartenpaketSchema>;

function pfadText(pfad: PropertyKey[], roh: unknown): string {
  let s = '';
  for (const teil of pfad) s += typeof teil === 'number' ? `[${teil}]` : (s ? '.' : '') + String(teil);
  // Bei Karten die ID nennen, damit man die Stelle in der Datei findet.
  if (pfad[0] === 'karten' && typeof pfad[1] === 'number') {
    const karten = (roh as { karten?: { id?: unknown }[] })?.karten;
    const id = karten?.[pfad[1]]?.id;
    if (typeof id === 'string') s = `Karte „${id}“ (Nr. ${pfad[1] + 1})` + s.slice(`karten[${pfad[1]}]`.length);
  }
  return s || 'Datei';
}

function meldung(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? 'fehlt' : `hat den falschen Typ (erwartet: ${issue.expected})`;
    case 'invalid_value':
      return `hat einen ungültigen Wert (erlaubt: ${issue.values.map((v) => JSON.stringify(v)).join(', ')})`;
    case 'invalid_union':
      return 'hat einen unbekannten Kartentyp (erlaubt: basic, cloze, mc, reihenfolge, zuordnung, bildverdecken, fall)';
    case 'too_small':
      return issue.origin === 'array' ? `braucht mindestens ${issue.minimum} Einträge` : 'ist leer oder zu klein';
    case 'custom':
      return issue.message;
    default:
      return issue.message;
  }
}

export type PruefErgebnis =
  | { ok: true; paket: Kartenpaket }
  | { ok: false; fehler: string[] };

/** Prüft den Dateiinhalt und liefert verständliche deutsche Fehlermeldungen. */
export function pruefeKartenpaket(dateiText: string): PruefErgebnis {
  let roh: unknown;
  try {
    roh = JSON.parse(dateiText);
  } catch {
    return { ok: false, fehler: ['Die Datei ist keine gültige JSON-Datei (vielleicht beschädigt oder unvollständig).'] };
  }
  if (typeof roh !== 'object' || roh === null || (roh as { format?: unknown }).format !== 'ota-lernapp-kartenpaket') {
    return { ok: false, fehler: ['Die Datei ist kein Kartenpaket der OTA-Lern-App (Feld „format“ fehlt oder stimmt nicht).'] };
  }
  const r = kartenpaketSchema.safeParse(roh);
  if (r.success) return { ok: true, paket: r.data };
  const fehler = r.error.issues.slice(0, 20).map((i) => {
    const wo = pfadText(i.path, roh);
    return i.code === 'custom' ? `${wo}: ${meldung(i)}` : `${wo} ${meldung(i)}`;
  });
  if (r.error.issues.length > 20) fehler.push(`… und ${r.error.issues.length - 20} weitere Fehler.`);
  return { ok: false, fehler };
}

export const paketKarteId = (paketId: string, karteId: string) => `${paketId}/${karteId}`;

type KartenInhalt = Omit<Karte, 'status' | 'geaendertAm' | 'bearbeitet' | 'herkunft'>;

function inhaltAusPaket(p: Kartenpaket, k: Kartenpaket['karten'][number]): KartenInhalt {
  const basis: KartenInhalt = {
    id: paketKarteId(p.paket.id, k.id),
    paketId: p.paket.id,
    lernpfadId: p.lernpfad.id,
    stationId: k.station,
    typ: k.typ,
    vorne: k.typ === 'fall' ? (k.situation ?? k.vorne ?? '') : k.vorne,
    quelle: { dokumentDateiname: k.quelle.dokumentDateiname ?? p.paket.quelle?.dokumentDateiname ?? '', seiten: k.quelle.seiten },
  };
  if (k.hinten !== undefined && k.hinten !== '') basis.hinten = k.hinten;
  if (k.hinweis) basis.hinweis = k.hinweis;
  if (k.stufe) basis.stufe = k.stufe;
  if (k.hintergrund) basis.hintergrund = k.hintergrund;
  if (k.wortherkunft) basis.wortherkunft = k.wortherkunft;
  if (k.quellen?.length) basis.quellen = k.quellen;
  if (k.konflikte?.length) basis.konfliktIds = k.konflikte.map((id) => paketKarteId(p.paket.id, id));
  if (k.typ === 'mc') { basis.optionen = k.optionen; basis.richtig = [...k.richtig].sort((a, b) => a - b); }
  if (k.typ === 'reihenfolge') basis.elemente = k.elemente;
  if (k.typ === 'zuordnung') basis.paare = k.paare;
  if (k.bild) basis.bildId = paketBildId(p.paket.id, k.id);
  if (k.bild && k.bildHinten && k.typ !== 'bildverdecken') basis.bildHinten = true;
  if (k.typ === 'bildverdecken') { basis.verdeckungen = k.verdeckungen; basis.modus = k.modus; }
  if (k.typ === 'fall') {
    basis.leitfragen = k.leitfragen; basis.erwartung = k.erwartung;
    if (k.schwerpunkte?.length) basis.schwerpunkte = k.schwerpunkte;
    if (k.fallArt === 'reflexion') basis.fallArt = 'reflexion';
  }
  return basis;
}

export const paketBildId = (paketId: string, karteId: string) => `${paketId}/bild/${karteId}`;

const INHALTSFELDER = ['lernpfadId', 'stationId', 'typ', 'vorne', 'hinten', 'optionen', 'richtig', 'elemente',
  'paare', 'quelle', 'hinweis', 'konfliktIds', 'bildId', 'bildHinten', 'verdeckungen', 'modus', 'leitfragen', 'erwartung', 'schwerpunkte', 'fallArt',
  'stufe', 'hintergrund', 'wortherkunft', 'quellen'] as const;

export function gleicherInhalt(a: Partial<Karte>, b: Partial<Karte>): boolean {
  return INHALTSFELDER.every((f) => JSON.stringify(a[f] ?? null) === JSON.stringify(b[f] ?? null));
}

export interface ImportBericht {
  paketTitel: string;
  neu: number;
  aktualisiert: number;
  uebersprungen: number;
}

/**
 * Übernimmt ein geprüftes Paket. Neue Karten: herkunft 'kartenpaket', status 'vorgeschlagen'.
 * Re-Import: vom Nutzer bearbeitete oder unveränderte Karten werden übersprungen; geänderte Karten
 * werden aktualisiert und müssen erneut geprüft werden.
 */
export async function uebernehmeKartenpaket(p: Kartenpaket, d: LernDb, jetzt: Date): Promise<ImportBericht> {
  const zeit = jetzt.toISOString();
  const bericht: ImportBericht = { paketTitel: p.paket.titel, neu: 0, aktualisiert: 0, uebersprungen: 0 };

  await d.transaction('rw', [d.karten, d.lernpfade, d.konflikte, d.pakete, d.bilder], async () => {
    // Re-Import: Hat das Paket keine SP-Angaben, bleiben die in der App zugeordneten erhalten (Phase 3, M18)
    const alt = await d.lernpfade.get(p.lernpfad.id);
    const paketStationen = [...p.lernpfad.stationen].sort((a, b) => a.reihenfolge - b.reihenfolge).map((st) => {
      const sp = st.schwerpunkte ?? alt?.stationen.find((x) => x.id === st.id)?.schwerpunkte;
      return sp ? { ...st, schwerpunkte: sp } : { id: st.id, titel: st.titel, reihenfolge: st.reihenfolge };
    });
    // Module und Themen: Modul, eigener Titel und in der App hinzugekommene Stationen (z. B. zusammengelegt) bleiben
    const letzte = Math.max(0, ...paketStationen.map((st) => st.reihenfolge));
    const dazu = (alt?.stationen ?? []).filter((st) => !paketStationen.some((x) => x.id === st.id))
      .map((st, i) => ({ ...st, reihenfolge: letzte + i + 1 }));
    const lernpfad: Lernpfad = {
      ...(alt ?? {}),
      id: p.lernpfad.id, titel: alt?.eigenerTitel ? alt.titel : p.lernpfad.titel,
      schwerpunkte: p.lernpfad.schwerpunkte.length ? p.lernpfad.schwerpunkte : alt?.schwerpunkte ?? [],
      stationen: [...paketStationen, ...dazu],
      geaendertAm: zeit,
    };
    await d.lernpfade.put(lernpfad);

    for (const k of p.konflikte) {
      const id = paketKarteId(p.paket.id, k.id);
      const alt = await d.konflikte.get(id);
      const neuK: Konflikt = { id, thema: k.thema, aussagen: k.aussagen };
      if (alt?.aufgeloest) neuK.aufgeloest = alt.aufgeloest;
      await d.konflikte.put(neuK);
    }

    const paket: Paket = {
      id: p.paket.id, titel: p.paket.titel, erstellt: p.paket.erstellt,
      dokumentDateiname: p.paket.quelle?.dokumentDateiname ?? '', seiten: p.paket.quelle?.seiten ?? 0,
      lernpfadId: p.lernpfad.id, importiertAm: zeit,
    };
    if (p.paket.autor) paket.autor = p.paket.autor;
    await d.pakete.put(paket);

    for (const k of p.karten) {
      const inhalt = inhaltAusPaket(p, k);
      if (k.bild) {
        const bild = ausDatenUrl(k.bild)!;
        await d.bilder.put({ id: inhalt.bildId!, daten: bild.daten, mime: bild.mime, breite: 0, hoehe: 0, erstelltAm: zeit });
      }
      const alt = await d.karten.get(inhalt.id);
      if (!alt) {
        await d.karten.add({ ...inhalt, herkunft: 'kartenpaket', status: 'vorgeschlagen', geaendertAm: zeit });
        bericht.neu++;
      } else if (alt.bearbeitet || gleicherInhalt(alt, inhalt)) {
        bericht.uebersprungen++;
      } else {
        await d.karten.put({ ...inhalt, herkunft: alt.herkunft, status: 'vorgeschlagen', geaendertAm: zeit });
        bericht.aktualisiert++;
      }
    }
    // Paket-Thema war in ein anderes Thema zusammengelegt: neue/geänderte Karten liegen wieder hier → wieder zeigen
    if (lernpfad.zusammengelegtIn && bericht.neu + bericht.aktualisiert > 0) {
      const { zusammengelegtIn: _z, ...sichtbar } = lernpfad;
      await d.lernpfade.put(sichtbar);
    }
  });
  return bericht;
}

export type ImportErgebnis = ({ ok: true } & ImportBericht) | { ok: false; fehler: string[] };

export async function importiereKartenpaket(dateiText: string, d: LernDb, jetzt: Date = new Date()): Promise<ImportErgebnis> {
  const pruefung = pruefeKartenpaket(dateiText);
  if (!pruefung.ok) return pruefung;
  return { ok: true, ...(await uebernehmeKartenpaket(pruefung.paket, d, jetzt)) };
}
