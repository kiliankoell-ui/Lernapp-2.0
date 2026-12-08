// Ein Lerntag beginnt um 4:00 Uhr lokaler Zeit (abgestimmt mit Kilian).
export const TAGESBEGINN_STUNDE = 4;

export function isoJetzt(jetzt: Date = new Date()): string {
  return jetzt.toISOString();
}

/** Beginn des Lerntags, in dem `zeitpunkt` liegt (lokale Zeit). */
export function lerntagBeginn(zeitpunkt: Date): Date {
  const d = new Date(zeitpunkt);
  if (d.getHours() < TAGESBEGINN_STUNDE) d.setDate(d.getDate() - 1);
  d.setHours(TAGESBEGINN_STUNDE, 0, 0, 0);
  return d;
}

export function naechsterLerntagBeginn(zeitpunkt: Date): Date {
  const d = lerntagBeginn(zeitpunkt);
  d.setDate(d.getDate() + 1);
  return d;
}

/** Schlüssel JJJJ-MM-TT des Lerntags (lokale Zeit). */
export function lerntagSchluessel(zeitpunkt: Date): string {
  const d = lerntagBeginn(zeitpunkt);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function datumKurz(zeitpunkt: Date): string {
  return `${zeitpunkt.getFullYear()}-${String(zeitpunkt.getMonth() + 1).padStart(2, '0')}-${String(zeitpunkt.getDate()).padStart(2, '0')}`;
}
