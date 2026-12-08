import { leseMeta, schreibeMeta, type LernDb } from '../db/db';

export interface SpeicherStatus {
  unterstuetzt: boolean;
  dauerhaft: boolean | null;
  belegtBytes: number | null;
  verfuegbarBytes: number | null;
}

/** Beim ersten Start einmal dauerhaften Speicher anfordern (Safari löscht sonst ggf. bei Platzmangel). */
export async function fordereDauerhaftBeimErstenStart(d: LernDb): Promise<void> {
  if (await leseMeta<boolean>('persistAngefragt', d)) return;
  await schreibeMeta('persistAngefragt', true, d);
  await fordereDauerhaftAn();
}

export async function fordereDauerhaftAn(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function ladeSpeicherStatus(): Promise<SpeicherStatus> {
  const s = navigator.storage;
  if (!s) return { unterstuetzt: false, dauerhaft: null, belegtBytes: null, verfuegbarBytes: null };
  const [dauerhaft, schaetzung] = await Promise.all([
    s.persisted?.().catch(() => null) ?? null,
    s.estimate?.().catch(() => null) ?? null,
  ]);
  return { unterstuetzt: true, dauerhaft, belegtBytes: schaetzung?.usage ?? null, verfuegbarBytes: schaetzung?.quota ?? null };
}

export function groesse(bytes: number | null): string {
  if (bytes === null) return 'unbekannt';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;
}
