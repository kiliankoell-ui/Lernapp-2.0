import type { LernDb } from '../db/db';
import type { KiVerbrauch } from '../db/typen';

// KI-Anbindung (Bauauftrag Phase 2, §3.8): Einstellungen, Kostenrechnung, Budgetsperre und der eine
// Netzaufruf an die Messages-API. Alles hier funktioniert ohne Netz, bis rufeKi() mit eingeschalteter
// KI und hinterlegtem Schlüssel aufgerufen wird. Der Schlüssel liegt nur in der Tabelle `kieinstellungen`
// (wird nie exportiert).

export const KI_ENDPUNKT = 'https://api.anthropic.com/v1/messages';
export const KI_HOST = 'api.anthropic.com';

export interface KiModell {
  id: string;
  name: string;
  /** US-Dollar je 1 Mio. Eingabe-Token (offizielle Preisliste, Stand Bauzeitpunkt) */
  eingabeUsd: number;
  /** US-Dollar je 1 Mio. Ausgabe-Token */
  ausgabeUsd: number;
}

/** Standard = kleinstes aktuelles Modell; zweites Modell für den Tutor wählbar. Preise: Anthropic-Preisliste (Stand 2026-11). */
export const KI_MODELLE: KiModell[] = [
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', eingabeUsd: 0.10, ausgabeUsd: 0.50 },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', eingabeUsd: 2, ausgabeUsd: 10 },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', eingabeUsd: 4, ausgabeUsd: 20 },
];

export interface KiEinstellungen {
  an: boolean;
  schluessel: string;
  modell: string;
  tutorModell: string;
  deckelEuro: number;
  /** Euro je US-Dollar */
  usdZuEur: number;
  /** Preistabelle je Modell (US-Dollar je 1 Mio. Token); Euro = Dollar × usdZuEur */
  preise: Record<string, { eingabeUsd: number; ausgabeUsd: number }>;
}

export const STANDARD_KI: KiEinstellungen = {
  an: false,
  schluessel: '',
  modell: 'claude-haiku-5-5',
  tutorModell: 'claude-haiku-5-5',
  deckelEuro: 5,
  usdZuEur: 0.86,
  preise: Object.fromEntries(KI_MODELLE.map((m) => [m.id, { eingabeUsd: m.eingabeUsd, ausgabeUsd: m.ausgabeUsd }])),
};

const SCHLUESSEL = 'ki';

export async function ladeKiEinstellungen(d: LernDb): Promise<KiEinstellungen> {
  const roh = (await d.kieinstellungen.get(SCHLUESSEL))?.wert as Partial<KiEinstellungen> | undefined;
  return { ...STANDARD_KI, ...roh, preise: { ...STANDARD_KI.preise, ...roh?.preise } };
}

export async function speichereKiEinstellungen(d: LernDb, teil: Partial<KiEinstellungen>): Promise<void> {
  // In einer Transaktion, damit schnell aufeinanderfolgende Änderungen sich nicht gegenseitig überschreiben.
  await d.transaction('rw', d.kieinstellungen, async () => {
    const alt = await ladeKiEinstellungen(d);
    await d.kieinstellungen.put({ schluessel: SCHLUESSEL, wert: { ...alt, ...teil } });
  });
}

/** KI ist nur nutzbar, wenn eingeschaltet und ein Schlüssel hinterlegt ist. */
export const kiBereit = (e: KiEinstellungen): boolean => e.an && e.schluessel.trim() !== '';

// ---------- Kosten ----------

export interface Nutzung { inputTokens: number; outputTokens: number }

/**
 * Preis eines Modells. Die API kann eine längere Bezeichnung zurückmelden (z. B. mit Datumszusatz);
 * dann gilt der Eintrag, mit dem sie beginnt, sonst der des angefragten Modells.
 */
function preisFuer(e: KiEinstellungen, modell: string, angefragt?: string) {
  const praefix = Object.keys(e.preise).sort((a, b) => b.length - a.length).find((k) => modell.startsWith(k));
  return e.preise[modell] ?? (praefix ? e.preise[praefix] : undefined) ?? (angefragt ? e.preise[angefragt] : undefined)
    ?? e.preise[e.modell] ?? STANDARD_KI.preise['claude-haiku-5-5']!;
}

/** Tatsächliche Kosten in Euro aus der `usage` einer Antwort. */
export function kostenEuro(n: Nutzung, modell: string, e: KiEinstellungen, angefragt?: string): number {
  const p = preisFuer(e, modell, angefragt);
  return ((n.inputTokens * p.eingabeUsd + n.outputTokens * p.ausgabeUsd) / 1_000_000) * e.usdZuEur;
}

