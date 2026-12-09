import { useEffect, useState } from 'react';

/**
 * Aktuelle Zeit in ms, aktualisiert jede Sekunde und sofort, wenn die App wieder sichtbar wird
 * (iOS pausiert Timer im Hintergrund). Timer rechnen damit ab ihrer Startzeit (siehe domain/timer.ts).
 */
export function useJetzt(aktiv = true, intervallMs = 1000): number {
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => {
    if (!aktiv) return;
    const neu = () => setJetzt(Date.now());
    const t = setInterval(neu, intervallMs);
    document.addEventListener('visibilitychange', neu);
    window.addEventListener('pageshow', neu);
    window.addEventListener('focus', neu);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', neu);
      window.removeEventListener('pageshow', neu);
      window.removeEventListener('focus', neu);
    };
  }, [aktiv, intervallMs]);
  return jetzt;
}

type WakeLockSentinelArt = { release: () => Promise<void>; released?: boolean };

/**
 * Bildschirm bleibt an, solange `aktiv` (Probeklausur, Prüfungssimulation). Ohne Wake-Lock-API passiert nichts.
 * Das Betriebssystem gibt die Sperre frei, wenn die App in den Hintergrund geht – beim Zurückkehren neu anfordern.
 */
export function useBildschirmAn(aktiv: boolean): void {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelArt> } }).wakeLock;
    if (!aktiv || !wl) return;
    let sperre: WakeLockSentinelArt | null = null;
    let vorbei = false;
    const anfordern = () => {
      if (document.visibilityState !== 'visible' || (sperre && !sperre.released)) return;
      wl.request('screen').then((s) => { if (vorbei) void s.release(); else sperre = s; }).catch(() => { /* z. B. Energiesparmodus */ });
    };
    anfordern();
    document.addEventListener('visibilitychange', anfordern);
    return () => {
      vorbei = true;
      document.removeEventListener('visibilitychange', anfordern);
      if (sperre) void sperre.release().catch(() => {});
    };
  }, [aktiv]);
}
