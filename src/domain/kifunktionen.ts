import { z } from 'zod';
import { dokumentThemaId } from './module';
import type { LernDb } from '../db/db';
import type { Dokument, Karte, Lernpfad, Seitentext } from '../db/typen';
import { clozeKlartext, lueckenNummern } from './cloze';
import { jsonAus, ladeKiEinstellungen, rufeKi, type FetchFn, type KiNachricht } from './ki';
import { abschnitteAus, bereinigeSeiten, erkenneAbschnittStarts, kurzHash, type SeitenInhalt } from './regelimport';
import { stationFuer } from './regeluebernahme';
import { baueIndex, suche } from './suche';

// Die vier KI-Funktionen aus §3.8. Jede baut Systemanweisung und Kontext, ruft rufeKi() und prüft die Antwort.

// ---------- Karten vorschlagen (KI) ----------

export const MAX_SEITEN_JE_AUFRUF = 5;

const text = z.string().trim().min(1);
const seiten = z.array(z.number().int().positive()).min(1);
/** Schema der KI-Antwort: Kartentypen wie im Kartenpaket, `seiten` ist Pflicht. */
export const kiKarteSchema = z.discriminatedUnion('typ', [
  z.object({ typ: z.literal('basic'), vorne: text, hinten: text, seiten }),
  z.object({ typ: z.literal('cloze'), vorne: text, seiten }),
  z.object({ typ: z.literal('mc'), vorne: text, optionen: z.array(text).min(2).max(8), richtig: z.array(z.number().int().nonnegative()).min(1), seiten }),
  z.object({ typ: z.literal('reihenfolge'), vorne: text, elemente: z.array(text).min(2).max(12), seiten }),
  z.object({ typ: z.literal('zuordnung'), vorne: text, paare: z.array(z.object({ element: text, gruppe: text })).min(2).max(12), seiten }),
]);
export type KiKarte = z.infer<typeof kiKarteSchema>;

export const VORSCHLAG_SYSTEM = `Du erstellst Karteikarten für Auszubildende zur Operationstechnischen Assistenz (OTA), Prüfungsniveau OTA.
Regeln:
- Verwende ausschließlich Aussagen aus dem gelieferten Folientext. Erfinde nichts, insbesondere keine Zahlen, Werte oder Namen.
- Deutsche Fachsprache, kurz und eindeutig formuliert. Eine Karte fragt genau einen Sachverhalt ab.
- Jede Karte nennt in "seiten" die Seitenzahlen (aus den Markierungen "=== Seite N ==="), auf denen die Aussage steht.
- Kartentypen:
  {"typ":"basic","vorne":"Frage","hinten":"Antwort","seiten":[N]}
  {"typ":"cloze","vorne":"Satz mit {{c1::Lücke}}","seiten":[N]}
  {"typ":"mc","vorne":"Frage","optionen":["A","B","C","D"],"richtig":[Index ab 0],"seiten":[N]}
  {"typ":"reihenfolge","vorne":"Bringe in die richtige Reihenfolge: …","elemente":["erstes","zweites",…],"seiten":[N]}
  {"typ":"zuordnung","vorne":"Ordne zu: …","paare":[{"element":"…","gruppe":"…"}],"seiten":[N]}
- Höchstens 12 Karten. Wenn der Text nichts Prüfungsrelevantes enthält, gib eine leere Liste zurück.
Antworte nur mit JSON in der Form {"karten":[…]} ohne weiteren Text.`;

export function seitenBlock(seiten: SeitenInhalt[]): string {
  return seiten.map((s) => `=== Seite ${s.seite} ===\n${s.zeilen.join('\n')}`).join('\n\n');
}

