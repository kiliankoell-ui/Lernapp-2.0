import daten from '../neuigkeiten.json';

export interface Version {
  version: string;
  /** Tag der Veröffentlichung (JJJJ-MM-TT); null = noch nicht veröffentlicht. */
  datum: string | null;
  punkte: string[];
}

export const VERSIONEN: Version[] = daten.versionen;

/** Veröffentlichte Versionen, neueste zuerst. */
export function veroeffentlicht(versionen: Version[] = VERSIONEN): Version[] {
  return versionen.filter((v): v is Version & { datum: string } => !!v.datum);
}

/** Version dieses Builds = neueste veröffentlichte. */
export function aktuelleVersion(versionen: Version[] = VERSIONEN): Version | undefined {
  return veroeffentlicht(versionen)[0];
}

function vergleiche(a: string, b: string): number {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/**
 * Was soll „Heute“ nach einem Update zeigen? Alle veröffentlichten Versionen, die neuer sind als die zuletzt gesehene.
 * Ohne gesehene Version: nur bei bisheriger Nutzung (sonst ist es der erste Start – da gibt es nichts „Neues“).
 */
export function neuSeit(gesehen: string | undefined, bisherGenutzt: boolean, versionen: Version[] = VERSIONEN): Version[] {
  const liste = veroeffentlicht(versionen);
  if (!liste.length) return [];
  if (!gesehen) return bisherGenutzt ? [liste[0]!] : [];
  return liste.filter((v) => vergleiche(v.version, gesehen) > 0);
}

export function datumText(datum: string): string {
  const [j, m, t] = datum.split('-').map(Number);
  return new Date(j!, m! - 1, t!, 12).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
}
