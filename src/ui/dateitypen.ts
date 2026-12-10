// accept-Attribute für Datei-Eingaben (Phase 3, M17): Endungen UND MIME-Typen angeben, damit die Dateien in der
// iOS-Dateiauswahl (Dateien-App) und im Windows-Explorer wählbar sind, auch wenn das System den MIME-Typ nicht kennt.
// Kartenpakete mit Bildern (geteilt, M21) kommen als ZIP
export const ACCEPT_KARTENPAKET = '.json,.zip,application/json,text/json,application/zip,application/x-zip-compressed';
export const ACCEPT_PDF = '.pdf,application/pdf,application/x-pdf';
export const ACCEPT_LERNSTAND = '.json,.zip,application/json,text/json,application/zip,application/x-zip-compressed';
export const ACCEPT_LERNGRUPPE = '.json,application/json,text/json';
