// Regel-Import aus PDF-Text (Bauauftrag Phase 2 §3.1, überarbeitet in Phase 3 §3.1 „Regel-Import 2.0“):
// ohne KI aus Folientext Kartenvorschläge erzeugen. Alles hier ist rein (keine Datenbank, keine Zeit);
// jede Regel ist eine eigene, getestete Funktion. Befund-Nummern (B1 …) beziehen sich auf Phase 3 §3.1.

/** Lage einer Zeile auf der Folie (aus pdf.js; fehlt bei Seiten, die vor Phase 3 ausgelesen wurden). */
export interface ZeilenLayout {
  x: number;
  h: number;
}

export interface SeitenInhalt {
  seite: number;
  zeilen: string[];
  /** parallel zu `zeilen` */
  layout?: (ZeilenLayout | null)[];
  /** Anteil (0–1) der Seite, den das größte Bild bedeckt (beim Auslesen gemessen) */
  bild?: number;
}

export type RegelName = 'pfeil' | 'klammer' | 'steckbrief' | 'aufzaehlung' | 'unterpunkte' | 'definition' | 'reihenfolge' | 'frage';

export const REGEL_TITEL: Record<RegelName, string> = {
  pfeil: 'Begriffspaare „A → B“',
  klammer: 'Begriff (Fachbegriff)',
  steckbrief: 'Steckbrief „Feld: Wert“',
  aufzaehlung: 'Überschrift mit Aufzählung',
  unterpunkte: 'Punkt mit Unterpunkten',
  definition: 'Erklärung „A: B“ / „A = B“',
  reihenfolge: 'Reihenfolgen',
  frage: 'Wiederholungsfragen',
};

export interface Vorschlag {
  /** Stabiler Schlüssel aus Regel und Inhalt (für IDs, damit nichts doppelt angelegt wird). */
  schluessel: string;
  regel: RegelName;
  typ: 'basic' | 'cloze' | 'reihenfolge';
  vorne: string;
  hinten?: string;
  elemente?: string[];
  hinweis?: string;
  seiten: number[];
  abschnitt?: string;
  /** Begriffspaar (Regeln pfeil und klammer) → Glossar */
  begriff?: { deutsch: string; fachbegriff: string };
  /** Steckbrief-Angabe (für Widersprüche); `teil` z. B. „Pars cervicalis“ oder „Arteriell“ */
  steckbrief?: { organ: string; teil?: string; feld: string; wert: string };
  /** Schlüssel des Widerspruchs, falls diese Angabe einer anderen Seite widerspricht */
  konflikt?: string;
  /** Phase 3: Quellzeilen für „Warum?“ */
  quellzeilen: string[];
  /** Phase 3: normalisierte Überschrift (für Regel-Feedback) */
  muster: string;
  /** Phase 3: Kennzeichen wie „Beziehung“ */
  kennzeichen?: string;
}

export interface KonfliktVorschlag {
  schluessel: string;
  thema: string;
  aussagen: { text: string; seite: number }[];
}

export interface GlossarVorschlag {
  schluessel: string;
  deutsch: string;
  fachbegriff: string;
  seiten: number[];
}

export interface Abschnitt {
  start: number;
  ende: number;
  titel: string;
  /** Phase 3 (B3): Index in `foliensaetze` */
  foliensatz?: number;
}

export interface Foliensatz {
  start: number;
  ende: number;
  titel: string;
}

/** B12: Seite mit Beschriftungs-Aufgabe → Vorschlag „Bild-Verdecken anlegen“ */
export interface BildKandidat {
  seite: number;
  text: string;
  /** Seite ohne (nennenswerten) Text – vermutlich eine Abbildung */
  ohneText?: boolean;
  /** Seite mit großem Bild und wenig Text (Überschrift + Abbildung) */
  mitBild?: boolean;
}

// ---------- Hilfen ----------

/** FNV-1a (32 Bit) als kurzer, stabiler Schlüssel. */
export function kurzHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Kleinschreibung, Satzzeichen und mehrfache Leerzeichen weg (Umlaute bleiben). */
export function normalisiere(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function woerter(text: string): Set<string> {
  return new Set(normalisiere(text).split(' ').filter(Boolean));
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 1;
  let schnitt = 0;
  for (const w of a) if (b.has(w)) schnitt++;
  return schnitt / (a.size + b.size - schnitt);
}

/** Anteil der kleineren Wortmenge, der in der größeren enthalten ist. */
export function containment(a: Set<string>, b: Set<string>): number {
  const [klein, gross] = a.size <= b.size ? [a, b] : [b, a];
  if (!klein.size) return 0;
  let schnitt = 0;
  for (const w of klein) if (gross.has(w)) schnitt++;
  return schnitt / klein.size;
}

const LISTEN_MARKER = /^\s*(?:⤷+|[•\-–▪◦○●*·►✓➢→]|\d{1,2}[.)])\s+/;
/** Unterpunkt (eingerückt unter einem Punkt), intern als „⤷ “ (Tiefe = Anzahl ⤷) markiert – siehe fuegeFolgezeilenZusammen. */
const UNTER = '⤷';
export const unterTiefe = (z: string) => /^\s*(⤷+)/.exec(z)?.[1]!.length ?? 0;
const NUMMER_MARKER = /^\s*\d{1,2}[.)]\s+/;

export const istListenpunkt = (z: string) => LISTEN_MARKER.test(z);
export const ohneMarker = (z: string) => z.replace(LISTEN_MARKER, '').trim();

const FELD = /^([\p{Lu}][\p{L}\-/]*(?:\s[\p{L}\-/.]+){0,2})\s*:\s*(\S.*)$/u;
const PFEIL = /^(.+?)\s*(?:→|->|=>|⇒)\s*(.+)$/;
const wortZahl = (t: string) => t.split(/\s+/).filter(Boolean).length;

// ---------- Bereinigung (B1) ----------

export const HAEUFIG_AB = 0.3;

function zeileNorm(z: string): string {
  return z.replace(/\s+/g, ' ').trim();
}

/** B1: Zeile ohne Zahlen (und Trennzeichen) am Anfang und Ende – Fußzeilen mit wechselnder Seitenzahl gleichen sich dann. */
export function zeilenKern(z: string): string {
  return z.replace(/^[\d\s/|.,:;\-–]+/, '').replace(/[\s/|.,:;\-–\d]+$/, '').toLowerCase().replace(/\s+/g, ' ');
}

/** Reine Seitenzahl („12“, „Seite 12“, „12 / 40“, „Folie 3 von 20“). */
export function istSeitenzahl(z: string): boolean {
  return /^(?:(?:seite|folie|s\.)\s*)?\d{1,4}(?:\s*(?:\/|von)\s*\d{1,4})?$/i.test(z.trim());
}

/** Zeilen mit Quellenangabe, nur einer URL oder Browser-Resten („… – Google Suche“). */
export function istQuelleOderUrl(z: string): boolean {
  const t = z.trim();
  return /^quelle\s*:/i.test(t) || /^(?:https?:\/\/|www\.)\S+$/i.test(t) || /[-–—]\s*google[- ]suche$/i.test(t);
}

/**
 * Häufig = auf mindestens 3 Seiten und auf mehr als 30 % aller Seiten. Bei zusammengefügten Foliensätzen hat
 * jeder Satz seine eigene Fußzeile: dann reicht es, wenn die Zeile auf mindestens 8 Seiten und auf mehr als
 * der Hälfte der Seiten zwischen ihrem ersten und letzten Vorkommen steht.
 */
function istHaeufig(seitenIdx: number[], gesamt: number): boolean {
  const n = seitenIdx.length;
  if (n < 3) return false;
  if (n > gesamt * HAEUFIG_AB) return true;
  const spanne = seitenIdx[n - 1]! - seitenIdx[0]! + 1;
  return n >= 8 && n > spanne * 0.5;
}

export interface Fusszeilen {
  /** häufige Zeilenkerne (ganze Zeile) */
  kerne: Set<string>;
  /** häufige Wort-Präfixe (mindestens 3 Wörter) */
  praefixe: string[];
}

/** B1: Fußzeilen finden – gleiche Zeilenkerne oder gleiche Anfänge (≥ 3 Wörter) auf vielen Seiten. */
export function findeFusszeilen(seiten: SeitenInhalt[]): Fusszeilen {
  const kernSeiten = new Map<string, number[]>();
  const praefixSeiten = new Map<string, number[]>();
  seiten.forEach((s, i) => {
    const kerne = new Set(s.zeilen.map(zeilenKern).filter((k) => k.length >= 3 && /\p{L}/u.test(k)));
    const praefixe = new Set<string>();
    for (const k of kerne) {
      const w = k.split(' ');
      for (let n = 3; n <= Math.min(6, w.length); n++) praefixe.add(w.slice(0, n).join(' '));
    }
    for (const k of kerne) kernSeiten.set(k, [...(kernSeiten.get(k) ?? []), i]);
    for (const p of praefixe) praefixSeiten.set(p, [...(praefixSeiten.get(p) ?? []), i]);
  });
  const kerne = new Set([...kernSeiten].filter(([, l]) => istHaeufig(l, seiten.length)).map(([k]) => k));
  const praefixe = [...praefixSeiten].filter(([p, l]) => p.length >= 8 && istHaeufig(l, seiten.length)).map(([p]) => p)
    // nur die kürzesten (ein längeres häufiges Präfix ist im kürzeren enthalten)
    .sort((a, b) => a.length - b.length)
    .filter((p, i, alle) => !alle.slice(0, i).some((q) => p.startsWith(q + ' ')));
  return { kerne, praefixe };
}

export function istFusszeile(z: string, f: Fusszeilen): boolean {
  const k = zeilenKern(z);
  return f.kerne.has(k) || f.praefixe.some((p) => k === p || k.startsWith(p + ' '));
}

function filtereSeite(s: SeitenInhalt, behalten: (z: string, i: number) => boolean): SeitenInhalt {
  const zeilen: string[] = [];
  const layout: (ZeilenLayout | null)[] = [];
  s.zeilen.forEach((z, i) => {
    const n = zeileNorm(z);
    if (n && behalten(n, i)) { zeilen.push(n); layout.push(s.layout?.[i] ?? null); }
  });
  return s.layout ? { seite: s.seite, zeilen, layout } : { seite: s.seite, zeilen };
}

/**
 * Entfernt Fußzeilen (B1, auch mit wechselnder Seitenzahl und als gemeinsamer Anfang), reine Seitenzahlen,
 * Quellenangaben, URLs und Browser-Reste. Häufigkeit zählt erst ab drei Seiten.
 */
export function bereinigeSeiten(seiten: SeitenInhalt[], fuss = findeFusszeilen(seiten)): SeitenInhalt[] {
  return seiten.map((s) => filtereSeite(s, (z) => !istFusszeile(z, fuss) && !istSeitenzahl(z) && !istQuelleOderUrl(z)));
}

