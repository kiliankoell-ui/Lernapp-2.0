import type { LernDb } from '../db/db';
import type { Dokument, Karte, Lernpfad, Modul } from '../db/typen';
import { stoffSchluessel } from './pruefungen';
import { stationFuer } from './regeluebernahme';
import { istSpNummer, mitSchwerpunkten, spNummern } from './schwerpunkte';

// Module und Themen (2026-12-11, Kilian): Modul → Thema (= Lernpfad) → Stationen (Abschnitte der PDFs).
// „Heute“ lernt über alle Themen hinweg; auf „Lernpfad“ lernt man ein Thema gezielt; Prüfungen wählen ganze Themen.

const sauber = (sp: readonly number[]) => [...new Set(sp)].filter(istSpNummer).sort((a, b) => a - b);

/** Themen, die angezeigt werden (zusammengelegte bleiben nur für den Abgleich stehen) */
export const sichtbareThemen = (lernpfade: Lernpfad[]) => lernpfade.filter((lp) => !lp.zusammengelegtIn);

export const aktiveModule = (module: Modul[]) =>
  module.filter((m) => !m.geloescht).sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true }));

/** Thema eines PDFs: gewählte Zuordnung, sonst wie bisher ein eigener Lernpfad je PDF */
export const dokumentThemaId = (dok: Pick<Dokument, 'id' | 'lernpfadId'>) => dok.lernpfadId ?? `regel/${dok.id}`;

export interface ModulGruppe {
  modul: Modul | null;
  themen: Lernpfad[];
}

/** Themen nach Modulen gruppiert; Module alphabetisch (Zahlen natürlich), „Ohne Modul“ zuletzt. */
export function gruppiereNachModul(lernpfade: Lernpfad[], module: Modul[], sortiere: (a: Lernpfad, b: Lernpfad) => number): ModulGruppe[] {
  const aktiv = aktiveModule(module);
  const ids = new Set(aktiv.map((m) => m.id));
  const themen = sichtbareThemen(lernpfade);
  const gruppen: ModulGruppe[] = aktiv.map((m) => ({ modul: m, themen: themen.filter((lp) => lp.modulId === m.id).sort(sortiere) }));
  const ohne = themen.filter((lp) => !lp.modulId || !ids.has(lp.modulId)).sort(sortiere);
  if (ohne.length) gruppen.push({ modul: null, themen: ohne });
  return gruppen;
}

export async function legeModulAn(d: LernDb, titel: string, jetzt: Date, schwerpunkte: readonly number[] = []): Promise<Modul> {
  const modul: Modul = { id: crypto.randomUUID(), titel: titel.trim(), geaendertAm: jetzt.toISOString(), ...(schwerpunkte.length ? { schwerpunkte: sauber(schwerpunkte) } : {}) };
  await d.module.put(modul);
  return modul;
}

/** Titel und/oder SP ändern. Neue SP gelten für alle Themen des Moduls (einzelne Themen/Stationen können danach abweichen). */
export async function aendereModul(d: LernDb, id: string, aenderung: { titel?: string; schwerpunkte?: readonly number[] }, jetzt: Date): Promise<void> {
  await d.transaction('rw', d.module, d.lernpfade, async () => {
    const m = await d.module.get(id);
    if (!m) return;
    const zeit = jetzt.toISOString();
    const neu: Modul = { ...m, geaendertAm: zeit };
    if (aenderung.titel !== undefined && aenderung.titel.trim()) neu.titel = aenderung.titel.trim();
    if (aenderung.schwerpunkte) {
      const sp = sauber(aenderung.schwerpunkte);
      if (sp.length) neu.schwerpunkte = sp; else delete neu.schwerpunkte;
      for (const lp of await d.lernpfade.filter((l) => l.modulId === id).toArray()) {
        await d.lernpfade.put({ ...lp, schwerpunkte: mitSchwerpunkten(lp.schwerpunkte, sp), geaendertAm: zeit });
      }
    }
    await d.module.put(neu);
  });
}

/** Modul löschen: Markierung (übersteht den Abgleich); seine Themen stehen danach unter „Ohne Modul“. Karten bleiben. */
export async function loescheModul(d: LernDb, id: string, jetzt: Date): Promise<void> {
  await d.transaction('rw', d.module, d.lernpfade, async () => {
    const zeit = jetzt.toISOString();
    await d.module.update(id, { geloescht: true, geaendertAm: zeit });
    for (const lp of await d.lernpfade.filter((l) => l.modulId === id).toArray()) {
      const { modulId: _m, ...rest } = lp;
      await d.lernpfade.put({ ...rest, geaendertAm: zeit });
    }
  });
}

/** Neues (leeres) Thema; die SP des Moduls gelten auch für das Thema. */
export async function legeThemaAn(d: LernDb, titel: string, modulId: string | undefined, jetzt: Date): Promise<Lernpfad> {
  const modul = modulId ? await d.module.get(modulId) : undefined;
  const lp: Lernpfad = {
    id: `thema/${crypto.randomUUID()}`, titel: titel.trim(), schwerpunkte: [...(modul?.schwerpunkte ?? [])], stationen: [],
    geaendertAm: jetzt.toISOString(), eigenerTitel: true, ...(modul ? { modulId: modul.id } : {}),
  };
  await d.lernpfade.put(lp);
  return lp;
}

