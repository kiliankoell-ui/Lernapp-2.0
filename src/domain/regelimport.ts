// Regel-Import aus PDF-Text (Bauauftrag Phase 2, §3.1): ohne KI aus Folientext Kartenvorschläge erzeugen.
// Alles hier ist rein (keine Datenbank, keine Zeit); jede Regel ist eine eigene, getestete Funktion.

export interface SeitenInhalt {
  seite: number;
  zeilen: string[];
}

export type RegelName = 'pfeil' | 'klammer' | 'steckbrief' | 'aufzaehlung' | 'reihenfolge' | 'frage';

export const REGEL_TITEL: Record<RegelName, string> = {
  pfeil: 'Begriffspaare „A → B“',
  klammer: 'Begriff (Fachbegriff)',
  steckbrief: 'Steckbrief „Feld: Wert“',
  aufzaehlung: 'Überschrift mit Aufzählung',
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
  /** Steckbrief-Angabe (für Widersprüche) */
  steckbrief?: { organ: string; feld: string; wert: string };
  /** Schlüssel des Widerspruchs, falls diese Angabe einer anderen Seite widerspricht */
  konflikt?: string;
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

const LISTEN_MARKER = /^\s*(?:[•\-–▪◦○●*·►]|\d{1,2}[.)])\s+/;
const NUMMER_MARKER = /^\s*\d{1,2}[.)]\s+/;

export const istListenpunkt = (z: string) => LISTEN_MARKER.test(z);
export const ohneMarker = (z: string) => z.replace(LISTEN_MARKER, '').trim();

const FELD = /^([\p{Lu}][\p{L}\-/]*(?:\s[\p{L}\-/]+){0,2})\s*:\s*(\S.*)$/u;
const PFEIL = /^(.+?)\s*(?:→|->|=>|⇒)\s*(.+)$/;

// ---------- Bereinigung ----------

export const HAEUFIG_AB = 0.3;

function zeileNorm(z: string): string {
  return z.replace(/\s+/g, ' ').trim();
}

/** Reine Seitenzahl („12“, „Seite 12“, „12 / 40“, „Folie 3 von 20“). */
export function istSeitenzahl(z: string): boolean {
  return /^(?:(?:seite|folie|s\.)\s*)?\d{1,4}(?:\s*(?:\/|von)\s*\d{1,4})?$/i.test(z.trim());
}

/** Zeilen mit Quellenangabe oder nur einer URL. */
export function istQuelleOderUrl(z: string): boolean {
  const t = z.trim();
  return /^quelle\s*:/i.test(t) || /^(?:https?:\/\/|www\.)\S+$/i.test(t);
}

/**
 * Entfernt Zeilen, die auf mehr als 30 % der Seiten gleich vorkommen (Fußzeilen), reine Seitenzahlen,
 * Quellenangaben und reine URLs. Häufigkeit zählt erst ab drei Seiten (sonst verschwände bei kurzen
 * Dokumenten jeder Text).
 */
export function bereinigeSeiten(seiten: SeitenInhalt[]): SeitenInhalt[] {
  const zaehler = new Map<string, number>();
  for (const s of seiten) {
    for (const z of new Set(s.zeilen.map(zeileNorm))) zaehler.set(z, (zaehler.get(z) ?? 0) + 1);
  }
  const grenze = seiten.length * HAEUFIG_AB;
  const haeufig = new Set([...zaehler].filter(([, n]) => n >= 3 && n > grenze).map(([z]) => z));
  return seiten.map((s) => ({
    seite: s.seite,
    zeilen: s.zeilen.map(zeileNorm).filter((z) => z && !haeufig.has(z) && !istSeitenzahl(z) && !istQuelleOderUrl(z)),
  }));
}

// ---------- Abschnitte (Foliensätze) ----------

export function taugtAlsTitel(text: string): boolean {
  const t = text.trim();
  return t.length >= 2 && t.length <= 80 && /\p{L}/u.test(t) && !/[.?!:;,]$/.test(t);
}

