import Dexie, { type EntityTable } from 'dexie';
import type {
  Dokument, Einstellungen, FsrsZustand, Karte, Konflikt, Lernereignis, Lernpfad, MetaEintrag, Paket,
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
  }
}

export const db = new LernDb();

export const STANDARD_EINSTELLUNGEN: Einstellungen = {
  tageszielMin: 10,
  neueProTag: 15,
  dunkel: 'auto',
  geraeteName: '',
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