/** Thema einem Modul zuordnen (`undefined` = ohne Modul). Hat das Thema noch keine SP, übernimmt es die des Moduls. */
export async function ordneThemaZu(d: LernDb, lernpfadId: string, modulId: string | undefined, jetzt: Date): Promise<void> {
  await d.transaction('rw', d.module, d.lernpfade, async () => {
    const lp = await d.lernpfade.get(lernpfadId);
    if (!lp) return;
    const { modulId: _alt, ...rest } = lp;
    const modul = modulId ? await d.module.get(modulId) : undefined;
    const sp = !spNummern(lp.schwerpunkte).length && modul?.schwerpunkte?.length ? mitSchwerpunkten(lp.schwerpunkte, modul.schwerpunkte) : lp.schwerpunkte;
    await d.lernpfade.put({ ...rest, schwerpunkte: sp, geaendertAm: jetzt.toISOString(), ...(modul ? { modulId: modul.id } : {}) });
  });
}

export async function benenneThemaUm(d: LernDb, lernpfadId: string, titel: string, jetzt: Date): Promise<void> {
  if (!titel.trim()) return;
  await d.lernpfade.update(lernpfadId, { titel: titel.trim(), eigenerTitel: true, geaendertAm: jetzt.toISOString() });
}

/** PDF einem Thema zuordnen: künftige Regel- und KI-Vorschläge landen dort. */
export async function ordneDokumentZu(d: LernDb, dokumentId: string, lernpfadId: string): Promise<void> {
  await d.dokumente.update(dokumentId, { lernpfadId });
}

export interface ZusammenlegenBericht { karten: number; stationen: number }

/**
 * Thema `quelleId` in Thema `zielId` verschieben: Stationen gleichen Titels werden eins, Karten ziehen um (mit `geaendertAm`,
 * damit der Abgleich den Umzug auf andere Geräte bringt; `bearbeitet`, damit ein Paket-Re-Import sie nicht zurückholt).
 * Lernstände bleiben (FSRS hängt an der Abfrage, nicht am Thema). Prüfungen und PDFs zeigen danach auf das Ziel.
 * Das alte Thema bleibt leer mit `zusammengelegtIn` stehen (ausgeblendet), damit ein Abgleich es nicht neu anlegt.
 */
export async function legeThemenZusammen(d: LernDb, quelleId: string, zielId: string, jetzt: Date): Promise<ZusammenlegenBericht> {
  if (quelleId === zielId) return { karten: 0, stationen: 0 };
  return d.transaction('rw', [d.lernpfade, d.karten, d.pruefungen, d.dokumente], async () => {
    const quelle = await d.lernpfade.get(quelleId);
    const ziel = await d.lernpfade.get(zielId);
    if (!quelle || !ziel) return { karten: 0, stationen: 0 };
    const zeit = jetzt.toISOString();
    const vorher = ziel.stationen.length;
    const zuordnung = new Map<string, string>(); // alte Station → neue Station
    for (const st of [...quelle.stationen].sort((a, b) => a.reihenfolge - b.reihenfolge)) {
      const neu = stationFuer(ziel, st.titel);
      if (st.schwerpunkte && !neu.schwerpunkte) neu.schwerpunkte = [...st.schwerpunkte];
      zuordnung.set(st.id, neu.id);
    }
    const karten = await d.karten.where('lernpfadId').equals(quelleId).toArray();
    for (const k of karten) {
      // Karte in einer Station, die der Lernpfad nicht (mehr) kennt → Station gleichen Namens anlegen
      const stationId = zuordnung.get(k.stationId) ?? stationFuer(ziel, k.stationId).id;
      const neu: Karte = { ...k, lernpfadId: zielId, stationId, bearbeitet: true, geaendertAm: zeit };
      await d.karten.put(neu);
    }
    await d.lernpfade.put({ ...ziel, geaendertAm: zeit });
    await d.lernpfade.put({ ...quelle, stationen: [], zusammengelegtIn: zielId, geaendertAm: zeit });

    const neuerSchluessel = (s: string) => {
      if (!s.startsWith(quelleId + '/')) return s;
      const st = s.slice(quelleId.length + 1);
      return stoffSchluessel({ lernpfadId: zielId, stationId: zuordnung.get(st) ?? st });
    };
    for (const p of await d.pruefungen.toArray()) {
      const betrifft = p.stationIds.some((s) => s.startsWith(quelleId + '/')) || p.themen?.includes(quelleId);
      if (!betrifft) continue;
      await d.pruefungen.put({
        ...p, stationIds: [...new Set(p.stationIds.map(neuerSchluessel))].sort(), geaendertAm: zeit,
        ...(p.themen ? { themen: [...new Set(p.themen.map((t) => (t === quelleId ? zielId : t)))].sort() } : {}),
      });
    }
    for (const dok of await d.dokumente.toArray()) {
      if (dokumentThemaId(dok) === quelleId) await d.dokumente.update(dok.id, { lernpfadId: zielId });
    }
    return { karten: karten.length, stationen: ziel.stationen.length - vorher };
  });
}