/**
 * Eine Seite mit höchstens 2 Zeilen nach einer inhaltsreichen Seite (≥ 3 Zeilen), deren Text als Titel
 * taugt, beginnt einen neuen Abschnitt. Die erste Seite beginnt immer einen Abschnitt.
 */
export function erkenneAbschnittStarts(seiten: SeitenInhalt[]): number[] {
  const starts: number[] = [];
  seiten.forEach((s, i) => {
    if (i === 0) { starts.push(s.seite); return; }
    const vorher = seiten[i - 1]!;
    if (s.zeilen.length >= 1 && s.zeilen.length <= 2 && vorher.zeilen.length >= 3 && taugtAlsTitel(s.zeilen.join(' '))) {
      starts.push(s.seite);
    }
  });
  return starts;
}

/** Baut Abschnitte aus (ggf. vom Nutzer verschobenen) Startseiten. */
export function abschnitteAus(seiten: SeitenInhalt[], starts: number[]): Abschnitt[] {
  if (!seiten.length) return [];
  const sortiert = [...new Set(starts)].filter((s) => seiten.some((x) => x.seite === s)).sort((a, b) => a - b);
  if (!sortiert.length || sortiert[0] !== seiten[0]!.seite) sortiert.unshift(seiten[0]!.seite);
  const letzte = seiten[seiten.length - 1]!.seite;
  return sortiert.map((start, i) => {
    const s = seiten.find((x) => x.seite === start)!;
    const ganz = s.zeilen.join(' – ');
    const titel = s.zeilen.length && s.zeilen.length <= 2 && taugtAlsTitel(ganz) ? ganz : (s.zeilen[0] ?? `Ab Seite ${start}`);
    return { start, ende: (sortiert[i + 1] ?? letzte + 1) - 1, titel: titel.slice(0, 80) };
  });
}

// ---------- Dubletten ----------

export const DUBLETTE_AB = 0.85;

/**
 * Seiten mit gleichem normalisiertem Text oder Jaccard-Ähnlichkeit der Wortmengen ≥ 0,85 sind Dubletten.
 * Ergebnis: Seite → erste gleichartige Seite (nur für Dubletten).
 */
export function findeDubletten(seiten: SeitenInhalt[]): Map<number, number> {
  const ergebnis = new Map<number, number>();
  const exakt = new Map<string, number>();
  const originale: { seite: number; w: Set<string> }[] = [];
  for (const s of seiten) {
    const text = normalisiere(s.zeilen.join(' '));
    if (!text) continue;
    const gleich = exakt.get(text);
    if (gleich !== undefined) { ergebnis.set(s.seite, gleich); continue; }
    const w = woerter(text);
    // Jaccard ≥ 0,85 setzt voraus, dass die kleinere Menge ≥ 85 % der größeren hat.
    const treffer = originale.find((o) => Math.min(o.w.size, w.size) / Math.max(o.w.size, w.size) >= DUBLETTE_AB
      && jaccard(o.w, w) >= DUBLETTE_AB);
    if (treffer) { ergebnis.set(s.seite, treffer.seite); continue; }
    exakt.set(text, s.seite);
    originale.push({ seite: s.seite, w });
  }
  return ergebnis;
}

// ---------- Regeln ----------

type Roh = Omit<Vorschlag, 'schluessel' | 'seiten' | 'abschnitt' | 'konflikt'>;

function begriffsKarten(deutsch: string, fachbegriff: string, regel: 'pfeil' | 'klammer', umgekehrt: boolean): Roh[] {
  const begriff = { deutsch, fachbegriff };
  const k: Roh[] = [{ regel, typ: 'basic', vorne: `Fachbegriff für ${deutsch}?`, hinten: fachbegriff, begriff }];
  if (umgekehrt) k.push({ regel, typ: 'basic', vorne: `Was bedeutet ${fachbegriff}?`, hinten: deutsch, begriff });
  return k;
}

const kurzerBegriff = (t: string) => t.length >= 2 && t.length <= 60 && /\p{L}/u.test(t) && !/[→>]/.test(t);