/**
 * Grobe Token-Schätzung: Zeichen / 4 (Bauauftrag). Deutsche Fachsprache zerfällt in mehr Token als
 * Englisch, darum 25 % Aufschlag – die Schätzung soll eher zu hoch als zu niedrig liegen.
 */
export const schaetzeTokens = (zeichen: number): number => Math.ceil((zeichen / 4) * 1.25);

/** Höchstkosten eines Aufrufs: geschätzte Eingabe + volle maximale Ausgabe. */
export function schaetzeKosten(eingabeZeichen: number, maxAusgabe: number, modell: string, e: KiEinstellungen): number {
  return kostenEuro({ inputTokens: schaetzeTokens(eingabeZeichen), outputTokens: maxAusgabe }, modell, e);
}

// ---------- Budget ----------

export const monatsSchluessel = (zeit: Date): string =>
  `${zeit.getFullYear()}-${String(zeit.getMonth() + 1).padStart(2, '0')}`;

/** Erster des nächsten Monats (lokale Zeit), ab dem die Sperre fällt. */
export function naechsterMonatserster(jetzt: Date): Date {
  return new Date(jetzt.getFullYear(), jetzt.getMonth() + 1, 1);
}

export function verbrauchImMonat(eintraege: KiVerbrauch[], jetzt: Date): number {
  const m = monatsSchluessel(jetzt);
  return eintraege.filter((v) => monatsSchluessel(new Date(v.zeitpunkt)) === m).reduce((s, v) => s + v.euro, 0);
}

export async function ladeVerbrauch(d: LernDb, jetzt: Date): Promise<number> {
  const ab = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1).toISOString();
  return verbrauchImMonat(await d.kiverbrauch.where('zeitpunkt').aboveOrEqual(ab).toArray(), jetzt);
}

/** Vorgemerkte Höchstkosten laufender Aufrufe (damit parallele Aufrufe den Deckel nicht gemeinsam reißen). */
let reserviert = 0;
export const reservierteKosten = () => reserviert;

export type BudgetPruefung = { ok: true; rest: number } | { ok: false; gesperrt: boolean; meldung: string; rest: number };

const datumText = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;

export function pruefeBudget(verbrauch: number, schaetzung: number, e: KiEinstellungen, jetzt: Date, vorgemerkt = 0): BudgetPruefung {
  const rest = e.deckelEuro - verbrauch - vorgemerkt;
  if (verbrauch >= e.deckelEuro) {
    return { ok: false, gesperrt: true, rest: Math.max(0, rest),
      meldung: `Monatsdeckel von ${euro(e.deckelEuro)} erreicht. Die KI ist bis zum ${datumText(naechsterMonatserster(jetzt))} gesperrt.` };
  }
  if (schaetzung > rest) {
    return { ok: false, gesperrt: false, rest: Math.max(0, rest),
      meldung: `Dieser Aufruf könnte bis zu ${euro(schaetzung)} kosten, im Monatsbudget sind nur noch ${euro(Math.max(0, rest))} frei.` };
  }
  return { ok: true, rest };
}

export function euro(betrag: number): string {
  const stellen = betrag !== 0 && Math.abs(betrag) < 0.1 ? 4 : 2;
  return betrag.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: stellen }) + ' €';
}

// ---------- Aufruf ----------

export type KiZweck = 'vorschlagen' | 'erklaeren' | 'tutor' | 'bewerten' | 'test' | 'pruefer_frage' | 'pruefer_bewertung' | 'fall_vorschlagen';

/** Maximale Ausgabelänge je Zweck (Token, einschließlich Denkschritte des Modells). */
export const MAX_AUSGABE: Record<KiZweck, number> = {
  vorschlagen: 6000,
  erklaeren: 1500,
  tutor: 2000,
  bewerten: 800,
  test: 200,
  // Phase 3 (M19)
  pruefer_frage: 600,
  pruefer_bewertung: 800,
  fall_vorschlagen: 2000,
};

export interface KiNachricht { role: 'user' | 'assistant'; content: string }

export interface KiAnfrage {
  zweck: KiZweck;
  system: string;
  nachrichten: KiNachricht[];
  /** Standard: Einstellung `modell`; der Tutor nutzt `tutorModell`. */
  modell?: string;
}

export type KiErgebnis =
  | { ok: true; text: string; euro: number; abgeschnitten: boolean }
  | { ok: false; meldung: string; gesperrt?: boolean };

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

