import { z } from 'zod';
import { dokumentThemaId } from './module';
import type { LernDb } from '../db/db';
import type { Dokument, Karte, Lernpfad } from '../db/typen';
import { jsonAus, rufeKi, type FetchFn } from './ki';
import { bereinigeSeiten, kurzHash, normalisiere } from './regelimport';
import { stationFuer } from './regeluebernahme';

// KI-Prüfer und „Fall vorschlagen (KI)“ (Phase 3, M19). Nur mit KI an + Schlüssel; Budget wie alle KI-Funktionen.
// Die KI bekommt nur Text – nie Aufnahmen.

export const PRUEFER_SYSTEM = `Du bist Prüferin bzw. Prüfer in der mündlichen staatlichen Prüfung zur Operationstechnischen Assistenz (OTA).
- Freundlich und sachlich. Du stellst genau eine Frage auf einmal.
- Du bleibst beim gegebenen fiktiven Fall und beim Erwartungshorizont. Du erfindest keine Fakten und keine neuen Fallangaben.
- Keine Bewertung, keine Lösung verraten.`;

const fallText = (k: Karte, i: number) =>
  `Fall: ${k.vorne}\nLeitfrage ${i + 1}: ${k.leitfragen?.[i] ?? ''}\nErwartungshorizont (nummeriert ab 0):\n`
  + (k.erwartung?.[i] ?? []).map((p, j) => `${j}: ${p}`).join('\n');

/** Rückfrage wie ein Prüfer nach der Antwort auf eine Leitfrage (max. 600 Token). */
export async function kiRueckfrage(d: LernDb, k: Karte, leitfrage: number, antwort: string, jetzt: Date, fetchFn?: FetchFn):
  Promise<{ ok: true; frage: string } | { ok: false; meldung: string }> {
  const erg = await rufeKi(d, {
    zweck: 'pruefer_frage', system: PRUEFER_SYSTEM,
    nachrichten: [{ role: 'user', content: `${fallText(k, leitfrage)}\n\nAntwort des Prüflings: ${antwort || '(keine Antwort)'}\n\n`
      + 'Stelle eine kurze Rückfrage, die auf einen noch nicht genannten Punkt des Erwartungshorizonts zielt. Nur die Frage, ohne Einleitung.' }],
  }, jetzt, fetchFn);
  if (!erg.ok) return erg;
  return erg.text ? { ok: true, frage: erg.text } : { ok: false, meldung: 'Die KI hat keine Rückfrage gestellt.' };
}

const bewertungSchema = z.object({ genannt: z.array(z.number().int().nonnegative()) });

/** Nach der Rückfrage: welche Erwartungspunkte wurden genannt? (Vorschlag, der Nutzer bestätigt; max. 800 Token) */
export async function kiPrueferBewertung(d: LernDb, k: Karte, leitfrage: number, antwort: string, rueckfrage: string, rueckantwort: string, jetzt: Date, fetchFn?: FetchFn):
  Promise<{ ok: true; genannt: number[] } | { ok: false; meldung: string }> {
  const n = k.erwartung?.[leitfrage]?.length ?? 0;
  const erg = await rufeKi(d, {
    zweck: 'pruefer_bewertung', system: PRUEFER_SYSTEM,
    nachrichten: [{ role: 'user', content: `${fallText(k, leitfrage)}\n\nAntwort: ${antwort || '(keine)'}\nRückfrage: ${rueckfrage}\nAntwort auf die Rückfrage: ${rueckantwort || '(keine)'}\n\n`
      + 'Welche Punkte des Erwartungshorizonts hat der Prüfling inhaltlich genannt (sinngemäß genügt)? Antworte nur mit JSON: {"genannt":[Nummern]}' }],
  }, jetzt, fetchFn);
  if (!erg.ok) return erg;
  const r = bewertungSchema.safeParse(jsonAus(erg.text));
  if (!r.success) return { ok: false, meldung: 'Die KI-Bewertung war unverständlich.' };
  return { ok: true, genannt: [...new Set(r.data.genannt.filter((x) => x < n))].sort((a, b) => a - b) };
}

// ---------- Fall vorschlagen (KI) ----------

export const FALL_MAX_SEITEN = 5;

export const FALL_SYSTEM = `Du erstellst Übungsfälle für die mündliche Prüfung zur Operationstechnischen Assistenz (OTA).
- Der Fall ist fiktiv und allgemein gehalten (3–8 Sätze), ohne Namen, Geburtsdaten oder andere personenbezogene Angaben.
- 2–6 Leitfragen. Je Leitfrage 2–6 Erwartungspunkte, je eine kurze Zeile.
- Die Erwartungspunkte stammen ausschließlich aus dem gelieferten Folientext. Erfinde nichts.
- "seiten" nennt die Seitenzahlen (aus "=== Seite N ==="), auf denen die Erwartungspunkte stehen.
Antworte nur mit JSON: {"faelle":[{"situation":"…","leitfragen":["…"],"erwartung":[["…"]],"seiten":[N]}]} (höchstens 2 Fälle).`;

const t = z.string().trim().min(1);
const kiFallSchema = z.object({
  situation: t, leitfragen: z.array(t).min(2).max(6), erwartung: z.array(z.array(t).min(1)), seiten: z.array(z.number().int().positive()).min(1),
});

