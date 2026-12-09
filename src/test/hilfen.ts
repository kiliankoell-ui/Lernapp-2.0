import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LernDb } from '../db/db';
import type { SeitenInhalt } from '../domain/regelimport';

export function beispielPaketText(): string {
  return readFileSync(resolve(__dirname, '../../testdaten/beispiel.kartenpaket.json'), 'utf8');
}

export function beispielPaket(): Record<string, any> {
  return JSON.parse(beispielPaketText());
}

export async function frischeDb(): Promise<LernDb> {
  const d = new LernDb('test-' + crypto.randomUUID());
  await d.open();
  return d;
}

/** Seiten wie aus dem Test-PDF ausgelesen (Zeilen der Folie plus große Seitenzahl). */
export function testFolien(): SeitenInhalt[] {
  const { seiten } = JSON.parse(readFileSync(resolve(__dirname, '../../testdaten/beispiel-folien.json'), 'utf8')) as { seiten: string[][] };
  return seiten.map((zeilen, i) => ({ seite: i + 1, zeilen: [...zeilen, String(i + 1)] }));
}

/** Phase 3: erfundene Folienstruktur (testdaten/folien-struktur.json) für Regressionstests des Regel-Imports. */
export function strukturFolien(): SeitenInhalt[] {
  const { seiten } = JSON.parse(readFileSync(resolve(__dirname, '../../testdaten/folien-struktur.json'), 'utf8')) as { seiten: string[][] };
  return seiten.map((zeilen, i) => ({ seite: i + 1, zeilen }));
}
