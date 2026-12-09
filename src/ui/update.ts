import { useSyncExternalStore } from 'react';

/**
 * Update-Hinweis statt automatischem Neuladen: Eine neue Version der App wartet, bis der Nutzer
 * „Neu laden“ tippt (oder die App ganz schließt). So bricht ein Update nie eine Lernsitzung oder eine
 * laufende Probeklausur (nur im Arbeitsspeicher) ab.
 */
type Aktualisieren = () => Promise<void> | void;

let wartet: Aktualisieren | null = null;
const hoerer = new Set<() => void>();
const melde = () => hoerer.forEach((h) => h());

/** Vom Service-Worker-Registrierer aufgerufen, sobald eine neue Version bereitliegt. */
export function neueVersionBereit(aktualisieren: Aktualisieren): void {
  wartet = aktualisieren;
  melde();
}

/** Nur für Tests: Zustand zurücksetzen. */
export function updateZuruecksetzen(): void {
  wartet = null;
  melde();
}

export function useNeueVersion(): Aktualisieren | null {
  return useSyncExternalStore(
    (h) => { hoerer.add(h); return () => hoerer.delete(h); },
    () => wartet,
  );
}

/**
 * Aktiv nach Updates suchen. Browser prüfen den Service Worker sonst nur beim Neustart der Seite – eine
 * App auf dem Home-Bildschirm (iOS) wird aber meist nur aus dem Hintergrund geholt. Deshalb prüft die App
 * beim Zurückkehren, stündlich und auf Knopfdruck in den Einstellungen.
 */
type Pruefer = () => Promise<void>;
let pruefer: Pruefer | null = null;

export function setzeUpdatePruefer(p: Pruefer | null): void {
  pruefer = p;
}

export type UpdateErgebnis = 'neu' | 'aktuell' | 'offline' | 'nicht-verfuegbar';

/** Sucht nach einer neuen Version; „neu“, wenn danach eine wartet (der Hinweis erscheint dann ebenfalls). */
export async function sucheUpdate(warteMs = 3000): Promise<UpdateErgebnis> {
  if (wartet) return 'neu';
  if (!pruefer) return 'nicht-verfuegbar';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  try {
    await pruefer();
  } catch {
    return 'offline';
  }
  // Eine gefundene Version wird erst installiert (Precache), dann meldet sich onNeedRefresh.
  const ende = Date.now() + warteMs;
  while (!wartet && Date.now() < ende) await new Promise((r) => setTimeout(r, 200));
  return wartet ? 'neu' : 'aktuell';
}
