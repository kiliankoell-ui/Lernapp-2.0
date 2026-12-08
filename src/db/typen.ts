// Datenmodell nach Bauauftrag §4. Ergänzungen sind markiert.
import type { Card as FsrsCard } from 'ts-fsrs';

export type Herkunft = 'kartenpaket' | 'regel' | 'hand' | 'ki';
export type Status = 'vorgeschlagen' | 'geprueft' | 'verworfen' | 'gemeldet';
export type Kartentyp = 'basic' | 'cloze' | 'mc' | 'reihenfolge' | 'zuordnung';
export type Bewertung = 1 | 2 | 3 | 4;

export interface Dokument {
  id: string;
  titel: string;
  dateiname: string;
  seiten: number;
  sha256: string;
  /** PDF-Bytes. Abweichung vom Bauauftrag (Blob): Safari/WebKit speichert Blobs in IndexedDB
   *  nicht in allen Modi; ArrayBuffer überall. Mit Kilian abgestimmt (2026-12-08). */
  daten: ArrayBuffer;
  importiertAm: string;
  herkunft: 'schule' | 'haus' | 'eigen';
}

export interface Station {
  id: string;
  titel: string;
  reihenfolge: number;
}

export interface Lernpfad {
  id: string;
  titel: string;
  schwerpunkte: string[];
  stationen: Station[];
}

export interface Karte {
  id: string;
  paketId?: string;
  lernpfadId: string;
  stationId: string;
  typ: Kartentyp;
  vorne: string;
  hinten?: string;
  optionen?: string[];
  richtig?: number[];
  elemente?: string[];
  paare?: { element: string; gruppe: string }[];
  quelle: { dokumentDateiname: string; seiten: number[] };
  hinweis?: string;
  konfliktIds?: string[];
  herkunft: Herkunft;
  status: Status;
  geaendertAm: string;
  /** Ergänzung: Nutzer hat den Inhalt bearbeitet → Paket-Re-Import überschreibt nicht. */
  bearbeitet?: boolean;
}

export interface Lernereignis {
  id: string;
  karteId: string;
  /** Ergänzung: Abfrage-Einheit (= karteId, bei Lückentext karteId#c1 …). */
  abfrageId: string;
  zeitpunkt: string;
  bewertung: Bewertung;
  dauerMs: number;
  geraet: string;
}

/** FSRS-Karte mit Datumswerten als ISO-Text (JSON- und IndexedDB-sicher). */
export type GespeicherteFsrsKarte = Omit<FsrsCard, 'due' | 'last_review'> & { due: string; last_review?: string };

/** Cache, aus Lernereignissen rekonstruierbar. Schlüssel: abfrageId. */
export interface FsrsZustand {
  abfrageId: string;
  karteId: string;
  card: GespeicherteFsrsKarte;
}

export interface Konflikt {
  id: string;
  thema: string;
  aussagen: { text: string; seite: number }[];
  aufgeloest?: string;
}

export interface Einstellungen {
  tageszielMin: number;
  neueProTag: number;
  dunkel: 'auto' | 'an' | 'aus';
  geraeteName: string;
}

/** Ergänzung: Metadaten eines importierten Kartenpakets (für Re-Import und PDF-Verknüpfung). */
export interface Paket {
  id: string;
  titel: string;
  erstellt: string;
  dokumentDateiname: string;
  seiten: number;
  lernpfadId: string;
  importiertAm: string;
}

/** Ergänzung: lokale Schlüssel-Wert-Daten (Einstellungen, letzter Export, Persistenz-Anfrage). */
export interface MetaEintrag {
  schluessel: string;
  wert: unknown;
}
