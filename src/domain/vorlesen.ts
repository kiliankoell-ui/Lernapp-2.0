import type { Karte } from '../db/typen';
import { zerlegeCloze } from './cloze';

// Vorlesen (2026-12-11, nachts): Text, den die Sprachausgabe für eine Abfrage spricht. Vor dem Aufdecken nur die Frage
// (Lücke als „Lücke“), danach Frage und Antwort. Nur Text, keine Formatierung; Bild-Verdecken liest die Frage.

type Abfrageteil = { luecke?: number; leitfrage?: number };

const ohneMarkup = (t: string) => t.replace(/\s+/g, ' ').trim();

export function vorleseText(karte: Karte, abfrage: Abfrageteil, aufgedeckt: boolean): string {
  const teile: string[] = [];
  switch (karte.typ) {
    case 'cloze': {
      const zerlegt = zerlegeCloze(karte.vorne, abfrage.luecke ?? 1);
      teile.push(zerlegt.map((t) => (t.art === 'text' ? t.text : aufgedeckt ? t.antwort : 'Lücke')).join(''));
      break;
    }
    case 'mc':
      teile.push(karte.vorne);
      (karte.optionen ?? []).forEach((o, i) => teile.push(`${String.fromCharCode(65 + i)}: ${o}.`));
      if (aufgedeckt) teile.push(`Richtig: ${(karte.richtig ?? []).map((i) => karte.optionen?.[i] ?? '').filter(Boolean).join(', ')}.`);
      break;
    case 'reihenfolge':
      teile.push(karte.vorne);
      if (aufgedeckt) teile.push(`Reihenfolge: ${(karte.elemente ?? []).map((e, i) => `${i + 1}. ${e}`).join('. ')}.`);
      break;
    case 'zuordnung':
      teile.push(karte.vorne);
      if (aufgedeckt) teile.push((karte.paare ?? []).map((p) => `${p.element}: ${p.gruppe}`).join('. ') + '.');
      break;
    case 'fall': {
      const i = (abfrage.leitfrage ?? 1) - 1;
      teile.push(karte.vorne, karte.leitfragen?.[i] ?? '');
      if (aufgedeckt) teile.push(`Erwartet: ${(karte.erwartung?.[i] ?? []).join('. ')}.`);
      break;
    }
    default:
      teile.push(karte.vorne);
      if (aufgedeckt && karte.hinten) teile.push(`Antwort: ${karte.hinten}`);
  }
  return ohneMarkup(teile.filter(Boolean).join(' '));
}

export interface StimmeInfo { lang: string; localService: boolean; default?: boolean; name: string }

/**
 * Deutsche Stimme, die auf dem Gerät liegt (localService). Netzstimmen (z. B. „Google Deutsch“ in Chrome) schicken den
 * Text an einen Server – das verbietet die Regel „rein lokal“. Ohne lokale deutsche Stimme gibt es kein Vorlesen.
 */
export function waehleStimme<T extends StimmeInfo>(stimmen: T[]): T | null {
  const deutsch = stimmen.filter((s) => s.localService && /^de([-_]|$)/i.test(s.lang));
  return deutsch.find((s) => /^de[-_]DE$/i.test(s.lang) && s.default) ?? deutsch.find((s) => /^de[-_]DE$/i.test(s.lang)) ?? deutsch[0] ?? null;
}
