import { db, leseMeta, schreibeMeta } from '../../db/db';
import { importiereKartenpaket } from '../../domain/kartenpaket';
// Eingebaute Wissenspakete (2026-12-10, Kilian): selbst geschriebene Karten mit Hintergrund, Wortherkunft und Quellen –
// keine Schulunterlagen. Gebündelt wie das Beispiel (eigener Server, Offline-Cache), also kein fremder Netzaufruf.
import basisUrl from '../../../wissen/basis.kartenpaket.json?url';
import vertiefungUrl from '../../../wissen/vertiefung.kartenpaket.json?url';
import praxisUrl from '../../../wissen/op-praxis.kartenpaket.json?url';
import gesundheitUrl from '../../../wissen/gesundheit.kartenpaket.json?url';

export interface Wissenspaket { id: string; titel: string; text: string; url: string }

export const WISSENSPAKETE: readonly Wissenspaket[] = [
  { id: 'wissen-ota-basis', titel: 'Wissenspaket OTA – Grundlagen', text: 'Karten zu allen 8 Kompetenzschwerpunkten mit Hintergrund und Quellen', url: basisUrl },
  { id: 'wissen-op-praxis', titel: 'Wissenspaket OP-Praxis', text: 'Instrumente, Lagerungen, Naht und Wundverschluss, Notfälle im OP, Sterilgut', url: praxisUrl },
  { id: 'wissen-gesundheit', titel: 'Wissenspaket Gesundheit, Stress und Arbeitsplatz', text: 'Systeme, Salutogenese, Prävention, Arbeitsschutz und Lärm, Stress, Resilienz, ambulantes Operieren – mit Fällen', url: gesundheitUrl },
  { id: 'wissen-vertiefung-medizin', titel: 'Vertiefung fürs Medizinstudium', text: 'Anatomie, Physiologie und Chirurgie auf Studienniveau, mit Wortherkunft', url: vertiefungUrl },
];

/** Inhaltsstand der Pakete. Erhöhen, wenn Karten ergänzt oder korrigiert werden: dann lädt jedes Gerät sie einmal neu
 *  (unveränderte Karten bleiben, geänderte kommen wieder nach „Prüfen“, selbst bearbeitete werden nicht überschrieben). */
export const WISSEN_STAND = '2026-12-12.1';

type WissenMeta = Record<string, { stand?: string; entfernt?: boolean }>;
const META = 'wissenspakete';

export const istWissenspaket = (paketId: string | undefined) => !!paketId && WISSENSPAKETE.some((w) => w.id === paketId);

async function importiere(w: Wissenspaket): Promise<number> {
  const antwort = await fetch(w.url);
  if (!antwort.ok) throw new Error('Wissenspaket nicht gefunden.');
  const r = await importiereKartenpaket(await antwort.text(), db);
  if (!r.ok) throw new Error(r.fehler.join(' '));
  return r.neu;
}

/** Beim App-Start: fehlende oder veraltete Wissenspakete laden – außer der Nutzer hat sie entfernt. */
export async function ladeWissenAutomatisch(): Promise<void> {
  // Testhaken: E2E-Tests mit festen Kartenzahlen schalten das automatische Laden ab
  if (localStorage.getItem('ota-ohne-wissen') === '1') return;
  const meta = (await leseMeta<WissenMeta>(META)) ?? {};
  let geaendert = false;
  for (const w of WISSENSPAKETE) {
    const m = meta[w.id];
    if (m?.entfernt || m?.stand === WISSEN_STAND) continue;
    await importiere(w);
    meta[w.id] = { stand: WISSEN_STAND };
    geaendert = true;
  }
  if (geaendert) await schreibeMeta(META, meta);
}

/** Von Hand (wieder) laden, z. B. nach dem Entfernen. */
export async function ladeWissenspaket(id: string): Promise<number> {
  const w = WISSENSPAKETE.find((x) => x.id === id);
  if (!w) return 0;
  const n = await importiere(w);
  const meta = (await leseMeta<WissenMeta>(META)) ?? {};
  meta[id] = { stand: WISSEN_STAND };
  await schreibeMeta(META, meta);
  return n;
}

/** Nach „Entfernen“: nicht automatisch zurückholen. */
export async function merkeWissenEntfernt(id: string): Promise<void> {
  if (!istWissenspaket(id)) return;
  const meta = (await leseMeta<WissenMeta>(META)) ?? {};
  meta[id] = { ...meta[id], entfernt: true };
  await schreibeMeta(META, meta);
}
