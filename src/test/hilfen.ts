import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LernDb } from '../db/db';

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