/** Teilt Seiten abschnittsweise in Pakete zu höchstens 5 Seiten. */
export function teileInPakete(seiten: SeitenInhalt[]): { titel: string; seiten: SeitenInhalt[] }[] {
  const abschnitte = abschnitteAus(seiten, erkenneAbschnittStarts(seiten));
  const pakete: { titel: string; seiten: SeitenInhalt[] }[] = [];
  for (const a of abschnitte) {
    const teil = seiten.filter((s) => s.seite >= a.start && s.seite <= a.ende);
    for (let i = 0; i < teil.length; i += MAX_SEITEN_JE_AUFRUF) pakete.push({ titel: a.titel, seiten: teil.slice(i, i + MAX_SEITEN_JE_AUFRUF) });
  }
  return pakete;
}

/** Prüft die KI-Antwort; ungültige Karten (Schema, Seiten außerhalb des Pakets, Lücke fehlt …) werden verworfen. */
export function pruefeKiKarten(antwort: unknown, erlaubteSeiten: number[]): { karten: KiKarte[]; verworfen: number } {
  const liste = (antwort as { karten?: unknown })?.karten;
  if (!Array.isArray(liste)) return { karten: [], verworfen: 0 };
  const erlaubt = new Set(erlaubteSeiten);
  const karten: KiKarte[] = [];
  let verworfen = 0;
  for (const roh of liste) {
    const r = kiKarteSchema.safeParse(roh);
    const k = r.success ? r.data : null;
    const gueltig = k && k.seiten.every((s) => erlaubt.has(s))
      && (k.typ !== 'cloze' || lueckenNummern(k.vorne).length > 0)
      && (k.typ !== 'mc' || k.richtig.every((i) => i < k.optionen.length))
      && (k.typ !== 'zuordnung' || new Set(k.paare.map((p) => p.gruppe)).size >= 2);
    if (gueltig) karten.push({ ...k, seiten: [...new Set(k.seiten)].sort((a, b) => a - b) });
    else verworfen++;
  }
  return { karten, verworfen };
}

export const kiKarteId = (dokumentId: string, k: KiKarte) => {
  const inhalt = JSON.stringify({ ...k, seiten: undefined });
  return `ki/${dokumentId}/${kurzHash(inhalt)}`;
};

export interface KiVorschlagBericht {
  neu: number;
  vorhanden: number;
  verworfen: number;
  aufrufe: number;
  /** ausgewertete Seiten */
  seiten: number[];
  /** schon früher ausgewertete und darum übersprungene Seiten */
  uebersprungen: number[];
  euro: number;
  fehler?: string;
}

/**
 * „Karten vorschlagen (KI)“ für einen Seitenbereich. Sendet nur bereinigten Seitentext, abschnittsweise in
 * Paketen zu höchstens 5 Seiten. Jede Seite wird nur einmal ausgewertet (Merker `kiAusgewertet`), außer
 * `erzwingen`. Neue Karten: herkunft 'ki', status 'vorgeschlagen', Lernpfad des Dokuments (wie beim Regel-Import),
 * Station je Abschnitt.
 */