// ---------- Folgezeilen (B8) ----------

const ENDET_OFFEN = /(?:,|\bund|\boder|&|-|\bdie|\bder|\bdas|\bin|\bmit|\bzur?|\bvon)$/i;
/** Ab so viel mehr Einzug (pt) ist eine Zeile ohne Aufzählungszeichen ein Unterpunkt, darunter ein Zeilenumbruch. */
export const UNTERPUNKT_EINZUG = 25;

/**
 * B8: Umbrochene Folgezeilen gehören zum vorigen Aufzählungspunkt bzw. Feld-Wert: Zeilen ohne
 * Aufzählungszeichen, die eingerückt sind (x größer als beim Punkt) oder klein beginnen,
 * oder deren Vorgänger offen endet (Komma, „und“ …).
 *
 * Unterpunkte (2026-12-11, Kilian: „Karten aus PDFs sehr schlecht“): Lernzettel (iOS-Notizen) setzen den
 * Umbruch knapp hinter das Aufzählungszeichen (+17 pt), Unterpunkte deutlich tiefer (+34 pt) – oft ohne eigenes
 * Zeichen. Sie wurden bisher an den Punkt geklebt („● Hält feucht mithilfe von: A B C“). Jetzt: Zeile ≥ 25 pt tiefer
 * als ihr Elternpunkt (oder unter einem Punkt, der auf „:“ endet) → eigene Zeile „⤷ …“ (Tiefe je Ebene).
 */
