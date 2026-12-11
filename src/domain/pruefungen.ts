import type { Card } from 'ts-fsrs';
import { ladeEinstellungen, speichereEinstellungen, type LernDb } from '../db/db';
import type { Einstellungen, Karte, Lernpfad, Pruefung, PruefungsArt } from '../db/typen';
import { abfragenFuerKarte } from './abfragen';
import { karteSicher } from './fortschritt';
import { stationenDerSchwerpunkte } from './schwerpunkte';
import { lerntagSchluessel } from './zeit';

// Prüfungskalender (Phase 2, M11): reine Logik ohne UI.

export const PRUEFUNGS_ARTEN: Record<PruefungsArt, string> = {
  schulklausur: 'Schulklausur',
  zwischenpruefung: 'Zwischenprüfung',
  staatlich_schriftlich: 'Staatliche Prüfung, schriftlich',
  staatlich_muendlich: 'Staatliche Prüfung, mündlich',
  staatlich_praktisch: 'Staatliche Prüfung, praktisch',
  sonstige: 'Sonstige',
};

/** Neue Karten sollen bis so viele Tage vor dem Termin eingeführt sein. */
export const PUFFER_TAGE = 2;

const utcTag = (datum: string) => { const [j, m, t] = datum.split('-').map(Number); return Date.UTC(j!, m! - 1, t!); };