export async function kiKartenVorschlagen(
  d: LernDb, dokument: Pick<Dokument, 'id' | 'dateiname' | 'titel' | 'schwerpunkte'>, bereich: { von: number; bis: number; erzwingen?: boolean },
  jetzt: Date, fetchFn?: FetchFn, fortschritt?: (fertig: number, gesamt: number) => void,
): Promise<KiVorschlagBericht> {
  const texte = (await d.seitentexte.where('dokumentId').equals(dokument.id).toArray()).sort((a, b) => a.seite - b.seite);
  const bereinigt = bereinigeSeiten(texte.map((s) => ({ seite: s.seite, zeilen: s.zeilen })));
  const ausgewertet = new Set(texte.filter((s) => s.kiAusgewertet).map((s) => s.seite));
  const imBereich = bereinigt.filter((s) => s.seite >= bereich.von && s.seite <= bereich.bis && s.zeilen.length > 0);
  const offen = imBereich.filter((s) => bereich.erzwingen || !ausgewertet.has(s.seite));
  const bericht: KiVorschlagBericht = {
    neu: 0, vorhanden: 0, verworfen: 0, aufrufe: 0, seiten: [], euro: 0,
    uebersprungen: imBereich.filter((s) => !offen.includes(s)).map((s) => s.seite),
  };
  const pakete = teileInPakete(offen);
  const lernpfadId = dokumentThemaId(dokument);

  for (const [i, paket] of pakete.entries()) {
    fortschritt?.(i, pakete.length);
    const erg = await rufeKi(d, {
      zweck: 'vorschlagen', system: VORSCHLAG_SYSTEM,
      nachrichten: [{ role: 'user', content: `Unterlage: ${dokument.titel}\nAbschnitt: ${paket.titel}\n\n${seitenBlock(paket.seiten)}` }],
    }, jetzt, fetchFn);
    if (!erg.ok) { bericht.fehler = erg.meldung; break; }
    bericht.aufrufe++;
    bericht.euro += erg.euro;
    const nummern = paket.seiten.map((s) => s.seite);
    const json = jsonAus(erg.text);
    if (json === null) { bericht.fehler = 'Die KI-Antwort enthielt kein gültiges JSON.' + (erg.abgeschnitten ? ' (Antwort abgeschnitten)' : ''); break; }
    const { karten, verworfen } = pruefeKiKarten(json, nummern);
    bericht.verworfen += verworfen;

    const zeit = jetzt.toISOString();
    await d.transaction('rw', [d.karten, d.lernpfade, d.seitentexte], async () => {
      const lernpfad: Lernpfad = (await d.lernpfade.get(lernpfadId)) ?? { id: lernpfadId, titel: dokument.titel, schwerpunkte: [...(dokument.schwerpunkte ?? [])], stationen: [] };
      for (const k of karten) {
        const id = kiKarteId(dokument.id, k);
        if (await d.karten.get(id)) { bericht.vorhanden++; continue; }
        const station = stationFuer(lernpfad, paket.titel);
        const karte: Karte = {
          id, lernpfadId, stationId: station.id, typ: k.typ, vorne: k.vorne,
          quelle: { dokumentDateiname: dokument.dateiname, seiten: k.seiten },
          herkunft: 'ki', status: 'vorgeschlagen', geaendertAm: zeit,
        };
        if (k.typ === 'basic') karte.hinten = k.hinten;
        if (k.typ === 'mc') { karte.optionen = k.optionen; karte.richtig = [...new Set(k.richtig)].sort((a, b) => a - b); }
        if (k.typ === 'reihenfolge') karte.elemente = k.elemente;
        if (k.typ === 'zuordnung') karte.paare = k.paare;
        await d.karten.add(karte);
        bericht.neu++;
      }
      if (lernpfad.stationen.length) await d.lernpfade.put(lernpfad);
      for (const s of nummern) await d.seitentexte.update(`${dokument.id}#${s}`, { kiAusgewertet: true });
    });
    bericht.seiten.push(...nummern);
  }
  fortschritt?.(pakete.length, pakete.length);
  return bericht;
}

// ---------- Erklär mir das ----------

export const ERKLAER_SYSTEM = `Du erklärst Auszubildenden zur Operationstechnischen Assistenz (OTA) den Inhalt einer Karteikarte.
- Erkläre einfach und anschaulich, in kurzen Absätzen, ohne Fachbegriffe unerklärt zu lassen.
- Gib ein konkretes Beispiel aus dem OP-Alltag.
- Stütze dich auf die Karte und den Folientext. Alles, was über die Folie hinausgeht, kennzeichnest du mit „(über die Folie hinaus)“.
- Höchstens etwa 200 Wörter. Keine Patientendaten, keine Diagnosen für echte Personen.`;

export function karteAlsText(k: Karte): string {
  const zeilen = [`Typ: ${k.typ}`, `Vorderseite: ${k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne}`];
  if (k.hinten) zeilen.push(`Rückseite: ${k.hinten}`);
  if (k.optionen) zeilen.push(`Optionen: ${k.optionen.map((o, i) => `${o}${k.richtig?.includes(i) ? ' (richtig)' : ''}`).join(' | ')}`);
  if (k.elemente) zeilen.push(`Reihenfolge: ${k.elemente.join(' → ')}`);
  if (k.paare) zeilen.push(`Zuordnung: ${k.paare.map((p) => `${p.element} → ${p.gruppe}`).join('; ')}`);
  if (k.verdeckungen) zeilen.push(`Verdeckte Beschriftungen: ${k.verdeckungen.map((v) => v.text).filter(Boolean).join(', ')}`);
  if (k.hinweis) zeilen.push(`Hinweis: ${k.hinweis}`);
  return zeilen.join('\n');
}

