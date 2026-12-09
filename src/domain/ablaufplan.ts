import type { LernDb } from '../db/db';
import type { Ablaufplan, AblaufplanAbschnitt, Karte, Lernpfad, Simulation } from '../db/typen';
import { gleicherInhalt } from './kartenpaket';
import { normalisiere } from './regelimport';
import { stationFuer } from './regeluebernahme';

// Praktische Prüfung (Phase 3, M20): perioperativer Ablaufplan, Fallvorstellung, Übung „90 Minuten“.
// Alles fiktiv – keine Patientendaten.

export const ABLAUFPLAN_MIN = 90;
export const FALLVORSTELLUNG_MIN = 20;
/** Hinweise beim Vortragen (Minuten nach Start) */
export const FALLVORSTELLUNG_HINWEISE = [15, 19];
export const REFLEXION_MIN = 20;

export const ABLAUFPLAN_ABSCHNITTE: { id: string; titel: string; hilfe: string }[] = [
  { id: 'praeop', titel: 'Präoperativ', hilfe: 'Vorbereitung Saal, Geräte, Instrumentarium, Material, Lagerung, Patientenübernahme' },
  { id: 'intraop', titel: 'Intraoperativ', hilfe: 'Phasen des Eingriffs mit Instrumentenreihenfolge, Zählkontrolle, Besonderheiten' },
  { id: 'postop', titel: 'Postoperativ', hilfe: 'Präparate, Dokumentation, Entsorgung, Aufbereitung' },
  { id: 'hygiene', titel: 'Hygiene', hilfe: 'Asepsis, Schutzmaßnahmen, Flächen und Instrumente' },
  { id: 'risiken', titel: 'Risiken und Gegenmaßnahmen', hilfe: 'Was kann passieren – was tust du dann?' },
];

export const FALLVORSTELLUNG_ABSCHNITTE: { id: string; titel: string; hilfe: string }[] = [
  { id: 'patient', titel: 'Patient (fiktiv)', hilfe: 'Nur erfundene, allgemeine Angaben' },
  { id: 'eingriff', titel: 'Eingriff', hilfe: '' },
  { id: 'indikation', titel: 'Indikation', hilfe: '' },
  { id: 'lagerung', titel: 'Lagerung', hilfe: '' },
  { id: 'besonderheiten', titel: 'Besonderheiten', hilfe: '' },
  { id: 'rolle', titel: 'Eigene Rolle', hilfe: '' },
  { id: 'hygiene', titel: 'Hygiene', hilfe: '' },
  { id: 'risiken', titel: 'Risiken', hilfe: '' },
];

export const abschnittsVorlage = (art: Ablaufplan['art']) => (art === 'fallvorstellung' ? FALLVORSTELLUNG_ABSCHNITTE : ABLAUFPLAN_ABSCHNITTE);
export const abschnittsHilfe = (art: Ablaufplan['art'], id: string) => abschnittsVorlage(art).find((a) => a.id === id)?.hilfe ?? '';

/** Neuer leerer Plan nach Vorlage */
export function neuerAblaufplan(art: Ablaufplan['art'], jetzt: Date, id: string = crypto.randomUUID()): Ablaufplan {
  return {
    id, art, titel: art === 'fallvorstellung' ? 'Fallvorstellung' : 'Ablaufplan', eingriff: '', muster: false,
    abschnitte: abschnittsVorlage(art).map((a) => ({ id: a.id, titel: a.titel, zeilen: [] })), geaendertAm: jetzt.toISOString(),
  };
}

/** Leere Übungsvorlage mit denselben Abschnitten wie das Muster */
export function leereVorlage(muster: Ablaufplan): AblaufplanAbschnitt[] {
  return muster.abschnitte.map((a) => ({ id: a.id, titel: a.titel, zeilen: [] }));
}

/** Zeile innerhalb eines Abschnitts verschieben (Ziehen oder Pfeile); rein, gibt einen neuen Plan zurück */
export function verschiebeZeile(plan: Ablaufplan, abschnittId: string, von: number, nach: number): Ablaufplan {
  return {
    ...plan,
    abschnitte: plan.abschnitte.map((a) => {
      if (a.id !== abschnittId || von === nach || von < 0 || von >= a.zeilen.length) return a;
      const z = [...a.zeilen];
      const [x] = z.splice(von, 1);
      z.splice(Math.max(0, Math.min(nach, z.length)), 0, x!);
      return { ...a, zeilen: z };
    }),
  };
}