/** Datum JJJJ-MM-TT um n Tage verschieben. */
export function plusTage(datum: string, n: number): string {
  return new Date(utcTag(datum) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Kalendertage vom heutigen Lerntag bis zum Termin (0 = heute, negativ = vorbei). */
export function tageBis(datum: string, jetzt: Date): number {
  return Math.round((utcTag(datum) - utcTag(lerntagSchluessel(jetzt))) / 86_400_000);
}

const sortiert = (p: Pruefung[]) => [...p].sort((a, b) => a.datum.localeCompare(b.datum) || (a.uhrzeit ?? '').localeCompare(b.uhrzeit ?? '') || a.titel.localeCompare(b.titel));

export const aktive = (p: Pruefung[]) => p.filter((x) => !x.geloescht);

/** Kommende Termine (ab heute), nach Datum. */
export function kommende(p: Pruefung[], jetzt: Date): Pruefung[] {
  return sortiert(aktive(p).filter((x) => tageBis(x.datum, jetzt) >= 0));
}

/** Mehrere Termine: der nächste gewinnt. */
export function naechstePruefung(p: Pruefung[], jetzt: Date): Pruefung | undefined {
  return kommende(p, jetzt)[0];
}

/** Vergangene Termine ohne eingetragenes Ergebnis (Aufforderung auf „Heute“). */
export function ohneErgebnis(p: Pruefung[], jetzt: Date): Pruefung[] {
  return sortiert(aktive(p).filter((x) => tageBis(x.datum, jetzt) < 0 && !x.ergebnis?.trim()));
}

/** Stations-Schlüssel `lernpfadId/stationId` einer Prüfung. */
export const stoffSchluessel = (k: Pick<Karte, 'lernpfadId' | 'stationId'>) => `${k.lernpfadId}/${k.stationId}`;

export function stoffKarten(pruefung: Pick<Pruefung, 'stationIds'>, karten: Karte[]): Karte[] {
  const s = new Set(pruefung.stationIds);
  return karten.filter((k) => k.status !== 'verworfen' && s.has(stoffSchluessel(k)));
}

/** „Stoff bereit“: Anteil sicherer Karten der zugeordneten Stationen (0–1); null ohne Karten. */
export function stoffBereit(pruefung: Pick<Pruefung, 'stationIds'>, karten: Karte[], zustaende: Map<string, Card>, jetzt: Date): number | null {
  const stoff = stoffKarten(pruefung, karten);
  if (!stoff.length) return null;
  return stoff.filter((k) => karteSicher(k, zustaende, jetzt)).length / stoff.length;
}

export interface Lernplan {
  /** noch nicht eingeführte Abfragen angenommener Karten des Stoffs */
  neuRest: number;
  /** Tage, an denen noch eingeführt werden kann (heute bis Termin − 2, mindestens 1) */
  tage: number;
  /** empfohlene neue Abfragen pro Tag */
  empfohlen: number;
  /** letzter Einführungstag (JJJJ-MM-TT) */
  bis: string;
}

/**
 * Empfehlung: so viele neue pro Tag, dass alle neuen Karten des Stoffs bis 2 Tage vor dem Termin eingeführt sind.
 * Heute zählt als erster Tag. Liegt der Termin näher als 3 Tage, bleibt nur heute.
 */
export function lernplan(pruefung: Pruefung, karten: Karte[], zustaende: Map<string, Card>, jetzt: Date): Lernplan {
  const neuRest = stoffKarten(pruefung, karten)
    .filter((k) => k.status === 'geprueft')
    .flatMap((k) => abfragenFuerKarte(k))
    .filter((a) => !zustaende.has(a.abfrageId)).length;
  const tage = Math.max(1, tageBis(pruefung.datum, jetzt) - PUFFER_TAGE + 1);
  const heute = lerntagSchluessel(jetzt);
  const bis = plusTage(pruefung.datum, -PUFFER_TAGE) < heute ? heute : plusTage(pruefung.datum, -PUFFER_TAGE);
  return { neuRest, tage, empfohlen: Math.ceil(neuRest / tage), bis };
}

/** Tageskontingent neuer Karten: übernommener Lernplan bis zu seinem letzten Tag, sonst die Einstellung. */
export function effektiveNeueProTag(e: Pick<Einstellungen, 'neueProTag' | 'neuePlan'>, jetzt: Date): number {
  if (e.neuePlan && lerntagSchluessel(jetzt) <= e.neuePlan.bis) return e.neuePlan.wert;
  return e.neueProTag;
}

/**
 * Stoff einer Prüfung mit Kompetenzschwerpunkten (Phase 3, M18): gewählte Stationen plus alle Stationen der SP –
 * auch solche, die erst nach dem Anlegen des Termins dazukommen. Ohne SP unverändert.
 */
export function mitSpStoff<P extends Pick<Pruefung, 'stationIds' | 'schwerpunkte' | 'themen'>>(p: P, lernpfade: Lernpfad[]): P {
  if (!p.schwerpunkte?.length && !p.themen?.length) return p;
  // Module und Themen: ein gewähltes Thema bringt alle seine Stationen mit (auch nach einem weiteren PDF neu hinzugekommene)
  const themen = new Set(p.themen ?? []);
  const ausThemen = lernpfade.filter((lp) => themen.has(lp.id)).flatMap(alleStationen);
  return { ...p, stationIds: [...new Set([...p.stationIds, ...ausThemen, ...stationenDerSchwerpunkte(lernpfade, p.schwerpunkte ?? [])])].sort() };
}

/** Stationen, deren neue Karten bevorzugt eingeführt werden (Stoff der nächsten Prüfung). */
export function vorrangStationen(p: Pruefung[], jetzt: Date, lernpfade: Lernpfad[] = []): Set<string> {
  const naechste = naechstePruefung(p, jetzt);
  return new Set(naechste ? mitSpStoff(naechste, lernpfade).stationIds : []);
}

/** Stoff-Auswahl: ganze Lernpfade als Abkürzung für alle ihre Stationen. */
export function alleStationen(lp: Lernpfad): string[] {
  return lp.stationen.map((s) => `${lp.id}/${s.id}`);
}

// ---------- iCalendar (.ics, RFC 5545) ----------

function icsText(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Zeilen über 75 Oktette falten (Fortsetzung beginnt mit einem Leerzeichen). */
function falteZeile(z: string): string {
  const bytes = new TextEncoder();
  if (bytes.encode(z).length <= 75) return z;
  const teile: string[] = [];
  let aktuell = '';
  for (const zeichen of z) {
    const grenze = teile.length === 0 ? 75 : 74;
    if (bytes.encode(aktuell + zeichen).length > grenze) { teile.push(aktuell); aktuell = ''; }
    aktuell += zeichen;
  }
  teile.push(aktuell);
  return teile.join('\r\n ');
}

const kompakt = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/**
 * Kalenderdatei für einen oder mehrere Termine. Mit Uhrzeit: lokale (schwebende) Zeit, Dauer 2 Stunden;
 * ohne Uhrzeit: ganztägig. Erinnerung einen Tag vorher.
 */
export function erzeugeIcs(pruefungen: Pruefung[], jetzt: Date): string {
  const z: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OTA-Lernapp//Pruefungskalender//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const p of sortiert(aktive(pruefungen))) {
    const datum = p.datum.replace(/-/g, '');
    z.push('BEGIN:VEVENT', `UID:${p.id}@ota-lernapp`, `DTSTAMP:${kompakt(jetzt.toISOString())}`);
    if (p.uhrzeit) {
      z.push(`DTSTART:${datum}T${p.uhrzeit.replace(':', '')}00`, 'DURATION:PT2H');
    } else {
      z.push(`DTSTART;VALUE=DATE:${datum}`, `DTEND;VALUE=DATE:${plusTage(p.datum, 1).replace(/-/g, '')}`);
    }
    z.push(`SUMMARY:${icsText(p.titel)}`);
    if (p.ort) z.push(`LOCATION:${icsText(p.ort)}`);
    const beschreibung = [PRUEFUNGS_ARTEN[p.art], p.notiz ?? ''].filter(Boolean).join('\n');
    z.push(`DESCRIPTION:${icsText(beschreibung)}`);
    z.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(p.titel)}`, 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
  }
  z.push('END:VCALENDAR');
  return z.map(falteZeile).join('\r\n') + '\r\n';
}

/**
 * Tägliche Lern-Erinnerung als wiederkehrender Kalendertermin (2026-12-11, nachts): Die App hat keine Benachrichtigungen
 * (ohne Server feuern sie nur bei geöffneter App). Die Kalender-App des Geräts erinnert dagegen zuverlässig – offline.
 * Schwebende Ortszeit ab dem heutigen Datum, Dauer = Tagesziel, Alarm zum Beginn; feste UID, damit ein erneuter Import
 * in vielen Kalendern den alten Termin ersetzt.
 */
export function erinnerungsIcs(o: { uhrzeit: string; werktags: boolean; minuten: number; appUrl?: string }, jetzt: Date): string {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(o.uhrzeit)) throw new Error('Uhrzeit muss HH:MM sein');
  const heute = `${jetzt.getFullYear()}${String(jetzt.getMonth() + 1).padStart(2, '0')}${String(jetzt.getDate()).padStart(2, '0')}`;
  const titel = 'Lernen mit der OTA-Lern-App';
  const z = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OTA-Lernapp//Lernerinnerung//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', 'UID:lernerinnerung@ota-lernapp', `DTSTAMP:${kompakt(jetzt.toISOString())}`,
    `DTSTART:${heute}T${o.uhrzeit.replace(':', '')}00`, `DURATION:PT${Math.max(1, Math.round(o.minuten))}M`,
    o.werktags ? 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' : 'RRULE:FREQ=DAILY',
    `SUMMARY:${icsText(titel)}`,
    `DESCRIPTION:${icsText(`Tagesziel: ${Math.round(o.minuten)} Minuten. Fällige Karten wiederholen, ein paar neue lernen.${o.appUrl ? `\n${o.appUrl}` : ''}`)}`,
    ...(o.appUrl ? [`URL:${o.appUrl}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(titel)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return z.map(falteZeile).join('\r\n') + '\r\n';
}

/** Dateiname für den Export, z. B. „pruefung-2027-01-15.ics“. */
export function icsDateiname(p?: Pruefung): string {
  return p ? `pruefung-${p.datum}.ics` : 'pruefungen.ics';
}

// ---------- Speichern ----------

export type PruefungsEntwurf = Omit<Pruefung, 'id' | 'geaendertAm' | 'geloescht'> & { id?: string };

export function pruefePruefung(p: PruefungsEntwurf): string[] {
  const f: string[] = [];
  if (!p.titel.trim()) f.push('Bitte einen Titel eingeben.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.datum) || plusTage(p.datum, 0) !== p.datum) f.push('Bitte ein gültiges Datum wählen.');
  if (p.uhrzeit && !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.uhrzeit)) f.push('Die Uhrzeit muss die Form HH:MM haben.');
  if (!(p.art in PRUEFUNGS_ARTEN)) f.push('Unbekannte Prüfungsart.');
  return f;
}

export async function speicherePruefung(d: LernDb, p: PruefungsEntwurf, jetzt: Date): Promise<{ ok: true; pruefung: Pruefung } | { ok: false; fehler: string[] }> {
  const fehler = pruefePruefung(p);
  if (fehler.length) return { ok: false, fehler };
  const leer = (t?: string) => (t?.trim() ? t.trim() : undefined);
  const pruefung: Pruefung = {
    id: p.id ?? crypto.randomUUID(), titel: p.titel.trim(), art: p.art, datum: p.datum, uhrzeit: leer(p.uhrzeit), ort: leer(p.ort),
    notiz: leer(p.notiz), ergebnis: leer(p.ergebnis), stationIds: [...new Set(p.stationIds)].sort(), geaendertAm: jetzt.toISOString(),
    schwerpunkte: p.schwerpunkte?.length ? [...new Set(p.schwerpunkte)].sort((a, b) => a - b) : undefined,
    themen: p.themen?.length ? [...new Set(p.themen)].sort() : undefined,
    klausur: p.art === 'staatlich_schriftlich' ? p.klausur : undefined,
  };
  for (const k of Object.keys(pruefung) as (keyof Pruefung)[]) if (pruefung[k] === undefined) delete pruefung[k];
  await d.pruefungen.put(pruefung);
  return { ok: true, pruefung };
}

/** Löschen als Markierung, damit der Abgleich zwischen Geräten das Löschen übernimmt. */
export async function loeschePruefung(d: LernDb, id: string, jetzt: Date): Promise<void> {
  await d.transaction('rw', d.pruefungen, d.meta, async () => {
    await d.pruefungen.update(id, { geloescht: true, geaendertAm: jetzt.toISOString() });
    const e = await ladeEinstellungen(d);
    if (e.neuePlan?.pruefungId === id) { delete e.neuePlan; await d.meta.put({ schluessel: 'einstellungen', wert: e }); }
  });
}

/** „übernehmen“: setzt das Tageskontingent neuer Karten bis zum letzten Einführungstag. */
export async function uebernehmePlan(d: LernDb, pruefung: Pruefung, plan: Lernplan): Promise<void> {
  await speichereEinstellungen({ neuePlan: { wert: plan.empfohlen, bis: plan.bis, pruefungId: pruefung.id } }, d);
}
