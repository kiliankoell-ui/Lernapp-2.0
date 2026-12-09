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