/** Regel 1: „A → B“ oder „A -> B“ → „Fachbegriff für A?“ → B (und umgekehrt). */
export function regelPfeil(zeilen: string[], umgekehrt = true): Roh[] {
  const k: Roh[] = [];
  for (const z of zeilen) {
    const m = PFEIL.exec(ohneMarker(z));
    if (!m) continue;
    const a = m[1]!.trim().replace(/[:;,]$/, '');
    const b = m[2]!.trim().replace(/[.;,]$/, '');
    if (kurzerBegriff(a) && kurzerBegriff(b)) k.push(...begriffsKarten(a, b, 'pfeil', umgekehrt));
  }
  return k;
}

const KLAMMER = /^([\p{L}][\p{L}\-\s]{0,40}?)\s*\(([\p{L}][\p{L}\-\s.]{0,40})\)$/u;

/**
 * Regel 2: „Wort (Fachbegriff)“ in einer Aufzählung → wie Regel 1. Gilt für Listenpunkte und für
 * Blöcke aus mindestens zwei aufeinanderfolgenden Zeilen dieser Form. Klammern mit Zahlen oder
 * Abkürzungen wie „z. B.“ sind keine Fachbegriffe.
 */
export function regelKlammer(zeilen: string[], umgekehrt = true): Roh[] {
  const passt = zeilen.map((z) => {
    const m = KLAMMER.exec(ohneMarker(z));
    if (!m) return null;
    const deutsch = m[1]!.trim();
    const fach = m[2]!.trim();
    if (/^(z\s?\.?\s?b|ca|vgl|s|bzw|evtl|u\s?\.?\s?a)\b/i.test(fach) || normalisiere(deutsch) === normalisiere(fach)) return null;
    return { deutsch, fach };
  });
  const k: Roh[] = [];
  passt.forEach((p, i) => {
    if (!p) return;
    const imBlock = !!passt[i - 1] || !!passt[i + 1];
    if (istListenpunkt(zeilen[i]!) || imBlock) k.push(...begriffsKarten(p.deutsch, p.fach, 'klammer', umgekehrt));
  });
  return k;
}

const WEIBLICH = /(e|ung|heit|keit|ion|ik|ur|in|schaft|tät|ei)$/i;
const WEIBLICH_WOERTER = new Set(['leber', 'galle', 'gallenblase', 'milz', 'niere', 'blase', 'speiseröhre', 'zunge', 'luftröhre', 'haut', 'wand', 'schleimhaut']);
/** Genitiv-Artikel (Faustregel): „Länge des Ösophagus“, „Länge der Speiseröhre“. */
export function genitivArtikel(organ: string): 'des' | 'der' {
  const letztes = organ.trim().split(/\s+/).pop()!.toLowerCase();
  return WEIBLICH_WOERTER.has(letztes) || WEIBLICH.test(letztes) ? 'der' : 'des';
}

export function organAusTitel(titel: string): string | null {
  const t = titel.replace(/^steckbrief\s*[:\-–]?\s*/i, '').replace(/[:]$/, '').trim();
  if (!t || t.length > 40 || FELD.test(t) || istListenpunkt(titel) || /[?]$/.test(t)) return null;
  return t;
}

/**
 * Regel 3: Steckbrief „Feld: Wert“ unter einer Organ-Überschrift (Folientitel) → Lückentext
 * „Länge des Ösophagus: {{c1::25–30 cm}}“. Ein Steckbrief hat mindestens zwei Feld-Zeilen.
 */
export function regelSteckbrief(zeilen: string[]): Roh[] {
  const [titel, ...rest] = zeilen;
  if (!titel) return [];
  const organ = organAusTitel(titel);
  if (!organ) return [];
  const felder = rest.map((z) => FELD.exec(ohneMarker(z))).filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ feld: m[1]!.trim(), wert: m[2]!.trim().replace(/[.;]$/, '') }))
    .filter((f) => !/^(quelle|hinweis|merke|achtung|beispiel)$/i.test(f.feld));
  if (felder.length < 2) return [];
  return felder.map((f) => ({
    regel: 'steckbrief' as const, typ: 'cloze' as const,
    vorne: `${f.feld} ${genitivArtikel(organ)} ${organ}: {{c1::${f.wert}}}`,
    steckbrief: { organ, feld: f.feld, wert: f.wert },
  }));
}