const woerter = (s: string) => normalisiere(s).split(/[^a-z0-9äöüß]+/).filter((w) => w.length >= 4);

/** Stammt ein Erwartungspunkt aus dem Text? Mindestens die Hälfte seiner Wörter (≥ 4 Buchstaben) muss dort vorkommen. */
export function ausDemText(punkt: string, quelle: Set<string>): boolean {
  const w = woerter(punkt);
  return w.length > 0 && w.filter((x) => quelle.has(x)).length / w.length >= 0.5;
}

/** Prüft die KI-Antwort: Punkte, die nicht aus dem Text stammen, fallen weg; Leitfragen ohne Punkte ebenso; < 2 Leitfragen → Fall weg. */
export function pruefeKiFaelle(antwort: unknown, quelltext: string, erlaubteSeiten: number[]):
  { faelle: z.infer<typeof kiFallSchema>[]; verworfen: number; punkteVerworfen: number } {
  const liste = (antwort as { faelle?: unknown })?.faelle;
  if (!Array.isArray(liste)) return { faelle: [], verworfen: 0, punkteVerworfen: 0 };
  const quelle = new Set(woerter(quelltext));
  const faelle: z.infer<typeof kiFallSchema>[] = [];
  let verworfen = 0, punkteVerworfen = 0;
  for (const roh of liste) {
    const r = kiFallSchema.safeParse(roh);
    if (!r.success || r.data.erwartung.length !== r.data.leitfragen.length || r.data.seiten.some((s) => !erlaubteSeiten.includes(s))) { verworfen++; continue; }
    const paare = r.data.leitfragen.map((l, i) => {
      const e = r.data.erwartung[i]!;
      const gut = e.filter((p) => ausDemText(p, quelle));
      punkteVerworfen += e.length - gut.length;
      return { l, e: gut };
    }).filter((p) => p.e.length);
    if (paare.length < 2) { verworfen++; continue; }
    faelle.push({ ...r.data, leitfragen: paare.map((p) => p.l), erwartung: paare.map((p) => p.e) });
  }
  return { faelle, verworfen, punkteVerworfen };
}

export interface KiFallBericht { neu: number; vorhanden: number; verworfen: number; punkteVerworfen: number; fehler?: string }

/** Fälle aus markierten Seiten (höchstens 5) → Prüf-Warteschlange (herkunft 'ki', Station „Fälle“ im Lernpfad des PDFs). */
export async function kiFaelleVorschlagen(
  d: LernDb, dokument: Pick<Dokument, 'id' | 'dateiname' | 'titel' | 'schwerpunkte'>, bereich: { von: number; bis: number }, jetzt: Date, fetchFn?: FetchFn,
): Promise<KiFallBericht> {
  const bis = Math.min(bereich.bis, bereich.von + FALL_MAX_SEITEN - 1);
  const texte = (await d.seitentexte.where('dokumentId').equals(dokument.id).toArray()).sort((a, b) => a.seite - b.seite);
  const seiten = bereinigeSeiten(texte.map((s) => ({ seite: s.seite, zeilen: s.zeilen }))).filter((s) => s.seite >= bereich.von && s.seite <= bis && s.zeilen.length);
  const bericht: KiFallBericht = { neu: 0, vorhanden: 0, verworfen: 0, punkteVerworfen: 0 };
  if (!seiten.length) return { ...bericht, fehler: 'Auf diesen Seiten gibt es keinen Text.' };
  const quelltext = seiten.map((s) => `=== Seite ${s.seite} ===\n${s.zeilen.join('\n')}`).join('\n\n');
  const erg = await rufeKi(d, { zweck: 'fall_vorschlagen', system: FALL_SYSTEM,
    nachrichten: [{ role: 'user', content: `Unterlage: ${dokument.titel}\n\n${quelltext}` }] }, jetzt, fetchFn);
  if (!erg.ok) return { ...bericht, fehler: erg.meldung };
  const { faelle, verworfen, punkteVerworfen } = pruefeKiFaelle(jsonAus(erg.text), quelltext, seiten.map((s) => s.seite));
  bericht.verworfen = verworfen; bericht.punkteVerworfen = punkteVerworfen;
  const lernpfadId = dokumentThemaId(dokument);
  const zeit = jetzt.toISOString();
  await d.transaction('rw', d.karten, d.lernpfade, async () => {
    const lernpfad: Lernpfad = (await d.lernpfade.get(lernpfadId)) ?? { id: lernpfadId, titel: dokument.titel, schwerpunkte: [...(dokument.schwerpunkte ?? [])], stationen: [] };
    const station = stationFuer(lernpfad, 'Fälle');
    for (const f of faelle) {
      const id = `ki/${dokument.id}/fall/${kurzHash(f.situation + f.leitfragen.join('|'))}`;
      if (await d.karten.get(id)) { bericht.vorhanden++; continue; }
      await d.karten.add({
        id, lernpfadId, stationId: station.id, typ: 'fall', vorne: f.situation, leitfragen: f.leitfragen, erwartung: f.erwartung,
        quelle: { dokumentDateiname: dokument.dateiname, seiten: [...new Set(f.seiten)].sort((a, b) => a - b) },
        herkunft: 'ki', status: 'vorgeschlagen', geaendertAm: zeit,
      });
      bericht.neu++;
    }
    await d.lernpfade.put(lernpfad);
  });
  return bericht;
}