/** Bereinigter Text der Quellfolien einer Karte (leer, wenn kein Text ausgelesen wurde). */
export async function quellText(d: LernDb, k: Pick<Karte, 'quelle'>): Promise<string> {
  const dok = await d.dokumente.where('dateiname').equals(k.quelle.dokumentDateiname).first();
  if (!dok) return '';
  const alle = (await d.seitentexte.where('dokumentId').equals(dok.id).toArray()).sort((a, b) => a.seite - b.seite);
  const bereinigt = bereinigeSeiten(alle.map((s) => ({ seite: s.seite, zeilen: s.zeilen })));
  return seitenBlock(bereinigt.filter((s) => k.quelle.seiten.includes(s.seite)));
}

export async function erklaereKarte(d: LernDb, k: Karte, jetzt: Date, fetchFn?: FetchFn) {
  const folie = await quellText(d, k);
  return rufeKi(d, {
    zweck: 'erklaeren', system: ERKLAER_SYSTEM,
    nachrichten: [{ role: 'user', content: `Karte:\n${karteAlsText(k)}\n\nFolientext:\n${folie || '(kein Folientext vorhanden)'}` }],
  }, jetzt, fetchFn);
}

// ---------- Frag die Unterlagen (Tutor) ----------

export interface TutorQuelle { nr: number; dokumentId: string; seite: number; titel: string; text: string }

export const TUTOR_SYSTEM = `Du bist Lern-Tutor für Auszubildende zur Operationstechnischen Assistenz (OTA).
Beantworte Fragen ausschließlich mit den gelieferten Unterlagen-Ausschnitten [Q1] bis [Q5].
- Belege jede Aussage mit der Quelle in eckigen Klammern, z. B. [Q2].
- Wenn die Ausschnitte die Frage nicht beantworten, sag das ehrlich und nenne, wonach man suchen könnte.
- Kurz, verständlich, deutsche Fachsprache.`;

const FUELLWOERTER = new Set(('der die das den dem des ein eine einen einem einer eines ist sind war wird werden wie was wer wo wann '
  + 'warum wieso welche welcher welches und oder im in am an zu zum zur von vom mit für auf bei aus es er sie man kann können '
  + 'hat haben gibt nicht auch noch sich als nach über unter beim mir mich ich du bitte erkläre erklär').split(' '));

/** Frage ohne Füllwörter (für die Suche). */
export function suchBegriffe(frage: string): string {
  return frage.split(/[^\p{L}\p{N}-]+/u).filter((w) => w && !FUELLWOERTER.has(w.toLowerCase())).join(' ');
}

/** Wählt per Volltextsuche die 5 besten Folien zur Frage. */
export function waehleTutorQuellen(frage: string, seitentexte: Seitentext[], dokumentTitel: Map<string, string>, anzahl = 5): TutorQuelle[] {
  const ms = baueIndex({ karten: [], seitentexte, glossar: [], dokumentTitel });
  const begriffe = suchBegriffe(frage) || frage;
  let treffer = suche(ms, begriffe, anzahl).folie;
  // AND-Suche findet bei ganzen Sätzen oft nichts – dann Wort für Wort (ODER) suchen.
  if (!treffer.length) {
    const ergebnisse = ms.search(begriffe, { combineWith: 'OR', filter: (r) => r.art === 'folie' }).slice(0, anzahl);
    treffer = ergebnisse.map((r) => ({ id: String(r.id).slice('folie:'.length), art: 'folie', titel: String(r.titel), text: String(r.text), punkte: r.score, begriffe: r.terms }));
  }
  const nachId = new Map(seitentexte.map((s) => [s.id, s]));
  return treffer.slice(0, anzahl).flatMap((t, i) => {
    const s = nachId.get(t.id);
    return s ? [{ nr: i + 1, dokumentId: s.dokumentId, seite: s.seite, titel: dokumentTitel.get(s.dokumentId) ?? 'Unterlage', text: s.zeilen.join('\n') }] : [];
  });
}

