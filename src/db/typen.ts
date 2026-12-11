// Datenmodell nach Bauauftrag §4. Ergänzungen sind markiert.
import type { Card as FsrsCard } from 'ts-fsrs';

export type Herkunft = 'kartenpaket' | 'regel' | 'hand' | 'ki';
export type Status = 'vorgeschlagen' | 'geprueft' | 'verworfen' | 'gemeldet';
export type Kartentyp = 'basic' | 'cloze' | 'mc' | 'reihenfolge' | 'zuordnung' | 'bildverdecken' | 'fall';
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
  /** Phase 3: Kompetenzschwerpunkte (1–8), beim PDF-Import gewählt; der Lernpfad des Dokuments übernimmt sie */
  schwerpunkte?: number[];
  /** Module und Themen (2026-12-11): Thema (= Lernpfad), in das Regel- und KI-Vorschläge dieses PDFs kommen.
   *  Ohne Angabe wie bisher `regel/<id>`. */
  lernpfadId?: string;
}

/** Module und Themen (2026-12-11, Kilian): ein Modul fasst Themen (= Lernpfade) zusammen, z. B. „Modul 4 – Verdauung“. */
export interface Modul {
  id: string;
  titel: string;
  /** Kompetenzschwerpunkte; beim Ändern auf die Themen des Moduls übertragen */
  schwerpunkte?: number[];
  geaendertAm: string;
  /** Gelöscht-Markierung, damit das Löschen den Abgleich übersteht */
  geloescht?: boolean;
}

export interface Station {
  id: string;
  titel: string;
  reihenfolge: number;
  /** Phase 3: Kompetenzschwerpunkte (1–8); überschreiben die des Lernpfads */
  schwerpunkte?: number[];
}

export interface Lernpfad {
  id: string;
  titel: string;
  /** Zahlen 1–8 = Kompetenzschwerpunkte (Phase 3); Texte = freie Angaben aus Phase 1/2 */
  schwerpunkte: (number | string)[];
  stationen: Station[];
  /** Phase 3: letzte Änderung (SP-Zuordnung), damit beim Abgleich die jüngere gewinnt */
  geaendertAm?: string;
  /** Module und Themen: Modul, zu dem dieses Thema gehört (ohne = „Ohne Modul“) */
  modulId?: string;
  /** Von Hand umbenannt – ein erneuter Paket-Import überschreibt den Titel nicht */
  eigenerTitel?: boolean;
  /** In ein anderes Thema verschoben (zusammengelegt); bleibt nur für den Abgleich stehen und wird ausgeblendet */
  zusammengelegtIn?: string;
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
  /** Phase 2: in der Probeklausur falsch beantwortet → Lernpfad „Meine Schwächen“. */
  schwaeche?: boolean;
  /** Phase 2: Zeitpunkt, ab dem die Schwäche gilt (für „zweimal in Folge Gut/Leicht“). */
  schwaecheSeit?: string;
  /** Phase 2: Bild-Verdecken. */
  bildId?: string;
  verdeckungen?: Verdeckung[];
  modus?: 'eins' | 'alle';
  /** 2026-12-11: Bild bei anderen Kartentypen erst nach dem Aufdecken zeigen (sonst schon auf der Vorderseite). */
  bildHinten?: boolean;
  /** Phase 3: Herkunft aus dem Regel-Import (Regel und normalisierte Überschrift) für das Regel-Feedback. */
  regel?: { name: string; muster: string };
  /** Phase 3 (M19), Typ `fall`: `vorne` = Situation (fiktiver Fall); je Leitfrage eine Abfrage karteId#f1 … */
  leitfragen?: string[];
  /** Erwartungshorizont je Leitfrage (je Punkt eine Zeile) */
  erwartung?: string[][];
  /** Phase 3 (M20): Fall für die mündliche Prüfung (Standard) oder das Reflexionsgespräch der praktischen Prüfung */
  fallArt?: 'muendlich' | 'reflexion';
  /** Kompetenzschwerpunkte des Falls (sonst die der Station) */
  schwerpunkte?: number[];
  /** 2026-12-10: Wissensstufe – Basis (OTA-Ausbildung) oder Vertiefung (Medizinstudium); fehlt = Basis */
  stufe?: 'basis' | 'vertiefung';
  /** Hintergrundwissen nach dem Aufdecken (eigener Text, z. B. aus dem eingebauten Wissenspaket) */
  hintergrund?: string;
  /** Wortherkunft eines Fachbegriffs (lateinisch/griechisch) */
  wortherkunft?: string;
  /** Quellen für Hintergrundwissen (öffnen sich nur auf Antippen im Browser) */
  quellen?: { titel: string; url: string }[];
}