/** Zeilen-Vergleich: normalisiert (Groß-/Kleinschreibung, Satzzeichen, Umlaut-Schreibweise) */
export function zeilenSchluessel(t: string): string {
  return normalisiere(t.replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue').replace(/ß/g, 'ss'));
}

export interface AbschnittsVergleich { abschnitt: string; fehlend: string[]; ueberzaehlig: string[]; treffer: number; muster: number }

/** Vergleich der Übung mit dem Muster je Abschnitt: fehlende und überzählige Zeilen */
export function vergleicheMitMuster(muster: Ablaufplan, versuch: AblaufplanAbschnitt[]): { vergleich: AbschnittsVergleich[]; anteil: number } {
  const vergleich = muster.abschnitte.map((m) => {
    const eigene = (versuch.find((v) => v.id === m.id)?.zeilen ?? []).map((z) => z.text).filter((t) => zeilenSchluessel(t));
    const offen = new Map<string, number>();
    for (const t of eigene) offen.set(zeilenSchluessel(t), (offen.get(zeilenSchluessel(t)) ?? 0) + 1);
    const fehlend: string[] = [];
    let treffer = 0;
    for (const z of m.zeilen) {
      const k = zeilenSchluessel(z.text);
      if (!k) continue;
      const n = offen.get(k) ?? 0;
      if (n > 0) { treffer++; offen.set(k, n - 1); } else fehlend.push(z.text);
    }
    const ueberzaehlig: string[] = [];
    for (const t of eigene) {
      const k = zeilenSchluessel(t), n = offen.get(k) ?? 0;
      if (n > 0) { ueberzaehlig.push(t); offen.set(k, n - 1); }
    }
    return { abschnitt: m.titel, fehlend, ueberzaehlig, treffer, muster: m.zeilen.filter((z) => zeilenSchluessel(z.text)).length };
  });
  const g = vergleich.reduce((s, v) => s + v.muster, 0);
  return { vergleich, anteil: g ? vergleich.reduce((s, v) => s + v.treffer, 0) / g : 0 };
}

export const PRAKTISCH_LERNPFAD = { id: 'praktische-pruefung', titel: 'Praktische Prüfung' };

/**
 * „Reihenfolge üben“: je Abschnitt mit ≥ 2 Zeilen eine reihenfolge-Karte in die Prüf-Warteschlange
 * (Lernpfad „Praktische Prüfung“, Station = Titel des Plans). Stabile IDs: erneutes Erzeugen legt nichts doppelt an,
 * geänderte Abschnitte werden aktualisiert und wieder vorgeschlagen (außer von Hand bearbeitete Karten).
 */
export async function erzeugeReihenfolgeKarten(d: LernDb, plan: Ablaufplan, jetzt: Date): Promise<{ neu: number; aktualisiert: number; unveraendert: number }> {
  const bericht = { neu: 0, aktualisiert: 0, unveraendert: 0 };
  const zeit = jetzt.toISOString();
  await d.transaction('rw', d.karten, d.lernpfade, async () => {
    const lernpfad: Lernpfad = (await d.lernpfade.get(PRAKTISCH_LERNPFAD.id))
      ?? { ...PRAKTISCH_LERNPFAD, schwerpunkte: [], stationen: [] };
    const station = stationFuer(lernpfad, plan.titel || 'Ablaufplan');
    for (const a of plan.abschnitte) {
      const elemente = a.zeilen.map((z) => z.text.trim()).filter(Boolean);
      if (elemente.length < 2) continue;
      const id = `ablauf/${plan.id}/${a.id}`;
      const inhalt: Partial<Karte> = {
        lernpfadId: lernpfad.id, stationId: station.id, typ: 'reihenfolge',
        vorne: `In welcher Reihenfolge? ${a.titel}${plan.eingriff ? ` – ${plan.eingriff}` : ''}`, elemente,
        quelle: { dokumentDateiname: '', seiten: [] },
      };
      const alt = await d.karten.get(id);
      if (alt && (alt.bearbeitet || gleicherInhalt(alt, inhalt))) { bericht.unveraendert++; continue; }
      await d.karten.put({ ...(alt ?? {}), ...(inhalt as Karte), id, herkunft: 'hand', status: 'vorgeschlagen', geaendertAm: zeit });
      if (alt) bericht.aktualisiert++; else bericht.neu++;
    }
    lernpfad.geaendertAm = zeit;
    await d.lernpfade.put(lernpfad);
  });
  return bericht;
}

export async function speichereAblaufplan(d: LernDb, plan: Ablaufplan, jetzt: Date): Promise<Ablaufplan> {
  const neu: Ablaufplan = {
    ...plan, titel: plan.titel.trim() || (plan.art === 'fallvorstellung' ? 'Fallvorstellung' : 'Ablaufplan'), eingriff: plan.eingriff.trim(),
    abschnitte: plan.abschnitte.map((a) => ({ ...a, zeilen: a.zeilen.map((z) => ({ ...z, text: z.text.trim() })).filter((z) => z.text) })),
    geaendertAm: jetzt.toISOString(),
  };
  await d.ablaufplaene.put(neu);
  return neu;
}

/** Löschen = Markierung (übersteht den Abgleich wie bei Prüfungsterminen) */
export async function loescheAblaufplan(d: LernDb, id: string, jetzt: Date): Promise<void> {
  await d.ablaufplaene.update(id, { geloescht: true, geaendertAm: jetzt.toISOString() });
}

/** Wie oft wurde der Ablaufplan (90 Minuten) geübt? */
export const ablaufplanGeuebt = (simulationen: Pick<Simulation, 'art'>[]) => simulationen.filter((s) => s.art === 'ablaufplan').length;