const REIHENFOLGE_WORT = /(abschnitt|enge\b|engen\b|engstelle|schicht|ablauf|reihenfolge|phase|schritt|von oben nach unten|von unten nach oben|von innen nach au(?:ß|ss)en|von au(?:ß|ss)en nach innen|von oral nach aboral|von proximal nach distal|von kranial nach kaudal)/i;
export const legtReihenfolgeNahe = (ueberschrift: string) => REIHENFOLGE_WORT.test(ueberschrift);

interface ListenBlock {
  ueberschrift: string;
  punkte: string[];
  nummeriert: boolean;
}

/** Überschrift (kein Listenpunkt, keine Feld-Zeile) gefolgt von 2 bis 8 Listenpunkten. */
export function findeListenBloecke(zeilen: string[]): ListenBlock[] {
  const bloecke: ListenBlock[] = [];
  for (let i = 0; i < zeilen.length; i++) {
    const kopf = zeilen[i]!;
    if (istListenpunkt(kopf) || FELD.test(kopf) || PFEIL.test(kopf) || /[?]$/.test(kopf)) continue;
    let j = i + 1;
    while (j < zeilen.length && istListenpunkt(zeilen[j]!)) j++;
    const punkte = zeilen.slice(i + 1, j);
    if (punkte.length >= 2 && punkte.length <= 8) {
      bloecke.push({ ueberschrift: kopf.replace(/[:]$/, '').trim(), punkte: punkte.map(ohneMarker), nummeriert: punkte.every((p) => NUMMER_MARKER.test(p)) });
      i = j - 1;
    }
  }
  return bloecke;
}

/** Regel 4: Überschrift + 2 bis 8 Aufzählungspunkte → „Nenne: …“. Reihenfolgen und Begriffslisten übernehmen andere Regeln. */
export function regelAufzaehlung(zeilen: string[]): Roh[] {
  return findeListenBloecke(zeilen)
    .filter((b) => !legtReihenfolgeNahe(b.ueberschrift))
    .filter((b) => !b.punkte.every((p) => KLAMMER.test(p) || PFEIL.test(p)))
    .map((b) => ({ regel: 'aufzaehlung' as const, typ: 'basic' as const, vorne: `Nenne: ${b.ueberschrift}`, hinten: b.punkte.join('\n') }));
}

/** Regel 5: nummerierte oder „von oben nach unten“-Liste mit passender Überschrift → Reihenfolge. */
export function regelReihenfolge(zeilen: string[]): Roh[] {
  return findeListenBloecke(zeilen)
    .filter((b) => legtReihenfolgeNahe(b.ueberschrift))
    .map((b) => ({ regel: 'reihenfolge' as const, typ: 'reihenfolge' as const, vorne: `Bringe in die richtige Reihenfolge: ${b.ueberschrift}`, elemente: b.punkte }));
}

/** Regel 6: Zeile endet mit „?“ auf einer Folie „Wiederholungsfragen“ → Frage mit leerer Rückseite. */
export function regelFragen(zeilen: string[]): Roh[] {
  if (!zeilen.some((z) => /wiederholungsfragen|kontrollfragen|lernfragen/i.test(z))) return [];
  return zeilen.map(ohneMarker).filter((z) => /\?$/.test(z) && z.length > 3)
    .map((z) => ({ regel: 'frage' as const, typ: 'basic' as const, vorne: z, hinten: '', hinweis: 'Antwort ergänzen' }));
}

// ---------- Gesamtablauf ----------

export interface RegelOptionen {
  umgekehrt: boolean;
  von?: number;
  bis?: number;
  /** Vom Nutzer verschobene Abschnittsgrenzen (Startseiten). Ohne Angabe: erkannte Grenzen. */
  abschnittStarts?: number[];
}

export interface RegelErgebnis {
  seiten: SeitenInhalt[];
  abschnittStarts: number[];
  abschnitte: Abschnitt[];
  dubletten: { seite: number; original: number }[];
  vorschlaege: Vorschlag[];
  konflikte: KonfliktVorschlag[];
  glossar: GlossarVorschlag[];
}