/** Rechteck relativ zur Bildgröße (0–1). id = o1, o2 … (stabil, ergibt die Abfrage karteId#o1). */
export interface Verdeckung {
  id: string;
  x: number;
  y: number;
  b: number;
  h: number;
  text?: string;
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
  /** Phase 2: dieses Ereignis neutralisiert das Ereignis mit dieser id (Rückgängig). */
  storniert?: string;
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
  /** Phase 2: Schriftgröße. */
  schrift: 'normal' | 'gross' | 'sehrgross';
  /** Phase 2: vom Lernplan übernommenes Tageskontingent für neue Karten bis zu einem Datum (JJJJ-MM-TT). */
  neuePlan?: { wert: number; bis: string; pruefungId: string };
  /** Phase 2: Notenschlüssel als Untergrenzen in Prozent für die Noten 1–5 (darunter 6). */
  notenSchluessel: number[];
  /** Phase 2: Begriffspaare beim Regel-Import auch umgekehrt abfragen. */
  regelUmgekehrt: boolean;
}

/** Phase 2: ausgelesener Text einer PDF-Seite. id = `${dokumentId}#${seite}`. */
export interface Seitentext {
  id: string;
  dokumentId: string;
  seite: number;
  text: string;
  zeilen: string[];
  /** Merker für „Karten vorschlagen (KI)“: Seite schon ausgewertet. */
  kiAusgewertet?: boolean;
  /** Phase 3: Lage je Zeile (linke Kante x, Schrifthöhe h) für Folgezeilen und Titelfolien. */
  layout?: { x: number; h: number }[];
  /** Anteil (0–1) der Seite, den das größte Bild bedeckt; fehlt bei älter ausgelesenen Seiten. */
  bild?: number;
}

/** Phase 2: Begriffspaar aus dem Regel-Import. id aus normalisiertem Paar. */
export interface GlossarEintrag {
  id: string;
  deutsch: string;
  fachbegriff: string;
  seiten: number[];
  dokumentDateiname?: string;
  geaendertAm: string;
  /** Karten, aus denen der Eintrag entstanden ist (Begriffspaar-Karten); verschwinden sie alle, geht der Eintrag mit. */
  karteIds?: string[];
  /** Von Hand angelegt oder geändert: bleibt, auch wenn die Karten verworfen werden. */
  bearbeitet?: boolean;
  /** Von Hand gelöscht (Markierung, damit der Lernstand-Abgleich und erneutes Vorschlagen ihn nicht zurückholen). */
  geloescht?: boolean;
}

/** Phase 2: Bild für Bild-Verdecken (JPEG/WebP, max. 1600 px lange Kante). */
export interface Bild {
  id: string;
  daten: ArrayBuffer;
  mime: string;
  breite: number;
  hoehe: number;
  erstelltAm: string;
}

export type PruefungsArt = 'schulklausur' | 'zwischenpruefung' | 'staatlich_schriftlich' | 'staatlich_muendlich'
  | 'staatlich_praktisch' | 'sonstige';

export interface Pruefung {
  id: string;
  titel: string;
  art: PruefungsArt;
  /** JJJJ-MM-TT */
  datum: string;
  /** HH:MM */
  uhrzeit?: string;
  ort?: string;
  notiz?: string;
  /** Schlüssel `${lernpfadId}/${stationId}` (Stations-IDs sind nur je Lernpfad eindeutig). */
  stationIds: string[];
  /** Phase 3: Stoff zusätzlich alle Stationen dieser Kompetenzschwerpunkte (auch später hinzukommende) */
  schwerpunkte?: number[];
  /** Module und Themen: ganze Themen (Lernpfad-IDs) als Stoff, auch später hinzukommende Stationen */
  themen?: string[];
  /** Phase 3: Klausur 1–3 der schriftlichen staatlichen Prüfung */
  klausur?: 1 | 2 | 3;
  ergebnis?: string;
  geaendertAm: string;
  /** Gelöscht-Markierung, damit das Löschen den Abgleich übersteht. */
  geloescht?: boolean;
}