export function tutorKontext(quellen: TutorQuelle[]): string {
  return quellen.map((q) => `[Q${q.nr}] ${q.titel}, Seite ${q.seite}:\n${q.text}`).join('\n\n');
}

/** Ein Tutor-Schritt: Verlauf (nur Text, nicht gespeichert) + neue Frage mit frischem Kontext. */
export async function frageTutor(d: LernDb, verlauf: KiNachricht[], frage: string, quellen: TutorQuelle[], jetzt: Date, fetchFn?: FetchFn) {
  const e = await ladeKiEinstellungen(d);
  const kontext = quellen.length ? tutorKontext(quellen) : '(Keine passenden Folien gefunden.)';
  return rufeKi(d, {
    zweck: 'tutor', system: TUTOR_SYSTEM, modell: e.tutorModell,
    nachrichten: [...verlauf.slice(-6), { role: 'user', content: `Unterlagen-Ausschnitte:\n${kontext}\n\nFrage: ${frage}` }],
  }, jetzt, fetchFn);
}

/** Zerlegt eine Tutor-Antwort in Text und Quellen-Verweise [Qn]. */
export function zerlegeBelege(text: string): ({ text: string } | { quelle: number })[] {
  const teile: ({ text: string } | { quelle: number })[] = [];
  let rest = 0;
  for (const m of text.matchAll(/\[Q(\d)\]/g)) {
    if (m.index! > rest) teile.push({ text: text.slice(rest, m.index) });
    teile.push({ quelle: Number(m[1]) });
    rest = m.index! + m[0].length;
  }
  if (rest < text.length) teile.push({ text: text.slice(rest) });
  return teile;
}

// ---------- Antwort bewerten ----------

export const BEWERTEN_SYSTEM = `Du vergleichst die Antwort einer/eines OTA-Auszubildenden mit der Musterantwort einer Karteikarte.
Bewerte inhaltlich (Rechtschreibung und Wortwahl sind egal, Fachbegriffe müssen stimmen).
Antworte nur mit JSON: {"ergebnis":"richtig"|"teilweise"|"falsch","begruendung":"ein bis zwei kurze Sätze"}`;

const bewertungSchema = z.object({ ergebnis: z.enum(['richtig', 'teilweise', 'falsch']), begruendung: z.string().default('') });
export type KiBewertung = z.infer<typeof bewertungSchema>;

export async function bewerteAntwort(d: LernDb, k: Karte, antwort: string, jetzt: Date, fetchFn?: FetchFn):
  Promise<{ ok: true; bewertung: KiBewertung } | { ok: false; meldung: string }> {
  const folie = await quellText(d, k);
  const erg = await rufeKi(d, {
    zweck: 'bewerten', system: BEWERTEN_SYSTEM,
    nachrichten: [{ role: 'user', content: `Frage: ${k.vorne}\nMusterantwort: ${k.hinten ?? ''}\n${folie ? `Folientext:\n${folie}\n` : ''}\nAntwort der/des Lernenden: ${antwort}` }],
  }, jetzt, fetchFn);
  if (!erg.ok) return erg;
  const r = bewertungSchema.safeParse(jsonAus(erg.text));
  return r.success ? { ok: true, bewertung: r.data } : { ok: false, meldung: 'Die KI-Bewertung war unverständlich.' };
}

/** Vorschlag für die Lern-Bewertung aus dem KI-Ergebnis. */
export const bewertungAusErgebnis = (e: KiBewertung['ergebnis']): 1 | 2 | 3 => (e === 'richtig' ? 3 : e === 'teilweise' ? 2 : 1);