export function regelnFuerSeite(zeilen: string[], umgekehrt: boolean): Roh[] {
  return [
    ...regelPfeil(zeilen, umgekehrt),
    ...regelKlammer(zeilen, umgekehrt),
    ...regelSteckbrief(zeilen),
    ...regelAufzaehlung(zeilen),
    ...regelReihenfolge(zeilen),
    ...regelFragen(zeilen),
  ];
}

const inhaltsSchluessel = (r: Pick<Roh, 'regel' | 'typ' | 'vorne' | 'hinten' | 'elemente'>) =>
  kurzHash([r.regel, r.typ, r.vorne, r.hinten ?? '', (r.elemente ?? []).join('|')].join('␟'));

/**
 * Wertet ein ganzes Dokument aus. Die Bereinigung zählt über alle Seiten (Fußzeilen), Abschnitte,
 * Dubletten und Regeln gelten für den gewählten Seitenbereich.
 */
export function schlageKartenVor(alleSeiten: SeitenInhalt[], optionen: RegelOptionen): RegelErgebnis {
  const bereinigt = bereinigeSeiten(alleSeiten);
  const seiten = bereinigt.filter((s) => (optionen.von === undefined || s.seite >= optionen.von) && (optionen.bis === undefined || s.seite <= optionen.bis));
  const abschnittStarts = optionen.abschnittStarts ?? erkenneAbschnittStarts(seiten);
  const abschnitte = abschnitteAus(seiten, abschnittStarts);
  const dublettenMap = findeDubletten(seiten);
  const kopien = new Map<number, number[]>();
  for (const [seite, original] of dublettenMap) kopien.set(original, [...(kopien.get(original) ?? []), seite]);
  const abschnittVon = (seite: number) => abschnitte.find((a) => seite >= a.start && seite <= a.ende)?.titel;

  // Vorschläge sammeln; gleicher Inhalt auf mehreren Seiten wird zusammengeführt.
  const nachSchluessel = new Map<string, Vorschlag>();
  for (const s of seiten) {
    if (dublettenMap.has(s.seite)) continue;
    const seitenListe = [s.seite, ...(kopien.get(s.seite) ?? [])];
    for (const r of regelnFuerSeite(s.zeilen, optionen.umgekehrt)) {
      const schluessel = inhaltsSchluessel(r);
      const alt = nachSchluessel.get(schluessel);
      if (alt) { alt.seiten = [...new Set([...alt.seiten, ...seitenListe])].sort((a, b) => a - b); continue; }
      nachSchluessel.set(schluessel, { ...r, schluessel, seiten: seitenListe, abschnitt: abschnittVon(s.seite) });
    }
  }
  const vorschlaege = [...nachSchluessel.values()];

  // Widersprüche: gleiches Organ + gleiches Feld, verschiedene Werte auf verschiedenen Seiten.
  const gruppen = new Map<string, Vorschlag[]>();
  for (const v of vorschlaege) {
    if (!v.steckbrief) continue;
    const k = `${normalisiere(v.steckbrief.organ)}|${normalisiere(v.steckbrief.feld)}`;
    gruppen.set(k, [...(gruppen.get(k) ?? []), v]);
  }
  const konflikte: KonfliktVorschlag[] = [];
  for (const [k, liste] of gruppen) {
    const werte = new Set(liste.map((v) => normalisiere(v.steckbrief!.wert)));
    if (werte.size < 2) continue;
    const { organ, feld } = liste[0]!.steckbrief!;
    const schluessel = kurzHash('konflikt|' + k);
    konflikte.push({
      schluessel,
      thema: `${feld} ${genitivArtikel(organ)} ${organ}`,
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
    seiten, abschnittStarts: abschnitte.map((a) => a.start), abschnitte,
    dubletten: [...dublettenMap].map(([seite, original]) => ({ seite, original })),
    vorschlaege, konflikte, glossar: [...glossarMap.values()],
  };
}

export const glossarSchluessel = (deutsch: string, fachbegriff: string) => kurzHash(`${normalisiere(deutsch)}|${normalisiere(fachbegriff)}`);
