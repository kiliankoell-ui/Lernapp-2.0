import type { LernDb } from '../db/db';
import type { Dokument, GlossarEintrag, Karte, Konflikt, Lernpfad, Station } from '../db/typen';
import type { Abschnitt, GlossarVorschlag, KonfliktVorschlag, Vorschlag } from './regelimport';
import { glossarSchluessel, stationsTitel } from './regelimport';
import { mitSchwerpunkten } from './schwerpunkte';

export type StationsZiel =
  | { art: 'abschnitt' }
  | { art: 'vorhanden'; stationId: string }
  | { art: 'neu'; titel: string };

export interface UebernahmeZiel {
  lernpfadId: string;
  /** Titel, falls der Lernpfad neu angelegt wird */
  lernpfadTitel: string;
  station: StationsZiel;
  /** Phase 3: Kompetenzschwerpunkte für den Lernpfad (undefined = unverändert lassen) */
  schwerpunkte?: number[];
}

export interface UebernahmeBericht {
  neu: number;
  vorhanden: number;
  konflikte: number;
  glossar: number;
}

export const regelKarteId = (dokumentId: string, schluessel: string) => `regel/${dokumentId}/${schluessel}`;
export const regelKonfliktId = (dokumentId: string, schluessel: string) => `regel/${dokumentId}/k/${schluessel}`;

export function slug(text: string): string {
  return text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'station';
}

/** Legt eine Station mit diesem Titel an (oder nimmt die vorhandene gleichen Titels). */
export function stationFuer(lernpfad: Lernpfad, titel: string): Station {
  const vorhanden = lernpfad.stationen.find((s) => s.titel.trim().toLowerCase() === titel.trim().toLowerCase());
  if (vorhanden) return vorhanden;
  let id = slug(titel);
  for (let n = 2; lernpfad.stationen.some((s) => s.id === id); n++) id = `${slug(titel)}-${n}`;
  const station: Station = { id, titel: titel.trim(), reihenfolge: Math.max(0, ...lernpfad.stationen.map((s) => s.reihenfolge)) + 1 };
  lernpfad.stationen.push(station);
  return station;
}

/**
 * Übernimmt ausgewählte Regel-Vorschläge als Karten (herkunft 'regel', status 'vorgeschlagen') in die
 * Prüf-Warteschlange. Stabile IDs verhindern Doppelungen bei erneutem Vorschlagen. Widersprüche werden
 * angelegt und verknüpft, Begriffspaare wandern ins Glossar.
 */
export async function uebernehmeVorschlaege(
  d: LernDb,
  dokument: Pick<Dokument, 'id' | 'dateiname'>,
  auswahl: Vorschlag[],
  kontext: { konflikte: KonfliktVorschlag[]; glossar: GlossarVorschlag[]; abschnitte: Abschnitt[] },
  ziel: UebernahmeZiel,
  jetzt: Date,
): Promise<UebernahmeBericht> {
  const zeit = jetzt.toISOString();
  const bericht: UebernahmeBericht = { neu: 0, vorhanden: 0, konflikte: 0, glossar: 0 };
  await d.transaction('rw', [d.karten, d.lernpfade, d.konflikte, d.glossar], async () => {
    const lernpfad: Lernpfad = (await d.lernpfade.get(ziel.lernpfadId))
      ?? { id: ziel.lernpfadId, titel: ziel.lernpfadTitel, schwerpunkte: [], stationen: [] };
    if (ziel.schwerpunkte) {
      lernpfad.schwerpunkte = mitSchwerpunkten(lernpfad.schwerpunkte, ziel.schwerpunkte);
      lernpfad.geaendertAm = zeit;
    }
    const stationsId = (v: Vorschlag): string => {
      if (ziel.station.art === 'vorhanden') return ziel.station.stationId;
      if (ziel.station.art === 'neu') return stationFuer(lernpfad, ziel.station.titel).id;
      // gleichnamige Abschnitte verschiedener Foliensätze („Magen“, „Magen – Teil II“) → dieselbe Station (B3)
      return stationFuer(lernpfad, stationsTitel(v.abschnitt ?? 'Allgemein')).id;
    };
    // Stationen in Abschnitts-Reihenfolge anlegen
    if (ziel.station.art === 'abschnitt') {
      const genutzt = new Set(auswahl.map((v) => v.abschnitt ?? 'Allgemein'));
      for (const a of kontext.abschnitte) if (genutzt.has(a.titel)) stationFuer(lernpfad, stationsTitel(a.titel));
    }

    const genutzteKonflikte = new Set<string>();
    const genutzteBegriffe = new Map<string, string[]>();
    for (const v of auswahl) {
      const id = regelKarteId(dokument.id, v.schluessel);
      if (v.begriff) {
        const sch = glossarSchluessel(v.begriff.deutsch, v.begriff.fachbegriff);
        genutzteBegriffe.set(sch, [...(genutzteBegriffe.get(sch) ?? []), id]);
      }
      if (v.konflikt) genutzteKonflikte.add(v.konflikt);
      if (await d.karten.get(id)) { bericht.vorhanden++; continue; }
      const karte: Karte = {
        id, lernpfadId: lernpfad.id, stationId: stationsId(v), typ: v.typ, vorne: v.vorne,
        quelle: { dokumentDateiname: dokument.dateiname, seiten: v.seiten },
        herkunft: 'regel', status: 'vorgeschlagen', geaendertAm: zeit, regel: { name: v.regel, muster: v.muster },
      };
      if (v.hinten) karte.hinten = v.hinten;
      if (v.elemente) karte.elemente = v.elemente;
      if (v.hinweis) karte.hinweis = v.hinweis;
      if (v.konflikt) karte.konfliktIds = [regelKonfliktId(dokument.id, v.konflikt)];
      await d.karten.add(karte);
      bericht.neu++;
    }
    await d.lernpfade.put(lernpfad);

    for (const k of kontext.konflikte) {
      if (!genutzteKonflikte.has(k.schluessel)) continue;
      const id = regelKonfliktId(dokument.id, k.schluessel);
      const alt = await d.konflikte.get(id);
      const neu: Konflikt = { id, thema: k.thema, aussagen: k.aussagen };
      if (alt?.aufgeloest) neu.aufgeloest = alt.aufgeloest;
      await d.konflikte.put(neu);
      bericht.konflikte++;
    }

    for (const g of kontext.glossar) {
      if (!genutzteBegriffe.has(g.schluessel)) continue;
      const alt = await d.glossar.get(g.schluessel);
      if (alt?.geloescht) continue; // von Hand gelöscht: nicht zurückholen
      const eintrag: GlossarEintrag = {
        ...alt,
        id: g.schluessel, deutsch: alt?.bearbeitet ? alt.deutsch : g.deutsch, fachbegriff: alt?.bearbeitet ? alt.fachbegriff : g.fachbegriff,
        seiten: [...new Set([...(alt?.seiten ?? []), ...g.seiten])].sort((a, b) => a - b),
        dokumentDateiname: dokument.dateiname, geaendertAm: zeit,
        karteIds: [...new Set([...(alt?.karteIds ?? []), ...genutzteBegriffe.get(g.schluessel)!])],
      };
      await d.glossar.put(eintrag);
      bericht.glossar++;
    }
  });
  return bericht;
}