export function fuegeFolgezeilenZusammen(s: SeitenInhalt): SeitenInhalt {
  const zeilen: string[] = [];
  const layout: (ZeilenLayout | null)[] = [];
  let vorigerPunkt = -1; // Index in `zeilen` des letzten Punkts/Felds, an den angehängt werden darf
  // offene Eltern für Unterpunkte (äußerster zuerst)
  let stapel: { x: number; tiefe: number; doppelpunkt: boolean }[] = [];
  const anhaengen = (z: string) => { zeilen[zeilen.length - 1] = `${zeilen[zeilen.length - 1]} ${z}`; };
  const neu = (z: string, l: ZeilenLayout | null) => { zeilen.push(z); layout.push(l); };
  s.zeilen.forEach((z, i) => {
    const l = s.layout?.[i] ?? null;
    const punkt = istListenpunkt(z);
    const feld = !punkt && FELD.test(z);
    const kopf = !punkt && /:\s*$/.test(z) && wortZahl(z) <= 6;
    if (l && stapel.length) {
      // tiefster Elternpunkt links von dieser Zeile
      let k = stapel.length - 1;
      while (k >= 0 && l.x <= stapel[k]!.x + 2) k--;
      const eltern = k >= 0 ? stapel[k]! : null;
      const geschwister = stapel[k + 1];
      if (eltern) {
        const letzte = zeilen[zeilen.length - 1]!;
        const letzteTiefe = unterTiefe(letzte);
        // Umbruch eines Unterpunkts: gleicher Einzug wie der letzte Unterpunkt, klein beginnend oder Vorgänger offen
        if (!punkt && geschwister && Math.abs(l.x - geschwister.x) <= 2 && letzteTiefe === geschwister.tiefe
          && (/^[\p{Ll}(]/u.test(z) || ENDET_OFFEN.test(letzte))) { anhaengen(z); return; }
        const dx = l.x - eltern.x;
        if (dx >= UNTERPUNKT_EINZUG || (eltern.doppelpunkt && !punkt)) {
          const tiefe = eltern.tiefe + 1;
          stapel = [...stapel.slice(0, k + 1), { x: l.x, tiefe, doppelpunkt: /:\s*$/.test(z) }];
          neu(`${UNTER.repeat(tiefe)} ${ohneMarker(z)}`, l);
          return;
        }
        if (!punkt) { anhaengen(z); return; } // Umbruch knapp hinter dem Aufzählungszeichen
      }
    }
    if (!punkt && !feld && vorigerPunkt >= 0 && vorigerPunkt === zeilen.length - 1 && !PFEIL.test(z)) {
      const vorher = zeilen[vorigerPunkt]!;
      const lv = layout[vorigerPunkt];
      const eingerueckt = !!(l && lv && l.x > lv.x + 2);
      const kleinOderVerbinder = /^\p{Ll}/u.test(z);
      if (eingerueckt || kleinOderVerbinder || ENDET_OFFEN.test(vorher)) {
        zeilen[vorigerPunkt] = `${vorher} ${z}`;
        return;
      }
    }
    neu(z, l);
    vorigerPunkt = punkt || feld ? zeilen.length - 1 : -1;
    stapel = l && (punkt || feld || kopf) ? [{ x: l.x, tiefe: 0, doppelpunkt: /:\s*$/.test(z) }] : [];
  });
  return s.layout ? { seite: s.seite, zeilen, layout } : { seite: s.seite, zeilen };
}

// ---------- Abschnitte (B2) und Foliensätze (B3) ----------

export function taugtAlsTitel(text: string): boolean {
  const t = text.trim();
  return t.length >= 2 && t.length <= 80 && /\p{L}/u.test(t) && !/[.?!:;,]$/.test(t);
}

const KEIN_TITEL = /^(?:fragen\??|wiederholungs?fragen|kontrollfragen|lernfragen|übungsfragen|noch fragen\??|agenda|inhalt|inhaltsverzeichnis|gliederung|vielen dank\b.*|danke\b.*|lernziele|überblick|übersicht|wiederholung|zu frage\b.*|pause|literatur(?:verzeichnis)?|quellen(?:angaben)?|ende|bitte beschriften\b.*)$/i;

/** B2: kein Abschnittstitel – Agenda, „Fragen?“, Danke, Browser-Reste, URLs. */
export function istAusgeschlossenerTitel(text: string): boolean {
  const t = text.trim();
  return KEIN_TITEL.test(t) || BILDUNTERSCHRIFT.test(t) || /google[- ]suche/i.test(t) || /(?:https?:\/\/|www\.)/i.test(t);
}

/** „Abb. 3: …“, „Abbildung …“, „Grafik …“ – Bildunterschrift, nie ein Abschnittstitel. */
export const BILDUNTERSCHRIFT = /^(?:abb\.|abbildung\b|grafik\b|foto\b|bild\s+\d)/i;

function median(werte: number[]): number {
  if (!werte.length) return 0;
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** Titel einer Titelfolie: wenig Text (≤ 3 Zeilen, ≤ 12 Wörter), großer Schriftgrad, falls Höhen bekannt. */
export function titelfolienTitel(s: SeitenInhalt, mittlereHoehe = 0): string | null {
  const z = s.zeilen;
  if (!z.length || z.length > 3 || wortZahl(z.join(' ')) > 12) return null;
  if (z.some((x) => istListenpunkt(x) || FELD.test(x) || PFEIL.test(x) || (!taugtAlsTitel(x) && !istAusgeschlossenerTitel(x)))) return null;
  if (mittlereHoehe > 0 && s.layout?.some((l) => l)) {
    const groesste = Math.max(...s.layout.map((l) => l?.h ?? 0));
    if (groesste < 1.2 * mittlereHoehe) return null;
  }
  const brauchbar = z.filter((x) => taugtAlsTitel(x) && !istAusgeschlossenerTitel(x));
  if (!brauchbar.length || istAusgeschlossenerTitel(z[0]!)) return null;
  const ganz = brauchbar.slice(0, 2).join(' – ');
  return ganz.length <= 80 ? ganz : brauchbar[0]!;
}

const KURSANGABE = /\b(?:kurs|lehrgang|modul|teil\s+(?:[ivx]+|\d+)|semester|block)\b/i;

/**
 * B3: Foliensatz-Grenzen in zusammengefügten PDFs: Titelfolie mit Kursangabe (Rohtext) oder Wechsel der
 * Fußzeile. Bei einem Fußzeilenwechsel rückt die Grenze über vorangehende Seiten ohne Fußzeile (Titelfolien).
 */
export function erkenneFoliensaetze(roh: SeitenInhalt[], bereinigt: SeitenInhalt[], fuss: Fusszeilen): Foliensatz[] {
  if (!roh.length) return [];
  // Kennung eines Satzes = vollständiger häufiger Fußzeilenkern (gemeinsame Anfänge trennen Sätze nicht)
  // nur die beiden untersten Zeilen (ohne Seitenzahl) zählen – Kopfzeilen sind keine Fußzeilen
  const kennung = roh.map((s) => s.zeilen.filter((z) => !istSeitenzahl(z)).slice(-2).map(zeilenKern).find((k) => fuss.kerne.has(k)) ?? null);
  const hatFuss = (s: SeitenInhalt) => s.zeilen.some((z) => istFusszeile(z, fuss));
  const starts = new Set<number>([0]);
  roh.forEach((s, i) => {
    if (i === 0) return;
    const titel = titelfolienTitel({ ...s, zeilen: s.zeilen.filter((z) => !istSeitenzahl(z)) }, 0);
    if (titel !== null || s.zeilen.length <= 4) {
      if (s.zeilen.some((z) => KURSANGABE.test(z) && !istFusszeile(z, fuss) || KURSANGABE.test(z) && !hatFuss(s))) starts.add(i);
    }
  });
  let letzte: string | null = null;
  kennung.forEach((k, i) => {
    if (!k) return;
    if (letzte && k !== letzte) {
      let start = i;
      while (start - 1 > 0 && !kennung[start - 1] && ![...starts].some((x) => x === start)) start--;
      if (![...starts].some((x) => x <= i && x >= start)) starts.add(start);
    }
    letzte = k;
  });
  const sortiert = [...starts].sort((a, b) => a - b);
  return sortiert.map((startIdx, n) => {
    const endeIdx = (sortiert[n + 1] ?? roh.length) - 1;
    const erste = bereinigt[startIdx]!;
    const titel = titelfolienTitel(erste) ?? erste.zeilen.find((z) => taugtAlsTitel(z) && !istAusgeschlossenerTitel(z)) ?? `Foliensatz ${n + 1}`;
    return { start: roh[startIdx]!.seite, ende: roh[endeIdx]!.seite, titel: titel.slice(0, 80) };
  });
}

/** Titel ohne „Teil II“, „(Fortsetzung)“ … – gleichnamige Abschnitte verschiedener Sätze landen in derselben Station. */
export function stationsTitel(titel: string): string {
  return titel.replace(/\s*[-–:(]?\s*\b(?:teil\s+(?:[ivx]+|\d+)|fortsetzung|forts\.)\)?\s*$/i, '').replace(/\s+[ivx]+$/i, '').trim() || titel;
}

/**
 * B2: Titelfolien beginnen Abschnitte (ausgenommen Agenda, „Fragen?“ …); ein Foliensatz beginnt immer einen
 * Abschnitt; gleiche Titel in Folge werden zusammengelegt; folgt einer Titelfolie direkt eine weitere, gilt
 * der spätere Titel. Mit Schrifthöhen muss der Titel deutlich größer sein als der übliche Text.
 */
export function erkenneAbschnitte(seiten: SeitenInhalt[], foliensaetze: Foliensatz[] = []): Abschnitt[] {
  if (!seiten.length) return [];
  const hoehen = seiten.flatMap((s) => (s.layout ?? []).map((l) => l?.h ?? 0)).filter((h) => h > 0);
  const mittel = median(hoehen);
  const satzStart = new Set(foliensaetze.map((f) => f.start));
  const satzVon = (seite: number) => {
    const i = foliensaetze.findIndex((f) => seite >= f.start && seite <= f.ende);
    return i >= 0 ? i : undefined;
  };
  const abschnitte: Abschnitt[] = [];
  let vorherTitel = false;
  seiten.forEach((s, i) => {
    const titel = titelfolienTitel(s, mittel);
    const neuerSatz = i === 0 || satzStart.has(s.seite);
    const aktuell = abschnitte[abschnitte.length - 1];
    if (neuerSatz) {
      const ersatz = s.zeilen.find((z) => taugtAlsTitel(z) && !istAusgeschlossenerTitel(z) && !istListenpunkt(z) && !FELD.test(z) && !PFEIL.test(z));
      abschnitte.push({ start: s.seite, ende: s.seite, titel: titel ?? ersatz ?? `Ab Seite ${s.seite}`, foliensatz: satzVon(s.seite) });
      vorherTitel = titel !== null;
      return;
    }
    const vorher = seiten[i - 1]!;
    const darf = titel !== null;
    if (darf && aktuell) {
      if (normalisiere(stationsTitel(titel)) === normalisiere(stationsTitel(aktuell.titel))) {
        aktuell.ende = s.seite; // gleicher Titel in Folge
      } else if (vorherTitel && aktuell.start === vorher.seite && aktuell.ende === vorher.seite) {
        aktuell.titel = titel; // Titelfolie direkt nach Titelfolie: späterer Titel gilt
        aktuell.ende = s.seite;
      } else {
        abschnitte.push({ start: s.seite, ende: s.seite, titel, foliensatz: satzVon(s.seite) });
      }
      vorherTitel = true;
      return;
    }
    if (aktuell) aktuell.ende = s.seite;
    vorherTitel = false;
  });
  return abschnitte.map((a) => ({ ...a, titel: a.titel.slice(0, 80) }));
}

/** Phase-2-Schnittstelle: Startseiten der erkannten Abschnitte. */
export function erkenneAbschnittStarts(seiten: SeitenInhalt[], foliensaetze: Foliensatz[] = []): number[] {
  return erkenneAbschnitte(seiten, foliensaetze).map((a) => a.start);
}

/** Baut Abschnitte aus (ggf. vom Nutzer verschobenen) Startseiten; Titel aus der erkannten Gliederung. */
export function abschnitteAus(seiten: SeitenInhalt[], starts: number[], erkannt: Abschnitt[] = [], foliensaetze: Foliensatz[] = []): Abschnitt[] {
  if (!seiten.length) return [];
  const sortiert = [...new Set(starts)].filter((s) => seiten.some((x) => x.seite === s)).sort((a, b) => a - b);
  if (!sortiert.length || sortiert[0] !== seiten[0]!.seite) sortiert.unshift(seiten[0]!.seite);
  const letzte = seiten[seiten.length - 1]!.seite;
  return sortiert.map((start, i) => {
    const bekannt = erkannt.find((a) => a.start === start);
    const s = seiten.find((x) => x.seite === start)!;
    const titel = bekannt?.titel ?? titelfolienTitel(s) ?? s.zeilen.find((z) => !istAusgeschlossenerTitel(z)) ?? `Ab Seite ${start}`;
    const satz = foliensaetze.findIndex((f) => start >= f.start && start <= f.ende);
    return { start, ende: (sortiert[i + 1] ?? letzte + 1) - 1, titel: titel.slice(0, 80), foliensatz: satz >= 0 ? satz : undefined };
  });
}

// ---------- Dubletten (B13) ----------

export const DUBLETTE_AB = 0.85;
export const ENTHALTEN_AB = 0.9;

/**
 * Seiten mit gleichem normalisiertem Text, Jaccard-Ähnlichkeit ≥ 0,85 oder Containment ≥ 0,9 (kleine
 * Wortmenge fast ganz in der größeren, mindestens 8 Wörter) sind Dubletten – nach der Bereinigung, also
 * ohne Fußzeilen. Ergebnis: Seite → Original. Original ist die Seite mit mehr Text (bei Gleichstand die frühere),
 * damit beim Containment nichts verloren geht.
 */
export function findeDubletten(seiten: SeitenInhalt[]): Map<number, number> {
  const ergebnis = new Map<number, number>();
  const originale: { seite: number; w: Set<string>; text: string; zeilen: Set<string> }[] = [];
  // Weicht eine Zeile mit Zahl ab („Länge: 30 cm“ statt „25 cm“), ist das eine andere Aussage, keine Dublette.
  const zahlZeilenFehlen = (von: Set<string>, in_: Set<string>) => [...von].some((z) => /\d/.test(z) && !in_.has(z));
  for (const s of seiten) {
    const text = normalisiere(s.zeilen.join(' '));
    if (!text) continue;
    const w = woerter(text);
    if (w.size < 5) continue; // Titelfolien („Magen“, „Vielen Dank“) sind keine Dubletten
    const zeilen = new Set(s.zeilen.map(normalisiere));
    const treffer = originale.find((o) => {
      if (o.text === text) return true;
      const [klein, gross] = w.size <= o.w.size ? [zeilen, o.zeilen] : [o.zeilen, zeilen];
      const aehnlich = Math.min(o.w.size, w.size) / Math.max(o.w.size, w.size) >= DUBLETTE_AB && jaccard(o.w, w) >= DUBLETTE_AB
        && !zahlZeilenFehlen(zeilen, o.zeilen) && !zahlZeilenFehlen(o.zeilen, zeilen);
      const enthalten = Math.min(o.w.size, w.size) >= 8 && containment(o.w, w) >= ENTHALTEN_AB && !zahlZeilenFehlen(klein, gross);
      return aehnlich || enthalten;
    });
    if (!treffer) { originale.push({ seite: s.seite, w, text, zeilen }); continue; }
    if (w.size > treffer.w.size) {
      // neue Seite enthält mehr → sie wird Original, alle Kopien der alten zeigen auf sie
      const alt = treffer.seite;
      ergebnis.set(alt, s.seite);
      for (const [k, v] of ergebnis) if (v === alt) ergebnis.set(k, s.seite);
      Object.assign(treffer, { seite: s.seite, w, text, zeilen });
    } else {
      ergebnis.set(s.seite, treffer.seite);
    }
  }
  return new Map([...ergebnis].sort((a, b) => a[0] - b[0]));
}

// ---------- Fachbegriffe (B4) ----------

const FACH_ABKUERZUNG = /^(?:A|V|N|M|R|Aa|Vv|Nn|Mm|Rr|Lig|Ligg|Lnn?|Nl|Gl|Gll|Proc|For|Tr|Plex)\.\s/;
const FACH_ENDUNG = /(?:us|um|ae|is|on|ia|a|x|as|ix|ex|en)$/i;
const DEUTSCH_AUSNAHME = /(?:nis|eis|ion|raum|baum|saum|schaum|tum|haus|maus|laus|kus|bus|thema|firma|klima|sofa|kamera|aroma|extra|prima|ton|person|telefon|balkon|chen|lein|ungen|eien|en)$/i;
const BEKANNTE_FACHBEGRIFFE = new Set(['gaster', 'hepar', 'ren', 'cor', 'pulmo', 'lien', 'os', 'oris', 'cutis', 'pankreas', 'pancreas',
  'abdomen', 'lumen', 'foramen', 'omentum', 'peritoneum', 'pylorus', 'cardia', 'fundus', 'corpus', 'antrum', 'caecum', 'zäkum', 'colon', 'kolon',
  'rektum', 'rectum', 'anus', 'ileum', 'jejunum', 'duodenum', 'ösophagus', 'oesophagus', 'pharynx', 'larynx', 'trachea', 'uvula', 'appendix']);
const DEUTSCHE_WOERTER = new Set(['magen', 'darm', 'leber', 'galle', 'gallenblase', 'milz', 'niere', 'zunge', 'rachen', 'kehlkopf', 'speiseröhre',
  'dünndarm', 'dickdarm', 'mastdarm', 'blinddarm', 'wurmfortsatz', 'zwölffingerdarm', 'leerdarm', 'krummdarm', 'bauchspeicheldrüse', 'mund',
  'mundhöhle', 'zahn', 'zähne', 'lippe', 'wange', 'gaumen', 'zäpfchen', 'kehldeckel', 'luftröhre', 'herz', 'lunge', 'bauchfell', 'pfortader', 'after']);

/**
 * B4: Ist dieser Ausdruck ein Fachbegriff? Lateinische/griechische Endungen (-us, -um, -a, -ae, -is, -on, -ia, -x …),
 * Abkürzungen wie „A./V./N./M./Lig.“, eine kleine Liste bekannter Begriffe und das Glossar. Bekannte deutsche
 * Wörter und typisch deutsche Endungen (-nis, -ion, -raum …) zählen nicht.
 */
export function istFachbegriff(text: string, glossar?: { fach: Set<string>; deutsch: Set<string> }): boolean {
  const t = text.trim();
  const n = normalisiere(t);
  if (glossar?.fach.has(n)) return true;
  if (glossar?.deutsch.has(n) || DEUTSCHE_WOERTER.has(n)) return false;
  if (FACH_ABKUERZUNG.test(t)) return true;
  const w = n.split(' ').filter((x) => x.length >= 3);
  if (!w.length) return false;
  if (w.some((x) => BEKANNTE_FACHBEGRIFFE.has(x))) return true;
  if (w.some((x) => DEUTSCHE_WOERTER.has(x))) return false;
  return w.every((x) => FACH_ENDUNG.test(x) && !DEUTSCH_AUSNAHME.test(x)) || (w.length > 1 && FACH_ENDUNG.test(w[0]!) && !DEUTSCH_AUSNAHME.test(w[0]!) && FACH_ENDUNG.test(w[w.length - 1]!) && !DEUTSCH_AUSNAHME.test(w[w.length - 1]!));
}

export type GlossarWissen = { fach: Set<string>; deutsch: Set<string> };

// ---------- Regeln ----------

type Roh = Omit<Vorschlag, 'schluessel' | 'seiten' | 'abschnitt' | 'konflikt' | 'muster'> & { muster?: string };

function begriffsKarten(deutsch: string, fachbegriff: string, regel: 'pfeil' | 'klammer', umgekehrt: boolean, quelle: string): Roh[] {
  const begriff = { deutsch, fachbegriff };
  const k: Roh[] = [{ regel, typ: 'basic', vorne: `Fachbegriff für ${deutsch}?`, hinten: fachbegriff, begriff, quellzeilen: [quelle] }];
  if (umgekehrt) k.push({ regel, typ: 'basic', vorne: `Was bedeutet ${fachbegriff}?`, hinten: deutsch, begriff, quellzeilen: [quelle] });
  return k;
}

const PLATZHALTER = /^(?:…|\.{2,}|\?+|-+|x)$/i;
const KEIN_BEGRIFF = /\d|…|\.{3}|,|\s(?:und|oder|bzw\.?)\s/;

/**
 * Regel 1 (B4/B5): „A → B“. Begriffspaar nur, wenn beide Seiten ≤ 4 Wörter haben, keine Zahl/Platzhalter/Aufzählung
 * enthalten und genau eine Seite als Fachbegriff gilt – die Richtung folgt dem Fachbegriff, nicht der Pfeilseite.
 * Keine Seite oder beide Fachbegriff → eine neutrale Karte „A → ?“. Längere Seiten, Zahlen, „…“ oder Aufzählungen
 * sind Beziehungen (Versorgung, Verlauf) → „Wohin/wozu führt A?“ mit Kennzeichen „Beziehung“, ohne Glossar.
 */
export function regelPfeil(zeilen: string[], umgekehrt = true, glossar?: GlossarWissen): Roh[] {
  const k: Roh[] = [];
  for (const z of zeilen) {
    const m = PFEIL.exec(ohneMarker(z));
    if (!m) continue;
    const a = m[1]!.trim().replace(/[:;,]$/, '');
    const b = m[2]!.trim().replace(/[.;,]$/, '');
    if (!/\p{L}/u.test(a) || !/\p{L}/u.test(b) || PLATZHALTER.test(b) || PLATZHALTER.test(a)) continue;
    if (/(?:→|->|=>|⇒)/.test(b) || a.length > 60 || b.length > 80) continue; // Ketten und Sätze
    if (wortZahl(a) > 4 || wortZahl(b) > 4 || KEIN_BEGRIFF.test(a) || KEIN_BEGRIFF.test(b)) {
      if (/\d/.test(a)) continue; // „Paar 1 → …“: kein sinnvolles Subjekt
      k.push({ regel: 'pfeil', typ: 'basic', vorne: `Wohin/wozu führt ${a}?`, hinten: b, kennzeichen: 'Beziehung', quellzeilen: [z] });
      continue;
    }
    const fa = istFachbegriff(a, glossar);
    const fb = istFachbegriff(b, glossar);
    if (fa !== fb) {
      k.push(...begriffsKarten(fa ? b : a, fa ? a : b, 'pfeil', umgekehrt, z));
    } else {
      k.push({ regel: 'pfeil', typ: 'basic', vorne: `${a} → ?`, hinten: b, kennzeichen: 'Richtung unklar', quellzeilen: [z] });
    }
  }
  return k;
}

const SATZ_WORT = /(?:^|\s)(?:ist|sind|liegt|liegen|wird|werden|hat|haben|im|am|zum|zur|vom|von|mit|bei|aus|auf|für|durch|nach|über|unter|enthält|enthalten|besteht|bestehen|bildet|bilden|dient|dienen|bestimmt|regelt|reguliert|regulieren|verbindet|verbinden|sorgt|sorgen|führt|führen|kann|können)(?=\s|$)/i;
const KLAMMER = /^([\p{L}][\p{L}\-\s.]{0,40}?)\s*\(([\p{L}][\p{L}\-\s.]{0,40})\)$/u;

/**
 * Regel 2: „Wort (Fachbegriff)“ in einer Aufzählung. Gilt für Listenpunkte und für Blöcke aus mindestens zwei
 * aufeinanderfolgenden Zeilen dieser Form. Klammern mit Zahlen oder „z. B.“ zählen nicht. Richtung (B4): steht
 * der Fachbegriff außen („Pharynx (Rachen)“), wird getauscht; ist es unklar, gilt die Klammer als Fachbegriff.
 */
export function regelKlammer(zeilen: string[], umgekehrt = true, glossar?: GlossarWissen): Roh[] {
  const passt = zeilen.map((z) => {
    const m = KLAMMER.exec(ohneMarker(z));
    if (!m) return null;
    const aussen = m[1]!.trim();
    const innen = m[2]!.trim();
    if (/^(z\s?\.?\s?b|ca|vgl|s|bzw|evtl|u\s?\.?\s?a|v\s?\.?\s?a|auch|nur|oder|sowie|meist|meistens|selten|inkl|einschl|ohne|mit|bei|nach|vor|für|siehe|ggf|insb|v\s?\.?\s?a)\b/i.test(innen)
      || normalisiere(aussen) === normalisiere(innen)) return null;
    // Lernzettel: „Liegt im Wirbelkanal (…)“, „Östrogene (Menstruation)“ – Sätze und Funktionsangaben sind keine Übersetzung.
    if (wortZahl(aussen) > 4 || wortZahl(innen) > 4 || SATZ_WORT.test(aussen) || SATZ_WORT.test(innen)) return null;
    const bekanntDeutsch = (t: string) => DEUTSCHE_WOERTER.has(normalisiere(t)) || !!glossar?.deutsch.has(normalisiere(t));
    if (!istFachbegriff(aussen, glossar) && !istFachbegriff(innen, glossar) && !bekanntDeutsch(aussen) && !bekanntDeutsch(innen)) return null;
    const umdrehen = istFachbegriff(aussen, glossar) && !istFachbegriff(innen, glossar);
    return umdrehen ? { deutsch: innen, fach: aussen } : { deutsch: aussen, fach: innen };
  });
  const k: Roh[] = [];
  passt.forEach((p, i) => {
    if (!p) return;
    const imBlock = !!passt[i - 1] || !!passt[i + 1];
    if (istListenpunkt(zeilen[i]!) || imBlock) k.push(...begriffsKarten(p.deutsch, p.fach, 'klammer', umgekehrt, zeilen[i]!));
  });
  return k;
}

const WEIBLICH = /(e|ung|heit|keit|ion|ik|ur|in|schaft|tät|ei|ia|a|is)$/i;
const BEKANNTE_ARTIKEL: Record<string, 'des' | 'der'> = {
  magen: 'des', darm: 'des', dünndarm: 'des', dickdarm: 'des', mastdarm: 'des', blinddarm: 'des', zwölffingerdarm: 'des',
  leerdarm: 'des', krummdarm: 'des', ösophagus: 'des', oesophagus: 'des', pharynx: 'des', larynx: 'des', rachen: 'des',
  kehlkopf: 'des', mund: 'des', anus: 'des', after: 'des', pankreas: 'des', duodenum: 'des', jejunum: 'des', ileum: 'des',
  kolon: 'des', colon: 'des', rektum: 'des', rectum: 'des', caecum: 'des', zäkum: 'des', peritoneum: 'des', bauchfell: 'des',
  wurmfortsatz: 'des', gaumen: 'des', pylorus: 'des', fundus: 'des', corpus: 'des', antrum: 'des', omentum: 'des', zahn: 'des',
  speiseröhre: 'der', leber: 'der', galle: 'der', gallenblase: 'der', milz: 'der', niere: 'der', zunge: 'der', mundhöhle: 'der',
  bauchspeicheldrüse: 'der', appendix: 'der', pars: 'der', aorta: 'der', vena: 'der', arteria: 'der', cardia: 'der', kardia: 'der',
  pfortader: 'der', wand: 'der', schleimhaut: 'der', haut: 'der', lippe: 'der', wange: 'der', trachea: 'der', luftröhre: 'der',
  nervus: 'des', plexus: 'des', truncus: 'des', ductus: 'des', musculus: 'des', abschnitt: 'des', teil: 'des',
};
/** Genitiv-Artikel: bekannte Organe aus einer Liste (B7), sonst Faustregel nach der Endung. */
export function genitivArtikel(organ: string): 'des' | 'der' {
  const woerter = organ.trim().split(/\s+/);
  const erstes = woerter[0]!.toLowerCase().replace(/\.$/, '');
  if (/^(a|v|aa|vv)$/.test(erstes)) return 'der';
  if (/^(n|m|nn|mm|lig|r|rr)$/.test(erstes)) return 'des';
  if (BEKANNTE_ARTIKEL[erstes] && woerter.length > 1 && /^(pars|vena|arteria|nervus|plexus|truncus|ductus|musculus)$/.test(erstes)) return BEKANNTE_ARTIKEL[erstes]!;
  const letztes = woerter[woerter.length - 1]!.toLowerCase();
  if (BEKANNTE_ARTIKEL[letztes]) return BEKANNTE_ARTIKEL[letztes]!;
  return WEIBLICH.test(letztes) ? 'der' : 'des';
}

const GENITIV_ES = new Set(['mund', 'darm', 'zahn', 'wurmfortsatz']);
const GENITIV_S = new Set(['magen', 'dünndarm', 'dickdarm', 'mastdarm', 'blinddarm', 'zwölffingerdarm', 'leerdarm', 'krummdarm', 'rachen',
  'kehlkopf', 'after', 'gaumen', 'bauchfell', 'abschnitt', 'teil', 'kehldeckel', 'schlund', 'pförtner', 'magenmund', 'magenausgang']);
/** Genitivform deutscher männlicher/sächlicher Organnamen („des Magens“, „des Darmes“); Fachbegriffe bleiben. */
export function genitivForm(organ: string): string {
  const w = organ.trim().split(/\s+/);
  const letztes = w[w.length - 1]!;
  const k = letztes.toLowerCase();
  if (w.length > 1 && /^(pars|vena|arteria|a\.|v\.)$/i.test(w[0]!)) return organ;
  const endung = GENITIV_ES.has(k) || [...GENITIV_ES].some((g) => k.endsWith(g) && k.length > g.length) ? 'es'
    : GENITIV_S.has(k) || [...GENITIV_S].some((g) => k.endsWith(g) && k.length > g.length) ? 's' : '';
  return endung ? [...w.slice(0, -1), letztes + endung].join(' ') : organ;
}

// Lernzettel-Titel („Lernzettel A/P …“, „Anatomie und Physiologie …“): nur das Thema zählt.
const DOKUMENT_ZUSATZ = /\b(?:lernzettel|skript|zusammenfassung|m\d{1,2}|modul\s+\d{1,2}|a\s?\/\s?p|anatomie\s+und\s+physiologie|anatomie\s*\/\s*physiologie)(?=\s|$)/gi;
const TITEL_ZUSATZ = /\b(?:steckbrief|überblick|übersicht|abschnitte|aufbau|gefäße|gefäßversorgung|versorgung|anatomie|allgemein|lage|zusammenfassung)\b/gi;

/** B7: Organ aus dem Folientitel – ohne Zusätze nach „ - “, „ – “, „:“, Klammern und Wörter wie Steckbrief/Überblick. */
export function organAusTitel(titel: string): string | null {
  if (istListenpunkt(titel) || /[?]$/.test(titel.trim())) return null;
  let t = titel.replace(/\([^)]*\)/g, ' ').split(/\s[-–—/]\s|:/)[0]!;
  if (/^\s*steckbrief\b/i.test(titel)) t = titel.replace(/^\s*steckbrief\s*[:\-–]?\s*/i, '').split(/\s[-–—]\s|:/)[0]!;
  t = t.replace(DOKUMENT_ZUSATZ, ' ').replace(TITEL_ZUSATZ, ' ').replace(/^\s*(?:und|&)\s+/i, '').replace(/\b(?:des|der|die|das)\s*$/i, '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 40 || FELD.test(t) || !/\p{L}/u.test(t)) return null;
  return t;
}

/** Ist der Genitiv für diesen Namen verlässlich (Liste bekannter Organe, Fach-Abkürzungen, „Pars/Vena …“)? */
function genitivSicher(organ: string): boolean {
  const w = organ.trim().split(/\s+/);
  const erstes = w[0]!.toLowerCase().replace(/\.$/, '');
  const letztes = w[w.length - 1]!.toLowerCase();
  if (w.length > 3) return false;
  if (/^(a|v|aa|vv|n|m|nn|mm|lig|r|rr)$/.test(erstes) && w.length > 1) return true;
  if (/^(pars|vena|arteria|nervus|plexus|truncus|ductus|musculus)$/.test(erstes)) return true;
  return !!BEKANNTE_ARTIKEL[letztes] || GENITIV_S.has(letztes) || GENITIV_ES.has(letztes);
}

const MEHRERE_FELDER = /(?<=[.;])\s+(?=[\p{Lu}][\p{L}\-/]*(?:\s[\p{L}\-/.]+){0,2}\s*:\s)/u;

const ADJEKTIV_TEIL = /^(?:arteriell|venös|lymphatisch|nerval|innervation|lymphabfluss)$/i;
const TEIL_NAME = /^(?:pars\b|abschnitt\b|teil\b|\d+\.\s|arteriell|venös|lymph|innervation)/i;
const AUSGENOMMENE_FELDER = /^(quelle|hinweis|merke|achtung|beispiel|abb|abbildung)\.?$/i;
/** Lernzettel: „Wichtige Teile sind: …“ ist ein Satzanfang, kein Steckbrief-Feld. */
const SATZ_FELD = /\b(?:ist|sind|wird|werden|hat|haben|gibt|gibt es|bilden|bildet|besteht|bestehen|enthält|enthalten|dient|dienen)$/i;
/** Lernzettel-Steckbriefe mit Fragewörtern („Was: …“, „Warum: …“) bekommen ein sprechendes Feld. */
const FRAGEWORT_FELD: Record<string, string> = {
  was: 'Was ist das', warum: 'Ursache', wieso: 'Ursache', weshalb: 'Ursache', wer: 'Wer ist betroffen',
  wann: 'Wann tritt es auf', wo: 'Wo', wie: 'Wie', äußerung: 'Symptome', äusserung: 'Symptome',
};

/** B6: Unter-Überschrift eines Steckbriefs („Pars cervicalis“, „Arteriell“, „1. Abschnitt“) vor einem Feld-Block. */
function istTeilUeberschrift(z: string, naechste: string | undefined): boolean {
  const t = ohneMarker(z).replace(/:$/, '').trim();
  if (!t || t.length > 40 || wortZahl(t) > 5 || /[.?!]$/.test(t) || (FELD.test(ohneMarker(z)) && !/:$/.test(z.trim()))) return false;
  // Lernzettel: Aufzählungspunkte und Zeilen mit „=“ oder Zahlen sind Inhalt, keine Teil-Überschrift.
  if (!TEIL_NAME.test(t) && ((istListenpunkt(z) && !/:$/.test(z.trim())) || /=|\d/.test(t) || !/^\p{Lu}/u.test(t))) return false;
  return TEIL_NAME.test(t) || (!!naechste && FELD.test(ohneMarker(naechste)));
}

/** Überschrift-artige Zeile ohne Aufzählungszeichen: endet auf „:“ oder ist kurz, groß beginnend, ohne Satzende. */
function istBlockUeberschrift(z: string): boolean {
  if (istListenpunkt(z)) return false;
  const t = z.trim();
  if (/:$/.test(t)) return wortZahl(t) <= 6;
  return wortZahl(t) <= 5 && /^\p{Lu}/u.test(t) && !/[.,;!?]$/.test(t) && !/\d/.test(t);
}

function teilText(z: string): string {
  const t = ohneMarker(z).replace(/:$/, '').trim();
  return ADJEKTIV_TEIL.test(t) ? t.toLowerCase() : t;
}

/** Kartentext „Länge der Pars cervicalis des Ösophagus“ bzw. „Pars thoracalis des Ösophagus (arteriell)“. */
export function steckbriefThema(organ: string, feld: string, teil?: string): string {
  // Genitiv nur, wo er sicher stimmt (bekannte Organe, „Pars …“, Abkürzungen); sonst neutral in Klammern
  // („Aussehen (Monozyten)“) – Plurale und Überschriften wie „Aufgaben des Blutes“ ergäben sonst Unsinn.
  const sicher = genitivSicher(organ) && (!teil || ADJEKTIV_TEIL.test(teil) || TEIL_NAME.test(teil));
  if (!sicher) {
    const kontext = !teil ? organ : normalisiere(teil).includes(normalisiere(organ)) ? teil : `${teil}, ${organ}`;
    return `${feld} (${kontext})`;
  }
  const o = `${genitivArtikel(organ)} ${genitivArtikel(organ) === 'des' ? genitivForm(organ) : organ}`;
  if (!teil) return `${feld} ${o}`;
  if (ADJEKTIV_TEIL.test(teil)) return `${feld} ${o} (${teil})`;
  return `${feld} ${genitivArtikel(teil)} ${genitivArtikel(teil) === 'des' ? genitivForm(teil) : teil} ${o}`;
}

/**
 * Regel 3: Steckbrief „Feld: Wert“ unter einer Organ-Überschrift (Folientitel) → Lückentext
 * „Länge des Ösophagus: {{c1::25–30 cm}}“. Mindestens zwei Feld-Zeilen. B6: Unter-Überschriften (Teile wie
 * „Pars cervicalis“, „Arteriell“) gehören zum Schlüssel Organ + Teil + Feld.
 */
export function regelSteckbrief(zeilen: string[]): Roh[] {
  const [titel, ...rest] = zeilen;
  if (!titel) return [];
  const organ = organAusTitel(titel);
  if (!organ) return [];
  let teil: string | undefined;
  const felder: { feld: string; wert: string; teil?: string; zeile: string; teilZeile?: string }[] = [];
  let teilZeile: string | undefined;
  rest.forEach((z, i) => {
    const m = FELD.exec(ohneMarker(z));
    if (m && !/:$/.test(z.trim())) {
      // Lernzettel: mehrere Felder in einer Zeile („Gehirn: im Schädel. Rückenmark: im Wirbelkanal“) → je Feld eine Karte.
      for (const teilstueck of ohneMarker(z).split(MEHRERE_FELDER)) {
        const f = FELD.exec(teilstueck.trim());
        if (!f) continue;
        const feld = f[1]!.trim();
        if (!AUSGENOMMENE_FELDER.test(feld) && !SATZ_FELD.test(feld)) {
          // „(liegen hinter …)“ – ein Wert ganz in Klammern verliert die Klammern
          const wert = f[2]!.trim().replace(/[.;]$/, '').replace(/^\(([^()]*)\)$/, '$1').trim();
          if (wert) felder.push({ feld: FRAGEWORT_FELD[feld.toLowerCase()] ?? feld, wert, teil, zeile: z, teilZeile });
        }
      }
      return;
    }
    if (istTeilUeberschrift(z, rest[i + 1])) { teil = teilText(z); teilZeile = z; }
    // Eine andere Überschrift („Besonderheiten:“) beendet den Teil – sonst klebte er an späteren Feldern.
    else if (teil && istBlockUeberschrift(z)) { teil = undefined; teilZeile = undefined; }
  });
  if (felder.length < 2) return [];
  return felder.map((f) => ({
    regel: 'steckbrief' as const, typ: 'cloze' as const,
    vorne: `${steckbriefThema(organ, f.feld, f.teil)}: {{c1::${f.wert}}}`,
    steckbrief: { organ, feld: f.feld, wert: f.wert, ...(f.teil ? { teil: f.teil } : {}) },
    quellzeilen: [titel, ...(f.teilZeile ? [f.teilZeile] : []), f.zeile],
  }));
}

const REIHENFOLGE_WORT = /(abschnitte|engen\b|engstellen|schichten|schichtung|ablauf|reihenfolge|phasen|schritte|von oben nach unten|von unten nach oben|von innen nach au(?:ß|ss)en|von au(?:ß|ss)en nach innen|von oral nach aboral|von proximal nach distal|von distal nach proximal|von kranial nach kaudal|von kaudal nach kranial)/i;
export const legtReihenfolgeNahe = (text: string) => REIHENFOLGE_WORT.test(text);

const KEINE_LISTENKARTEN = /^(?:agenda|inhalt|inhaltsverzeichnis|gliederung|lernziele|ziele|überblick|übersicht|themen|heute)\b/i;

/** Ein Aufzählungspunkt mit seinen Unterpunkten */
export interface Eintrag {
  text: string;
  zeile: string;
  kinder: Eintrag[];
}

interface ListenBlock {
  ueberschrift: string;
  /** Originalzeile der Überschrift (für den Kontext der Unterpunkte) */
  kopf?: string;
  /** Punkte der obersten Ebene (Text ohne Zeichen) */
  punkte: string[];
  eintraege: Eintrag[];
  nummeriert: boolean;
  /** Signalwort für eine Reihenfolge in Überschrift, Block oder Seite */
  reihenfolge: boolean;
  quellzeilen: string[];
}

/** B9: taugt die Zeile als Überschrift eines Blocks (kein umbrochener Satzrest)? */
export function taugtAlsUeberschrift(z: string | undefined): z is string {
  if (!z) return false;
  const t = z.trim();
  return !istListenpunkt(t) && !FELD.test(t) && !PFEIL.test(t) && !/[?]$/.test(t) && !/(?:,|\bund|&)$/i.test(t)
    && !/^[\p{Ll}(&]/u.test(t) && /\p{L}/u.test(t) && t.length <= 100;
}

const ALLGEMEINE_UEBERSCHRIFT = /^(?:allgemein(?:es)?|funktion(?:en)?|aufgabe(?:n)?|lage|aufbau|besteht aus|bestandteile|eigenschaften|gefäßversorgung|versorgung|blutversorgung|innervation|merke|feinbau|einteilung|arten|formen|ursachen|symptome|therapie|diagnostik|komplikationen|definition|vorkommen|wichtig|übersicht|aussehen|wirkung|bildung|abbau|regulation|gliederung|unterteilung)$/i;

/**
 * Lernzettel: Allgemeine Überschriften („Lage“, „Funktion“) bekommen ihr Thema dazu („Lage (Uterus)“) – die nächste
 * spezifische Überschrift darüber, sonst das Thema der Seite. Ist die Überschrift der Dokumenttitel, gilt nur das Thema.
 */
function mitKontext(ueberschrift: string, zeilen: string[], kopfIndex: number): string {
  const thema = (z: string | undefined) => (z ? organAusTitel(z.replace(/[:]$/, '').trim()) : null);
  if (kopfIndex === 0 && new RegExp(DOKUMENT_ZUSATZ.source, 'i').test(ueberschrift)) return thema(ueberschrift) ?? ueberschrift;
  if (!ALLGEMEINE_UEBERSCHRIFT.test(ueberschrift)) return ueberschrift;
  for (let k = kopfIndex - 1; k >= 0; k--) {
    const z = zeilen[k]!.replace(/[:]$/, '').trim();
    if (!taugtAlsUeberschrift(zeilen[k]) || ALLGEMEINE_UEBERSCHRIFT.test(z)) continue;
    const t = k === 0 ? thema(z) : z;
    if (t && normalisiere(t) !== normalisiere(ueberschrift)) return `${ueberschrift} (${t})`;
  }
  return ueberschrift;
}

/** Zeilen eines Laufs (Punkte und Unterpunkte) → Baum; `basis` = Tiefe der obersten Ebene. */
function baum(zeilen: string[], basis: number): Eintrag[] {
  const wurzel: Eintrag[] = [];
  const pfad: { tiefe: number; e: Eintrag }[] = [];
  for (const z of zeilen) {
    const tiefe = Math.max(basis, unterTiefe(z));
    const e: Eintrag = { text: ohneMarker(z), zeile: z, kinder: [] };
    while (pfad.length && pfad[pfad.length - 1]!.tiefe >= tiefe) pfad.pop();
    (pfad.length ? pfad[pfad.length - 1]!.e.kinder : wurzel).push(e);
    pfad.push({ tiefe, e });
  }
  return wurzel;
}

/**
 * Blöcke aus Listenpunkten (mit ihren Unterpunkten). Überschrift = Zeile direkt davor, sonst die erste Zeile der
 * Seite (B9). Keine Blöcke auf Agenda-, Inhalts-, Lernziel- und Überblicksfolien. Unterpunkte direkt unter einer
 * Überschrift-Zeile („Endometrium:“ ⤷ …) bilden ebenfalls einen Block.
 */
export function findeListenBloecke(zeilen: string[]): ListenBlock[] {
  if (zeilen[0] && KEINE_LISTENKARTEN.test(zeilen[0].trim())) return [];
  const seitenSignal = zeilen.some((z) => !istListenpunkt(z) && REIHENFOLGE_WORT.test(z) && /\bvon\b.*\bnach\b/i.test(z));
  const bloecke: ListenBlock[] = [];
  for (let i = 0; i < zeilen.length; i++) {
    if (!istListenpunkt(zeilen[i]!)) continue;
    let j = i;
    while (j < zeilen.length && istListenpunkt(zeilen[j]!)) j++;
    const lauf = zeilen.slice(i, j);
    const basis = unterTiefe(lauf[0]!);
    const eintraege = baum(lauf, basis)
      // Lernzettel: ein Punkt, der nur eine Zwischenüberschrift ist („● Bestandteile:“) ohne Unterpunkte, ist kein Punkt.
      .filter((e) => e.kinder.length > 0 || !/:\s*$/.test(e.text) || wortZahl(e.text) > 4);
    const kopfIndex = taugtAlsUeberschrift(zeilen[i - 1]) ? i - 1 : taugtAlsUeberschrift(zeilen[0]) && i > 0 ? 0 : -1;
    const kopf = kopfIndex >= 0 ? zeilen[kopfIndex]! : null;
    if (eintraege.length >= 1 && kopf && !KEINE_LISTENKARTEN.test(kopf.trim())) {
      const ueberschrift = mitKontext(kopf.replace(/[:]$/, '').trim(), zeilen, kopfIndex);
      const punkte = eintraege.map((e) => e.text);
      const oben = lauf.filter((z) => unterTiefe(z) === basis);
      const nummeriert = oben.length > 0 && oben.every((p) => NUMMER_MARKER.test(p));
      // „A = B“-/„A: B“-Listen sind Zuordnungen, keine Reihenfolge (Augenmuskeln „1. M. rectus superior = nach oben innen“)
      const paarListe = punkte.filter((p) => gleichPaare(p).length || BLOCK_FELD.test(p)).length * 2 >= punkte.length;
      const reihenfolge = !paarListe && (nummeriert || legtReihenfolgeNahe(ueberschrift) || seitenSignal
        || punkte.some((p) => /\bvon\b.*\bnach\b/i.test(p) && REIHENFOLGE_WORT.test(p)));
      bloecke.push({ ueberschrift, kopf, punkte, eintraege, nummeriert, reihenfolge, quellzeilen: [kopf, ...lauf] });
    }
    i = j - 1;
  }
  return bloecke;
}

/** B11: Tabellenzeilen mit nummerierten Teilen („1 Pars superior“, „2 Pars descendens“ …), mindestens drei. */
export function findeNummerierteZeilen(zeilen: string[]): ListenBlock[] {
  const bloecke: ListenBlock[] = [];
  for (let i = 0; i < zeilen.length; i++) {
    const nr = (z: string | undefined) => { const m = z ? /^(\d{1,2})\s+(\p{L}.*)$/u.exec(z.trim()) : null; return m ? { n: Number(m[1]), text: m[2]! } : null; };
    const erste = nr(zeilen[i]);
    if (!erste || erste.n !== 1) continue;
    const teile = [erste];
    let j = i + 1;
    for (let next = nr(zeilen[j]); next && next.n === teile.length + 1; next = nr(zeilen[++j])) teile.push(next);
    if (teile.length >= 3) {
      const kopf = taugtAlsUeberschrift(zeilen[i - 1]) ? zeilen[i - 1]! : zeilen[0] ?? '';
      bloecke.push({ ueberschrift: kopf.replace(/:$/, '').trim(), punkte: teile.map((t) => t.text), eintraege: [], nummeriert: true, reihenfolge: true, quellzeilen: [kopf, ...zeilen.slice(i, j)] });
    }
    i = j - 1;
  }
  return bloecke;
}

/** Überschrift mit mehr Wörtern ist ein Satz („Das übernimmt vor allem …:“) – dann ohne „Nenne:“ davor. */
const SATZ_UEBERSCHRIFT = 8;
/** Längster Punkt, der noch in eine „Nenne“-Karte passt (Wörter ohne Klammerinhalt). Längere Punkte sind Sätze. */
export const NENNE_MAX_WOERTER = 16;

/** „A = B“ (auch mehrere, durch Komma getrennt): kurze linke Seite, keine offene Klammer */
const GLEICH_TEIL = /^\s*([^=()]{1,50}?)\s+=\s+([^=]{1,80}?)\s*$/;
/** „Feld: Wert“ in einem Aufzählungspunkt – freier als FELD (Klammern im Feld erlaubt: „Lederhaut (Sklera): weiß“) */
const BLOCK_FELD = /^([^:]{2,60}?)\s*:\s+(\S.{0,200})$/;
const woerterOhneKlammer = (t: string) => wortZahl(t.replace(/\([^)]*\)/g, ''));

/** „A = B, C = D“ → Paare (nur wenn jedes Komma-Stück ein Paar ist) */
export function gleichPaare(text: string): { a: string; b: string }[] {
  if (!/\s=\s/.test(text)) return [];
  const teile = text.split(/,\s+(?=[^,=]+\s=\s)/);
  const paare = teile.map((t) => GLEICH_TEIL.exec(t)).filter((m): m is RegExpExecArray => !!m).map((m) => ({ a: m[1]!.trim(), b: m[2]!.trim().replace(/[.;]$/, '') }));
  return paare.length === teile.length && paare.every((p) => wortZahl(p.a) <= 6 && wortZahl(p.b) <= 10) ? paare : [];
}

function blockFeld(text: string): { feld: string; wert: string } | null {
  if (gleichPaare(text).length) return null;
  const m = BLOCK_FELD.exec(text);
  const ausgeglichen = (t: string) => (t.match(/\(/g) ?? []).length === (t.match(/\)/g) ?? []).length;
  if (!m || !ausgeglichen(m[1]!) || !ausgeglichen(m[2]!) || /^\d/.test(m[1]!) || wortZahl(m[1]!) > 6 || /[.!?]$/.test(m[1]!) || AUSGENOMMENE_FELDER.test(m[1]!.trim()) || SATZ_FELD.test(m[1]!.trim())) return null;
  return { feld: FRAGEWORT_FELD[m[1]!.trim().toLowerCase()] ?? m[1]!.trim(), wert: m[2]!.trim().replace(/[.;]$/, '') };
}

/**
 * Regel 4: Überschrift + 2 bis 8 kurze Punkte → „Nenne: …“. Punkte „A: B“ zählen mit ihrem Feld („Lederhaut“), Punkte
 * „A = B“ gar nicht (eigene Karten, Regel „definition“). Seit 2026-12-11 keine Karte mehr, wenn ein Punkt ein ganzer Satz
 * ist (> 16 Wörter) oder die Hälfte der Punkte Felder sind (dann ist es ein Steckbrief, „Nenne: Wann, Warum, Was“ wäre Unsinn).
 */
export function regelAufzaehlung(zeilen: string[]): Roh[] {
  const karten: Roh[] = [];
  for (const b of findeListenBloecke(zeilen)) {
    if (b.reihenfolge || b.punkte.every((p) => KLAMMER.test(p) || PFEIL.test(p))) continue;
    // Punkte mit Unterpunkten, die nur ein Satzanfang sind („verfügt über“, „Besteht aus:“), gehören nicht in die Liste.
    const ohneGleich = b.eintraege.filter((e) => !(e.kinder.length && istOffen(e.text))).map((e) => e.text).filter((p) => !gleichPaare(p).length);
    const felder = ohneGleich.map(blockFeld);
    if (ohneGleich.length < 2 || ohneGleich.length > 8 || felder.filter(Boolean).length * 2 >= ohneGleich.length) continue;
    const antworten = ohneGleich.map((p, i) => (felder[i] ? felder[i]!.feld : p.replace(/:\s*$/, '')));
    if (antworten.some((a) => woerterOhneKlammer(a) > NENNE_MAX_WOERTER)) continue;
    karten.push({
      regel: 'aufzaehlung', typ: 'basic',
      vorne: wortZahl(b.ueberschrift.replace(/\([^)]*\)/g, '')) > SATZ_UEBERSCHRIFT ? `${b.ueberschrift}:` : `Nenne: ${b.ueberschrift}`,
      hinten: antworten.join('\n'), quellzeilen: b.quellzeilen, muster: normalisiere(b.ueberschrift),
    });
  }
  return karten;
}

const istOffen = (t: string) => /:\s*$/.test(t) || ENDET_OFFEN.test(t) || /^\p{Ll}/u.test(t)
  || /(?:^|\s)(?:über|aus|durch|von|mit|mithilfe von|wie|z\.\s?b\.)$/i.test(t);

/** Kontext vor einer Frage: „Augenlid (Palpebra) – …“; ein Punkt-Kontext bekommt die Überschrift nur, wenn er kurz ist. */
function kontextVon(ueberschrift: string, eltern?: Eintrag): string {
  if (!eltern) return ueberschrift;
  const e = eltern.text.replace(/:\s*$/, '').trim();
  // ein langer Elternpunkt („teilt sich in 2 Gewölbe“) ist kein guter Kontext – dann gilt die Überschrift
  if (woerterOhneKlammer(e) > 4 || normalisiere(e) === normalisiere(ueberschrift)) return ueberschrift;
  return `${ueberschrift} – ${e}`;
}

/**
 * Regeln „unterpunkte“ und „definition“ (2026-12-11): Aus dem Baum einer Aufzählung
 * - Punkt mit Unterpunkten → „Konjunktiva – Hält die Kornea feucht mithilfe von …“ ⇒ Unterpunkte (je Zeile),
 *   bei nur einem Unterpunkt (Erklärung) „Feinbau – Blinderfleck (Papilla nervi optici)?“ ⇒ Erklärung;
 * - „A = B“ → Lückentext „Regenbogenhaut (Iris): Verengung = {{c1::Miosis}}“ (je Paar);
 * - „A: B“, sofern der Steckbrief die Zeile nicht schon nimmt → Lückentext „Lederhaut (Sklera) (Äußere Augenhaut): {{c1::weiß}}“.
 * `verbraucht`: Zeilen, aus denen schon eine Steckbrief-Karte entstand.
 */
export function regelUnterpunkte(zeilen: string[], verbraucht: Set<string> = new Set()): Roh[] {
  const karten: Roh[] = [];
  const muster = (t: string) => normalisiere(t.replace(/\d+/g, ''));
  const gleich = (e: Eintrag, kontext: string, quell: string[]) => {
    for (const p of gleichPaare(e.text)) {
      karten.push({ regel: 'definition', typ: 'cloze', vorne: `${kontext}: ${p.a} = {{c1::${p.b}}}`, quellzeilen: [...quell, e.zeile], muster: muster(kontext) });
    }
  };
  const besuche = (e: Eintrag, ueberschrift: string, eltern: Eintrag | undefined, quell: string[]) => {
    const kontext = kontextVon(ueberschrift, eltern);
    const zeilenDazu = [...quell, ...(eltern ? [eltern.zeile] : [])];
    const schlicht = (k: Eintrag) => !k.kinder.length && !gleichPaare(k.text).length && !blockFeld(k.text);
    if (gleichPaare(e.text).length) gleich(e, kontext, zeilenDazu);
    else {
      const f = blockFeld(e.text);
      // „Lobus frontalis (Grün):“ ⤷ „Motorik, Sprachzentrum“ (genau eine Erklärung) → Lückentext
      if (!f && /:\s*$/.test(e.text) && e.kinder.length === 1 && schlicht(e.kinder[0]!) && woerterOhneKlammer(e.text) <= 6) {
        karten.push({ regel: 'definition', typ: 'cloze', vorne: `${e.text.replace(/:\s*$/, '').trim()} (${kontext}): {{c1::${e.kinder[0]!.text}}}`,
          quellzeilen: [...zeilenDazu, e.zeile, e.kinder[0]!.zeile], muster: muster(kontext) });
        return;
      }
      // „Hornhaut (Kornea): vor Pupille und Linse“ ⤷ „Schutz und Lichtbrechung“ → ein Lückentext mit beiden Angaben
      if (f && !verbraucht.has(e.zeile) && e.kinder.every(schlicht)) {
        const wert = [f.wert, ...e.kinder.map((k) => k.text)].join(', ');
        karten.push({ regel: 'definition', typ: 'cloze', vorne: `${f.feld} (${kontext}): {{c1::${wert}}}`, quellzeilen: [...zeilenDazu, e.zeile, ...e.kinder.map((k) => k.zeile)], muster: muster(kontext) });
        return;
      }
    }
    if (e.kinder.length) {
      // endet die Zeile mitten im Satz („mithilfe von:“, „verfügt über“), folgt die Antwort mit „…“ statt Fragezeichen
      const offen = /(?::|,|(?:^|\s)(?:und|oder|über|aus|durch|von|mit|wie|in|zu|zur|zum|die|der|das))\s*$/i.test(e.text);
      const nurGleich = e.kinder.every((k) => gleichPaare(k.text).length);
      const kinderFelder = e.kinder.map((k) => blockFeld(k.text));
      const frage = `${kontext} – ${e.text.replace(/:\s*$/, '').trim()}`;
      if (!nurGleich && (e.kinder.length >= 2 || offen)) {
        // Sind alle Unterpunkte Felder, reicht deren Name in der Liste – die Werte fragen eigene Karten ab.
        const antwort = kinderFelder.every(Boolean) && e.kinder.length >= 2 ? kinderFelder.map((f) => f!.feld) : e.kinder.map((k) => k.text.replace(/:\s*$/, ''));
        karten.push({ regel: 'unterpunkte', typ: 'basic', vorne: offen ? `${frage} …` : `${frage}?`, hinten: antwort.join('\n'),
          quellzeilen: [...zeilenDazu, e.zeile, ...e.kinder.map((k) => k.zeile)], muster: muster(e.text) });
      } else if (!nurGleich && e.kinder.length === 1 && !kinderFelder[0] && !e.kinder[0]!.kinder.length) {
        karten.push({ regel: 'unterpunkte', typ: 'basic', vorne: `${frage}?`, hinten: e.kinder[0]!.text,
          quellzeilen: [...zeilenDazu, e.zeile, e.kinder[0]!.zeile], muster: muster(e.text) });
      }
      for (const k of e.kinder) besuche(k, kontext, e, zeilenDazu);
    }
  };
  for (const b of findeListenBloecke(zeilen)) {
    if (b.reihenfolge) continue;
    // Unterpunkte direkt unter einer Überschrift-Zeile („Endometrium:“): die Überschrift ist der Elternpunkt.
    const unterKopf = b.kopf && unterTiefe(b.quellzeilen[1] ?? '') > 0 && !istListenpunkt(b.kopf);
    if (unterKopf) {
      const titel = zeilen[0] && zeilen[0] !== b.kopf ? zeilen[0].replace(/:\s*$/, '').trim() : b.ueberschrift;
      besuche({ text: b.kopf!, zeile: b.kopf!, kinder: b.eintraege }, titel, undefined, []);
    } else {
      for (const e of b.eintraege) besuche(e, b.ueberschrift, undefined, b.kopf ? [b.kopf] : []);
    }
  }
  // „A = B“ in Zeilen außerhalb von Aufzählungen (Kontext: Folientitel)
  zeilen.forEach((z, i) => {
    if (i === 0 || istListenpunkt(z)) return;
    gleich({ text: z.trim(), zeile: z, kinder: [] }, (zeilen[0] ?? '').replace(/:\s*$/, '').trim(), [zeilen[0]!]);
  });
  // gleiche Karte aus mehreren Wegen nur einmal
  const gesehen = new Set<string>();
  return karten.filter((k) => { const key = `${k.vorne}|${k.hinten ?? ''}`; if (gesehen.has(key)) return false; gesehen.add(key); return true; });
}

/** Regel 5 (B11): Reihenfolge bei Signalwort in Überschrift, Block oder Seite, nummerierten Punkten oder Tabellenzeilen. */
export function regelReihenfolge(zeilen: string[]): Roh[] {
  return [...findeListenBloecke(zeilen).filter((b) => b.reihenfolge), ...findeNummerierteZeilen(zeilen)]
    .map((b) => ({
      regel: 'reihenfolge' as const, typ: 'reihenfolge' as const, vorne: `Bringe in die richtige Reihenfolge: ${b.ueberschrift}`,
      elemente: b.punkte, quellzeilen: b.quellzeilen, muster: normalisiere(b.ueberschrift),
    }));
}

const FRAGEN_FOLIE = /wiederholung|kontrollfragen|lernfragen|übungsfragen|fragen zu\b|zu frage\s*\d/i;

/** Regel 6 (B11): Zeile endet mit „?“ auf einer Folie „Wiederholung(sfragen)“, „Fragen zu …“, „Zu Frage n“. */
export function regelFragen(zeilen: string[]): Roh[] {
  if (!zeilen.some((z) => FRAGEN_FOLIE.test(z))) return [];
  return zeilen.map(ohneMarker).filter((z) => /\?$/.test(z) && z.length > 3 && !FRAGEN_FOLIE.test(z) && !/^(?:noch )?fragen\?$/i.test(z))
    .map((z) => ({ regel: 'frage' as const, typ: 'basic' as const, vorne: z, hinten: '', hinweis: 'Antwort ergänzen', quellzeilen: [z] }));
}

/** B12: „Bitte beschriften Sie die Abbildung“ → Bild-Verdecken-Kandidat (keine automatischen Rechtecke). */
/**
 * Lernzettel/Skripte mit eingefügten Bildern: Eine Seite mit höchstens 5 Wörtern, die keinen Abschnitt beginnt und
 * kein ausgeschlossener Titel ist („Fragen?“, „Vielen Dank“), ist vermutlich eine Abbildung → Bild-Verdecken anbieten.
 */
export function istBildSeite(s: SeitenInhalt, abschnitte: Abschnitt[], roh?: SeitenInhalt): boolean {
  const zaehle = (zeilen: string[]) => zeilen.join(' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
  if (zaehle(s.zeilen) > 5) return false;
  // Text, der nur durch die Bereinigung wegfiel (Fußzeilen, Browser-Reste), macht keine Abbildung.
  if (roh && roh.zeilen.some((z) => istQuelleOderUrl(z))) return false;
  if (s.zeilen.length > 0 && titelfolienTitel(s) !== null) return false;
  if (abschnitte.some((a) => a.start === s.seite && s.zeilen.length > 0)) return false;
  return !s.zeilen.some((z) => istAusgeschlossenerTitel(z) && !BILDUNTERSCHRIFT.test(z.trim()));
}

/**
 * Seite mit Überschrift und Abbildung: das größte Bild bedeckt 20–90 % der Seite, höchstens 30 Wörter Text.
 * Ab 90 % ist es meist ein Folienhintergrund. Gleich große Bilder auf vielen Seiten (≥ 3 und > 30 %) sind Vorlagen-Schmuck.
 */
export const BILD_MIN_ANTEIL = 0.2;
export const BILD_MAX_ANTEIL = 0.9;
export function vorlagenBilder(seiten: SeitenInhalt[]): Set<number> {
  const zaehler = new Map<number, number>();
  for (const s of seiten) if (s.bild && s.bild >= BILD_MIN_ANTEIL) zaehler.set(s.bild, (zaehler.get(s.bild) ?? 0) + 1);
  return new Set([...zaehler].filter(([, n]) => n >= 3 && n > seiten.length * 0.3).map(([a]) => a));
}
export function istUeberschriftMitBild(s: SeitenInhalt, roh?: SeitenInhalt, vorlage: Set<number> = new Set()): boolean {
  const anteil = roh?.bild ?? s.bild ?? 0;
  if (anteil < BILD_MIN_ANTEIL || anteil >= BILD_MAX_ANTEIL || vorlage.has(anteil)) return false;
  const woerter = s.zeilen.join(' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
  if (woerter > 30) return false;
  if (roh && roh.zeilen.some((z) => istQuelleOderUrl(z))) return false;
  return !s.zeilen.some((z) => istAusgeschlossenerTitel(z) && !BILDUNTERSCHRIFT.test(z.trim()));
}

export function istBeschriftungsFolie(zeilen: string[]): boolean {
  return zeilen.some((z) => /\bbeschrift/i.test(z));
}

// ---------- Gesamtablauf ----------

export interface RegelOptionen {
  umgekehrt: boolean;
  von?: number;
  bis?: number;
  /** Vom Nutzer verschobene Abschnittsgrenzen (Startseiten). Ohne Angabe: erkannte Grenzen. */
  abschnittStarts?: number[];
  /** Begriffe aus dem Glossar (für die Fachbegriff-Erkennung, B4) */
  glossar?: GlossarWissen;
}

export interface RegelErgebnis {
  seiten: SeitenInhalt[];
  foliensaetze: Foliensatz[];
  abschnittStarts: number[];
  abschnitte: Abschnitt[];
  dubletten: { seite: number; original: number }[];
  vorschlaege: Vorschlag[];
  konflikte: KonfliktVorschlag[];
  glossar: GlossarVorschlag[];
  bildKandidaten: BildKandidat[];
}

export function regelnFuerSeite(zeilen: string[], umgekehrt: boolean, glossar?: GlossarWissen): Roh[] {
  const titelMuster = normalisiere((zeilen[0] ?? '').replace(/\d+/g, ''));
  const steckbrief = regelSteckbrief(zeilen);
  return [
    ...regelPfeil(zeilen, umgekehrt, glossar),
    ...regelKlammer(zeilen, umgekehrt, glossar),
    ...steckbrief,
    ...regelAufzaehlung(zeilen),
    ...regelUnterpunkte(zeilen, new Set(steckbrief.map((k) => k.quellzeilen[k.quellzeilen.length - 1]!))),
    ...regelReihenfolge(zeilen),
    ...regelFragen(zeilen),
  ].map((r) => ({ ...r, muster: r.muster ?? titelMuster }));
}

const inhaltsSchluessel = (r: Pick<Roh, 'regel' | 'typ' | 'vorne' | 'hinten' | 'elemente'>) =>
  kurzHash([r.regel, r.typ, r.vorne, r.hinten ?? '', (r.elemente ?? []).join('|')].join('␟'));

/** Werte für den Widerspruchs-Vergleich: „ca.“, Leerzeichen um Striche und Bindestrich-Varianten gleichsetzen. */
export function wertNorm(wert: string): string {
  return normalisiere(wert.replace(/\b(?:ca|etwa|ungefähr|ungef|rund|ca)\.?\s*/gi, '').replace(/\s*[-–—]\s*/g, '-').replace(/,/g, '.'));
}

/**
 * Wertet ein ganzes Dokument aus. Bereinigung und Foliensätze zählen über alle Seiten (Fußzeilen), Abschnitte,
 * Dubletten und Regeln gelten für den gewählten Seitenbereich.
 */
export function schlageKartenVor(alleSeiten: SeitenInhalt[], optionen: RegelOptionen): RegelErgebnis {
  const fuss = findeFusszeilen(alleSeiten);
  const bereinigtAlle = bereinigeSeiten(alleSeiten, fuss).map(fuegeFolgezeilenZusammen);
  const foliensaetzeAlle = erkenneFoliensaetze(alleSeiten, bereinigtAlle, fuss);
  const imBereich = (seite: number) => (optionen.von === undefined || seite >= optionen.von) && (optionen.bis === undefined || seite <= optionen.bis);
  const seiten = bereinigtAlle.filter((s) => imBereich(s.seite));
  const foliensaetze = foliensaetzeAlle
    .filter((f) => f.ende >= (optionen.von ?? -Infinity) && f.start <= (optionen.bis ?? Infinity))
    .map((f) => ({ ...f, start: Math.max(f.start, seiten[0]?.seite ?? f.start), ende: Math.min(f.ende, seiten[seiten.length - 1]?.seite ?? f.ende) }));
  const erkannt = erkenneAbschnitte(seiten, foliensaetze);
  const abschnitte = optionen.abschnittStarts ? abschnitteAus(seiten, optionen.abschnittStarts, erkannt, foliensaetze) : erkannt;
  const dublettenMap = findeDubletten(seiten);
  const kopien = new Map<number, number[]>();
  for (const [seite, original] of dublettenMap) kopien.set(original, [...(kopien.get(original) ?? []), seite]);
  const abschnittVon = (seite: number) => abschnitte.find((a) => seite >= a.start && seite <= a.ende)?.titel;

  // Vorschläge sammeln; gleicher Inhalt auf mehreren Seiten wird zusammengeführt.
  const nachSchluessel = new Map<string, Vorschlag>();
  const bildKandidaten: BildKandidat[] = [];
  const vorlage = vorlagenBilder(alleSeiten);
  for (const s of seiten) {
    if (dublettenMap.has(s.seite)) continue;
    if (istBeschriftungsFolie(s.zeilen)) { bildKandidaten.push({ seite: s.seite, text: s.zeilen.find((z) => /beschrift/i.test(z)) ?? '' }); continue; }
    const seitenListe = [s.seite, ...(kopien.get(s.seite) ?? [])].sort((a, b) => a - b);
    const rohe = regelnFuerSeite(s.zeilen, optionen.umgekehrt, optionen.glossar);
    if (!rohe.length && istBildSeite(s, abschnitte, alleSeiten.find((a) => a.seite === s.seite))) {
      bildKandidaten.push({ seite: s.seite, text: s.zeilen.join(' ') || 'kaum Text – vermutlich eine Abbildung', ohneText: true });
      continue;
    }
    if (!rohe.length && istUeberschriftMitBild(s, alleSeiten.find((a) => a.seite === s.seite), vorlage)) {
      bildKandidaten.push({ seite: s.seite, text: `${s.zeilen[0] ?? ''} (mit Abbildung)`.trim(), mitBild: true });
      continue;
    }
    for (const r of rohe) {
      const schluessel = inhaltsSchluessel(r);
      const alt = nachSchluessel.get(schluessel);
      if (alt) { alt.seiten = [...new Set([...alt.seiten, ...seitenListe])].sort((a, b) => a - b); continue; }
      nachSchluessel.set(schluessel, { ...r, muster: r.muster ?? '', schluessel, seiten: seitenListe, abschnitt: abschnittVon(s.seite) });
    }
  }
  const vorschlaege = [...nachSchluessel.values()];

  // Widersprüche: gleiches Organ + gleicher Teil + gleiches Feld, verschiedene Werte auf verschiedenen Seiten (B6).
  // Hat eine Seite für denselben Schlüssel mehrere Werte, ist der Teil nicht erkannt → kein Widerspruch.
  const gruppen = new Map<string, Vorschlag[]>();
  for (const v of vorschlaege) {
    if (!v.steckbrief) continue;
    const k = `${normalisiere(v.steckbrief.organ)}|${normalisiere(v.steckbrief.teil ?? '')}|${normalisiere(v.steckbrief.feld)}`;
    gruppen.set(k, [...(gruppen.get(k) ?? []), v]);
  }
  const konflikte: KonfliktVorschlag[] = [];
  for (const [k, liste] of gruppen) {
    const werteJeSeite = new Map<number, Set<string>>();
    for (const v of liste) for (const s of v.seiten) werteJeSeite.set(s, new Set([...(werteJeSeite.get(s) ?? []), wertNorm(v.steckbrief!.wert)]));
    if ([...werteJeSeite.values()].some((w) => w.size > 1)) continue;
    const werte = new Set(liste.map((v) => wertNorm(v.steckbrief!.wert)));
    if (werte.size < 2) continue;
    const { organ, feld, teil } = liste[0]!.steckbrief!;
    const schluessel = kurzHash('konflikt|' + k);
    konflikte.push({
      schluessel,
      thema: steckbriefThema(organ, feld, teil),
      aussagen: liste.map((v) => ({ text: `${v.steckbrief!.feld}: ${v.steckbrief!.wert}`, seite: v.seiten[0]! })),
    });
    for (const v of liste) v.konflikt = schluessel;
  }

  // Glossar aus den Begriffspaaren (Regeln 1 und 2).
  const glossarMap = new Map<string, GlossarVorschlag>();
  for (const v of vorschlaege) {
    if (!v.begriff) continue;
    const schluessel = glossarSchluessel(v.begriff.deutsch, v.begriff.fachbegriff);
    const alt = glossarMap.get(schluessel);
    if (alt) alt.seiten = [...new Set([...alt.seiten, ...v.seiten])].sort((a, b) => a - b);
    else glossarMap.set(schluessel, { schluessel, ...v.begriff, seiten: [...v.seiten] });
  }

  return {
    seiten, foliensaetze, abschnittStarts: abschnitte.map((a) => a.start), abschnitte,
    dubletten: [...dublettenMap].map(([seite, original]) => ({ seite, original })),
    vorschlaege, konflikte, glossar: [...glossarMap.values()], bildKandidaten,
  };
}

export const glossarSchluessel = (deutsch: string, fachbegriff: string) => kurzHash(`${normalisiere(deutsch)}|${normalisiere(fachbegriff)}`);
