// Timer (Phase 3, M17): rechnen immer ab Start-/Endzeit, nie mit gezählten Ticks. iOS pausiert Hintergrund-Apps
// und drosselt setInterval – mit Zeitstempeln stimmt die Anzeige trotzdem, sobald die App wieder sichtbar ist.

/** Restzeit bis `endeMs` (nie negativ) */
export function restMs(endeMs: number, jetztMs: number): number {
  return Math.max(0, endeMs - jetztMs);
}

/** Vergangene Zeit seit `startMs` (nie negativ) */
export function vergangenMs(startMs: number, jetztMs: number): number {
  return Math.max(0, jetztMs - startMs);
}

/** „m:ss“ bzw. „h:mm:ss“; Restzeiten werden aufgerundet (0:01 bis zur letzten Sekunde) */
export function uhrText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(r).padStart(2, '0');
}
