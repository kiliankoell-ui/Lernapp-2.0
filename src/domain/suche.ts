import MiniSearch from 'minisearch';
import type { GlossarEintrag, Karte, Seitentext } from '../db/typen';
import { clozeKlartext } from './cloze';
import { falte } from './text';

// Volltextsuche (Phase 2, M10): ein minisearch-Index über Karten, Folientexte und Glossar.
// Deutsch-tauglich: Kleinschreibung, ä=ae, ö=oe, ü=ue, ß=ss; Präfixsuche; Tippfehler-Toleranz 1.

export type TrefferArt = 'karte' | 'folie' | 'glossar';

interface SuchDokument {
  id: string;
  art: TrefferArt;
  titel: string;
  text: string;
}

export interface Treffer {
  id: string;
  art: TrefferArt;
  titel: string;
  text: string;
  punkte: number;
  /** gefaltete Index-Begriffe, die gepasst haben (für die Markierung) */
  begriffe: string[];
}

/** Ab dieser Wortlänge ist ein Tippfehler erlaubt (kürzere Wörter träfen sonst zu viel). */
export const FUZZY_AB = 4;

export const verarbeiteBegriff = (t: string): string | null => {
  const f = falte(t).replace(/[^\p{L}\p{N}]/gu, '');
  return f.length ? f : null;
};

function kartenText(k: Karte): string {
  return [
    k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne, k.hinten ?? '', k.hinweis ?? '', ...(k.optionen ?? []), ...(k.elemente ?? []),
    ...(k.paare ?? []).flatMap((p) => [`${p.element} – ${p.gruppe}`]), ...(k.verdeckungen ?? []).map((v) => v.text ?? ''),
  ].filter(Boolean).join('\n');
}

export interface SuchQuellen {
  karten: Karte[];
  seitentexte: Seitentext[];
  glossar: GlossarEintrag[];
  /** Dokument-Titel nach id (für Folientreffer) */
  dokumentTitel: Map<string, string>;
}

export function baueIndex(q: SuchQuellen): MiniSearch<SuchDokument> {
  const ms = new MiniSearch<SuchDokument>({
    idField: 'id',
    fields: ['titel', 'text'],
    storeFields: ['art', 'titel', 'text'],
    processTerm: verarbeiteBegriff,
    searchOptions: {
      prefix: true,
      fuzzy: (term) => (term.length >= FUZZY_AB ? 1 : 0),
      boost: { titel: 2 },
      combineWith: 'AND',
    },
  });
  const docs: SuchDokument[] = [];
  for (const k of q.karten) {
    if (k.status === 'verworfen') continue;
    docs.push({ id: `karte:${k.id}`, art: 'karte', titel: k.typ === 'cloze' ? clozeKlartext(k.vorne) : k.vorne, text: kartenText(k) });
  }
  for (const s of q.seitentexte) {
    if (!s.text.trim()) continue;
    docs.push({ id: `folie:${s.id}`, art: 'folie', titel: `${q.dokumentTitel.get(s.dokumentId) ?? 'Unterlage'}, Folie ${s.seite}`, text: s.text });
  }
  for (const g of q.glossar) docs.push({ id: `glossar:${g.id}`, art: 'glossar', titel: g.deutsch, text: g.fachbegriff });
  ms.addAll(docs);
  return ms;
}

export function suche(ms: MiniSearch<SuchDokument>, anfrage: string, max = 50): Record<TrefferArt, Treffer[]> {
  const erg: Record<TrefferArt, Treffer[]> = { karte: [], folie: [], glossar: [] };
  if (!anfrage.trim()) return erg;
  for (const r of ms.search(anfrage)) {
    const art = r.art as TrefferArt;
    if (erg[art].length >= max) continue;
    erg[art].push({ id: String(r.id).slice(art.length + 1), art, titel: r.titel as string, text: r.text as string, punkte: r.score, begriffe: r.terms });
  }
  return erg;
}

export interface Abschnitt { text: string; treffer: boolean }

/**
 * Textausschnitt um den ersten Treffer, aufgeteilt in markierte und normale Teile.
 * Ein Wort gilt als Treffer, wenn seine gefaltete Form mit einem der gefundenen Begriffe beginnt.
 */
export function ausschnitt(text: string, begriffe: string[], umfeld = 60): Abschnitt[] {
  const teile = text.replace(/\s+/g, ' ').trim().split(/(\s+)/);
  const istTreffer = (w: string) => { const f = verarbeiteBegriff(w); return !!f && begriffe.some((b) => f.startsWith(b) || b.startsWith(f) && f.length >= FUZZY_AB); };
  let erster = teile.findIndex((w) => w.trim() && istTreffer(w));
  if (erster < 0) erster = 0;
  // Fenster um den ersten Treffer
  let start = erster, ende = erster, laenge = teile[erster]?.length ?? 0;
  while (laenge < umfeld * 2 && (start > 0 || ende < teile.length - 1)) {
    if (start > 0 && (laenge < umfeld || ende >= teile.length - 1)) laenge += teile[--start]!.length;
    if (ende < teile.length - 1) laenge += teile[++ende]!.length;
  }
  const erg: Abschnitt[] = [];
  if (start > 0) erg.push({ text: '… ', treffer: false });
  for (let i = start; i <= ende; i++) {
    const w = teile[i]!;
    const t = w.trim() !== '' && istTreffer(w);
    const letzter = erg[erg.length - 1];
    if (letzter && letzter.treffer === t && !t) letzter.text += w;
    else erg.push({ text: w, treffer: t });
  }
  if (ende < teile.length - 1) erg.push({ text: ' …', treffer: false });
  return erg;
}
