import Dexie, { type EntityTable } from 'dexie';
import type {
  Bild, Dokument, Einstellungen, FsrsZustand, GlossarEintrag, Karte, KiEinstellungEintrag, KiVerbrauch, Konflikt,
  Lernereignis, Lernpfad, MetaEintrag, Modul, Paket, Probeklausur, Pruefung, Seitentext,
  RegelFeedback, Simulation, Ablaufplan, Aufnahme,
} from './typen';

export class LernDb extends Dexie {
  dokumente!: EntityTable<Dokument, 'id'>;
  lernpfade!: EntityTable<Lernpfad, 'id'>;
  karten!: EntityTable<Karte, 'id'>;
  lernereignisse!: EntityTable<Lernereignis, 'id'>;
  fsrs!: EntityTable<FsrsZustand, 'abfrageId'>;
  konflikte!: EntityTable<Konflikt, 'id'>;
  pakete!: EntityTable<Paket, 'id'>;
  meta!: EntityTable<MetaEintrag, 'schluessel'>;
  // Phase 2
  seitentexte!: EntityTable<Seitentext, 'id'>;
  glossar!: EntityTable<GlossarEintrag, 'id'>;
  bilder!: EntityTable<Bild, 'id'>;
  pruefungen!: EntityTable<Pruefung, 'id'>;
  probeklausuren!: EntityTable<Probeklausur, 'id'>;
  kiverbrauch!: EntityTable<KiVerbrauch, 'id'>;
  kieinstellungen!: EntityTable<KiEinstellungEintrag, 'schluessel'>;
  // Phase 3
  regelfeedback!: EntityTable<RegelFeedback, 'id'>;
  simulationen!: EntityTable<Simulation, 'id'>;
  ablaufplaene!: EntityTable<Ablaufplan, 'id'>;
  aufnahmen!: EntityTable<Aufnahme, 'id'>;
  module!: EntityTable<Modul, 'id'>;

  constructor(name = 'ota-lernapp') {
    super(name);
    this.version(1).stores({
      dokumente: 'id, &dateiname, sha256',
      lernpfade: 'id',
      karten: 'id, paketId, lernpfadId, stationId, status, [lernpfadId+stationId]',
      lernereignisse: 'id, karteId, abfrageId, zeitpunkt',
      fsrs: 'abfrageId, karteId',
      konflikte: 'id',
      pakete: 'id',
      meta: 'schluessel',
    });
    // Phase 2: neue Tabellen; bestehende Daten bleiben unverändert (neue Kartenfelder sind optional).
    this.version(2).stores({
      seitentexte: 'id, dokumentId',
      glossar: 'id, deutsch, fachbegriff',
      bilder: 'id',
      pruefungen: 'id, datum',
      probeklausuren: 'id, pruefungId, abgegebenAm',
      kiverbrauch: 'id, zeitpunkt',
      kieinstellungen: 'schluessel',
    });
    // Phase 3: alle neuen Tabellen in einer Version (eine Migration). Bestehende Daten bleiben unverändert.
    this.version(3).stores({
      regelfeedback: 'id',
      simulationen: 'id, art, beendetAm, pruefungId',
      ablaufplaene: 'id',
      aufnahmen: 'id, simulationId, erstelltAm',
    });
    // Module und Themen (2026-12-11): neue Tabelle, bestehende Daten bleiben unverändert (alle Themen „ohne Modul“).
    this.version(4).stores({
      module: 'id',
    });
  }
}

export const db = new LernDb();

export const STANDARD_EINSTELLUNGEN: Einstellungen = {
  tageszielMin: 10,
  neueProTag: 15,
  dunkel: 'auto',
  geraeteName: '',
  schrift: 'normal',
  // IHK-Schlüssel: ab 92 % = 1, ab 81 % = 2, ab 67 % = 3, ab 50 % = 4, ab 30 % = 5, darunter 6
  notenSchluessel: [92, 81, 67, 50, 30],
  regelUmgekehrt: true,
};

export async function ladeEinstellungen(d: LernDb = db): Promise<Einstellungen> {
  const e = await d.meta.get('einstellungen');
  return { ...STANDARD_EINSTELLUNGEN, ...((e?.wert as Partial<Einstellungen>) ?? {}) };
}

export async function speichereEinstellungen(teil: Partial<Einstellungen>, d: LernDb = db): Promise<void> {
  const aktuell = await ladeEinstellungen(d);
  await d.meta.put({ schluessel: 'einstellungen', wert: { ...aktuell, ...teil } });
}

export async function leseMeta<T>(schluessel: string, d: LernDb = db): Promise<T | undefined> {
  return (await d.meta.get(schluessel))?.wert as T | undefined;
}

export async function schreibeMeta(schluessel: string, wert: unknown, d: LernDb = db): Promise<void> {
  await d.meta.put({ schluessel, wert });
}
