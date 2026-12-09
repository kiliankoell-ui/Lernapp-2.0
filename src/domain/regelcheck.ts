// Bericht für `npm run regelcheck` (Bauauftrag Phase 3 §3.1). Rein: bekommt Seiten, liefert Markdown.
// Der Bericht enthält Folientext und wird nur nach lokal/ geschrieben (nie committen).
import { REGEL_TITEL, schlageKartenVor, type RegelName, type SeitenInhalt, type Vorschlag } from './regelimport';
import { stueckeZuZeilen, zeilenUndLayout, type TextStueck } from './textzeilen';

interface PdfTextItem { str?: string; transform?: number[]; width?: number; height?: number }

/** pdf.js-Textinhalt einer Seite → Zeilen (wie beim Import in der App). */
export function seiteAusTextinhalt(seite: number, items: PdfTextItem[], breite?: number): SeitenInhalt {
  const stuecke: TextStueck[] = [];
  for (const it of items) {
    if (typeof it.str !== 'string' || !it.transform) continue;
    stuecke.push({ str: it.str, x: it.transform[4]!, y: it.transform[5]!, hoehe: it.height ?? 0, breite: it.width ?? 0 });
  }
  return { seite, ...zeilenUndLayout(stueckeZuZeilen(stuecke, breite)) };
}

/** Kleiner deterministischer Zufall (mulberry32) für die Stichprobe. */
export function zufall(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function stichprobe<T>(liste: T[], n: number, rnd: () => number): T[] {
  const kopie = [...liste];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j]!, kopie[i]!];
  }
  return kopie.slice(0, n);
}

/** Zeile ohne Zahlen am Anfang/Ende (Fußzeilen mit wechselnder Seitenzahl). */
const kern = (z: string) => z.replace(/^[\d\s/|.,:;\-–]+/, '').replace(/[\s/|.,:;\-–\d]+$/, '').toLowerCase();

/** Abschnittstitel, die (ohne Zahlen) auf ≥ 30 % der Rohseiten vorkommen, gelten als Fußzeile. */
export function titelMitFusszeile(roh: SeitenInhalt[], titel: string[]): string[] {
  const zaehler = new Map<string, number>();
  for (const s of roh) for (const k of new Set(s.zeilen.map(kern))) if (k.length >= 3) zaehler.set(k, (zaehler.get(k) ?? 0) + 1);
  const grenze = Math.max(3, roh.length * 0.3);
  const fuss = [...zaehler].filter(([, n]) => n >= grenze).map(([k]) => k);
  return titel.filter((t) => fuss.some((f) => kern(t).includes(f)));
}

function vorschlagZeile(v: Vorschlag): string {
  const hinten = v.hinten ? ` → ${v.hinten.replace(/\n/g, ' · ')}` : v.elemente ? ` → ${v.elemente.join(' → ')}` : '';
  const warum = (v as Vorschlag & { quellzeilen?: string[] }).quellzeilen;
  const kennz = (v as Vorschlag & { kennzeichen?: string }).kennzeichen;
  return `${v.vorne}${hinten}${kennz ? ` **[${kennz}]**` : ''} _(S. ${v.seiten.join(', ')}${v.abschnitt ? `; ${v.abschnitt}` : ''})_`
    + (warum?.length ? `\n    - Quelle: ${warum.map((z) => `„${z}“`).join(' / ')}` : '');
}

export function regelcheckBericht(seiten: SeitenInhalt[], o: { seed: number; datei?: string; jetzt: Date }) {
  const e = schlageKartenVor(seiten, { umgekehrt: true });
  const rnd = zufall(o.seed);
  const regeln = Object.keys(REGEL_TITEL) as RegelName[];
  const jeRegel = regeln.map((r) => [r, e.vorschlaege.filter((v) => v.regel === r)] as const);
  const fussTitel = titelMitFusszeile(seiten, e.abschnitte.map((a) => a.titel));
  const extra = e as unknown as { foliensaetze?: unknown[]; bildKandidaten?: unknown[] };
  const zahlen: [string, number][] = [
    ['Seiten', seiten.length],
    ...(extra.foliensaetze ? [['Foliensätze', extra.foliensaetze.length] as [string, number]] : []),
    ['Abschnitte', e.abschnitte.length],
    ['Abschnittstitel mit Fußzeile', fussTitel.length],
    ['Dubletten', e.dubletten.length],
    ['Vorschläge gesamt', e.vorschlaege.length],
    ...jeRegel.map(([r, l]) => [`Vorschläge ${r}`, l.length] as [string, number]),
    ['Widersprüche', e.konflikte.length],
    ['Glossar', e.glossar.length],
    ...(extra.bildKandidaten ? [['Bild-Verdecken-Kandidaten', extra.bildKandidaten.length] as [string, number]] : []),
  ];
  const zahlenText = zahlen.map(([k, n]) => `${k}: ${n}`).join('\n');

  const t: string[] = [];
  t.push(`# Regelcheck ${o.jetzt.toISOString().slice(0, 16).replace('T', ' ')}`, '');
  t.push(`Datei: ${o.datei ?? '?'} · Seed: ${o.seed}`, '', '**Nur lokal – enthält Folientext. Nicht committen.**', '');
  t.push('## Zahlen', '', '| Größe | Anzahl |', '| --- | --- |', ...zahlen.map(([k, n]) => `| ${k} | ${n} |`), '');
  t.push('## Abschnitte', '', ...e.abschnitte.map((a) => `- S. ${a.start}–${a.ende}: ${a.titel}`), '');
  if (fussTitel.length) t.push('### Titel mit Fußzeile', '', ...fussTitel.map((x) => `- ${x}`), '');
  t.push('## Je Regel 15 Stichproben', '');
  for (const [r, l] of jeRegel) {
    t.push(`### ${REGEL_TITEL[r]} (${l.length})`, '');
    for (const v of stichprobe(l, 15, rnd)) t.push(`- ${vorschlagZeile(v)}`);
    t.push('');
  }
  t.push('## Stichprobe', '', 'Je Vorschlag `[ ]` ersetzen durch `[ok]`, `[ändern]` oder `[weg]`. Auswerten:',
    '`npm run regelcheck -- --auswerten <diese Datei>`', '');
  for (const v of stichprobe(e.vorschlaege, 40, rnd)) t.push(`- [ ] (${v.regel}) ${vorschlagZeile(v)}`);
  t.push('', '## Widersprüche', '', 'Je Widerspruch `[ ]` ersetzen durch `[echt]` oder `[falsch]`.', '');
  for (const k of e.konflikte) t.push(`- [ ] ${k.thema}: ${k.aussagen.map((a) => `„${a.text}“ (S. ${a.seite})`).join(' ↔ ')}`);
  t.push('');
  return { text: t.join('\n'), zahlen, zahlenText };
}