interface ApiAntwort {
  model?: string;
  content?: { type: string; text?: string }[];
  stop_reason?: string;
  usage?: { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
}

function fehlerText(status: number, koerper: string): string {
  if (status === 401) return 'Der API-Schlüssel wurde abgelehnt. Bitte in den Einstellungen prüfen.';
  if (status === 403) return 'Der Schlüssel hat keine Berechtigung für diese Anfrage.';
  if (status === 429) return 'Zu viele Anfragen oder Ausgabenlimit beim Anbieter erreicht. Bitte später erneut versuchen.';
  if (status === 529 || status === 503) return 'Der KI-Dienst ist gerade überlastet. Bitte später erneut versuchen.';
  let detail = '';
  try { detail = (JSON.parse(koerper) as { error?: { message?: string } }).error?.message ?? ''; } catch { /* kein JSON */ }
  return `Die KI-Anfrage ist fehlgeschlagen (${status})${detail ? `: ${detail}` : '.'}`;
}

/**
 * Der einzige Netzaufruf der App. Prüft vorher Schalter, Schlüssel und Budget (Schätzung gegen Restbudget),
 * verbucht danach die tatsächliche `usage` in `kiverbrauch`.
 */
export async function rufeKi(d: LernDb, anfrage: KiAnfrage, jetzt: Date, fetchFn: FetchFn = (u, i) => fetch(u, i)): Promise<KiErgebnis> {
  const e = await ladeKiEinstellungen(d);
  if (!kiBereit(e)) return { ok: false, meldung: 'Die KI ist ausgeschaltet oder es ist kein API-Schlüssel hinterlegt (Einstellungen → KI).' };
  const modell = anfrage.modell ?? e.modell;
  const maxAusgabe = MAX_AUSGABE[anfrage.zweck];
  const zeichen = anfrage.system.length + anfrage.nachrichten.reduce((s, n) => s + n.content.length, 0);
  const schaetzung = schaetzeKosten(zeichen, maxAusgabe, modell, e);
  const budget = pruefeBudget(await ladeVerbrauch(d, jetzt), schaetzung, e, jetzt, reserviert);
  if (!budget.ok) return { ok: false, meldung: budget.meldung, gesperrt: budget.gesperrt };

  reserviert += schaetzung;
  try {
    const koerper: Record<string, unknown> = {
      model: modell,
      max_tokens: maxAusgabe,
      system: anfrage.system,
      messages: anfrage.nachrichten,
      output_config: { effort: anfrage.zweck === 'vorschlagen' ? 'medium' : 'low' },
    };
    let antwort: Response;
    try {
      antwort = await fetchFn(KI_ENDPUNKT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': e.schluessel.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify(koerper),
      });
    } catch {
      return { ok: false, meldung: 'Keine Verbindung zum KI-Dienst. Bist du online?' };
    }
    const text = await antwort.text();
    if (!antwort.ok) return { ok: false, meldung: fehlerText(antwort.status, text) };
    let daten: ApiAntwort;
    try { daten = JSON.parse(text) as ApiAntwort; } catch { return { ok: false, meldung: 'Die Antwort des KI-Dienstes war unverständlich.' }; }

    const u = daten.usage ?? {};
    const nutzung: Nutzung = {
      inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
      outputTokens: u.output_tokens ?? 0,
    };
    const betrag = kostenEuro(nutzung, daten.model ?? modell, e, modell);
    await d.kiverbrauch.add({
      id: crypto.randomUUID(), zeitpunkt: jetzt.toISOString(), modell: daten.model ?? modell,
      inputTokens: nutzung.inputTokens, outputTokens: nutzung.outputTokens, euro: betrag, zweck: anfrage.zweck,
    });
    if (daten.stop_reason === 'refusal') return { ok: false, meldung: 'Die KI hat diese Anfrage abgelehnt.' };
    const ausgabe = (daten.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('').trim();
    return { ok: true, text: ausgabe, euro: betrag, abgeschnitten: daten.stop_reason === 'max_tokens' };
  } finally {
    reserviert = Math.max(0, reserviert - schaetzung);
  }
}

/** Zieht das erste JSON-Objekt aus einer Antwort (auch in ```json-Blöcken). */
export function jsonAus(text: string): unknown {
  const block = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1] ?? text;
  const start = block.indexOf('{');
  const ende = block.lastIndexOf('}');
  if (start < 0 || ende <= start) return null;
  try { return JSON.parse(block.slice(start, ende + 1)); } catch { return null; }
}