export interface ProbeklausurFrage {
  karteId: string;
  stationKey: string;
  typ: Kartentyp;
  /** erreichte Punkte (0, 0,5 oder 1) */
  punkte: number;
  /** 'offen' bei basic bis zur Selbstbewertung */
  ergebnis: 'richtig' | 'teilweise' | 'falsch';
  markiert?: boolean;
}

export interface Probeklausur {
  id: string;
  pruefungId?: string;
  titel: string;
  begonnenAm: string;
  abgegebenAm: string;
  zeitlimitMin: number;
  fragen: ProbeklausurFrage[];
  punkte: number;
  maxPunkte: number;
  prozent: number;
  note: number;
  geaendertAm: string;
}

export interface KiVerbrauch {
  id: string;
  zeitpunkt: string;
  modell: string;
  inputTokens: number;
  outputTokens: number;
  euro: number;
  zweck: string;
}

/** Phase 2: lokale KI-Einstellungen (nie exportiert). */
export interface KiEinstellungEintrag {
  schluessel: string;
  wert: unknown;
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
  /** Phase 3 (M21): Autor eines geteilten Pakets */
  autor?: string;
}

/** Ergänzung: lokale Schlüssel-Wert-Daten (Einstellungen, letzter Export, Persistenz-Anfrage). */
export interface MetaEintrag {
  schluessel: string;
  wert: unknown;
}

/** Phase 3: lokales Regel-Feedback aus der Prüf-Warteschlange (nie exportiert). id = `${regel}|${muster}`. */
export interface RegelFeedback {
  id: string;
  regel: string;
  muster: string;
  angenommen: number;
  verworfen: number;
}

export type SimulationsArt = 'muendlich' | 'reflexion' | 'ablaufplan' | 'fallvorstellung';

/** Phase 3: Ergebnis einer Prüfungssimulation (exportiert, ohne Aufnahmen). */
export interface Simulation {
  id: string;
  art: SimulationsArt;
  titel: string;
  begonnenAm: string;
  beendetAm: string;
  dauerMin: number;
  pruefungId?: string;
  schwerpunkte: number[];
  /** je Fall / Leitfrage: abgehakte Erwartungspunkte und Zeit */
  fragen: SimulationsFrage[];
  /** Ablaufplan-Übung: Vergleich mit dem Muster */
  ablaufplanId?: string;
  vergleich?: { abschnitt: string; fehlend: string[]; ueberzaehlig: string[]; treffer: number; muster: number }[];
  /** Anteil (0–1) abgehakter Punkte bzw. Treffer */
  anteil: number;
  geaendertAm: string;
}

export interface SimulationsFrage {
  karteId: string;
  leitfrage: number;
  antwort?: string;
  genannt: number[];
  erwartungen: number;
  zeitMs: number;
}

export interface AblaufplanZeile {
  id: string;
  text: string;
  karteId?: string;
}

export interface AblaufplanAbschnitt {
  id: string;
  titel: string;
  zeilen: AblaufplanZeile[];
}

/** Phase 3: perioperativer Ablaufplan (fiktiver Eingriff; exportiert). */
export interface Ablaufplan {
  id: string;
  titel: string;
  eingriff: string;
  /** Muster = Vorlage für die 90-Minuten-Übung */
  muster: boolean;
  art: 'ablaufplan' | 'fallvorstellung';
  abschnitte: AblaufplanAbschnitt[];
  geaendertAm: string;
  geloescht?: boolean;
}

/** Phase 3: Sprachaufnahme – bleibt nur auf dem Gerät (nie exportiert, nie an die KI), 30 Tage. */
export interface Aufnahme {
  id: string;
  simulationId?: string;
  bezug: string;
  daten: ArrayBuffer;
  mime: string;
  dauerMs: number;
  erstelltAm: string;
}
