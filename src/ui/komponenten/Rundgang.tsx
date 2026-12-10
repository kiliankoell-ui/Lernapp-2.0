import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, schreibeMeta } from '../../db/db';
import { link, navigiere } from '../../router';
import { ladeBeispiel } from '../dienste/beispiel';

// Geführter Rundgang durch die App (2026-12-10, Kilians Wunsch): ein Hinweisfeld unten über der Navigation, die App
// wechselt bei „Weiter“ selbst die Seite und hebt den jeweils wichtigen Knopf hervor. Nicht blockierend – man kann
// jederzeit selbst tippen. Zustand nur im Arbeitsspeicher (Neuladen beendet den Rundgang).

export interface RundgangSchritt {
  /** Seite, auf die „Weiter“/„Zurück“ wechselt. */
  ziel: string;
  titel: string;
  text: string;
  /** Hervorzuhebendes Element: CSS-Selektor oder `text:<Knopfbeschriftung>` (Anfang des Textes). */
  markiere?: string;
  /** Knopf „Beispiel laden“ anbieten, solange keine Karten da sind. */
  beispiel?: boolean;
}

const nav = (id: string) => `.navigation a[href="${link(id)}"]`;

export const RUNDGANG: RundgangSchritt[] = [
  { ziel: link('heute'), titel: 'Willkommen!', markiere: nav('heute'),
    text: 'In ein paar Minuten siehst du alle Bereiche der App. „Weiter“ wechselt die Seite für dich und markiert, worauf es '
      + 'ankommt. Alles, was du anlegst, bleibt nur auf deinem Gerät.' },
  { ziel: link('bibliothek'), titel: 'Bibliothek: Unterlagen laden', markiere: 'text:PDF importieren', beispiel: true,
    text: '„PDF importieren“ holt deine Schul-PDFs in die App. Dann das PDF antippen → „Karten vorschlagen“: Die App macht aus '
      + 'dem Text Karten-Vorschläge. Kartenpakete (z. B. von der Lerngruppe) kommen über „Kartenpaket importieren“.' },
  { ziel: link('pruefen'), titel: 'Prüfen: du entscheidest', markiere: nav('pruefen'),
    text: 'Vorschläge landen zuerst hier: annehmen, bearbeiten oder verwerfen; „Quelle“ zeigt die Folie dazu. Nur angenommene '
      + 'Karten werden gelernt. Alle Karten einer Station angesehen? „Station komplett annehmen“ spart Tipparbeit.' },
  { ziel: link('heute'), titel: 'Heute: dein Tagesplan', markiere: 'text:Lernen',
    text: 'Dein Start jeden Tag: was fällig ist, neue Karten, Tagesziel und Serie (die Flamme). „Lernen“ startet eine Sitzung, '
      + '„5 Minuten“ eine kurze für zwischendurch.' },
  { ziel: link('heute'), titel: 'Level, Ringe, Aufgaben', markiere: '[data-testid="level-karte"]',
    text: 'Jede Bewertung bringt XP – auch „Nochmal“, ehrlich sein lohnt sich. Die drei Ringe füllen sich mit Lernzeit, Karten und '
      + 'Tagesaufgaben. Antippen der Level-Karte zeigt deine Abzeichen. Keine Ranglisten: du spielst nur gegen dich selbst.' },
  { ziel: link('heute'), titel: 'So lernst du', markiere: 'text:Lernen',
    text: 'Frage lesen, im Kopf antworten, „Aufdecken“, ehrlich bewerten: Nochmal · Schwer · Gut · Leicht. Die App plant, wann '
      + 'die Karte wiederkommt – kurz bevor du sie vergessen würdest. „Stimmt nicht“ schickt eine fehlerhafte Karte zurück nach '
      + '„Prüfen“, „↶ Rückgängig“ nimmt die letzte Bewertung zurück. „Vorlesen“ liest die Karte vor, wenn dein Gerät eine deutsche '
      + 'Stimme hat.' },
  { ziel: link('lernpfad'), titel: 'Lernpfad', markiere: nav('lernpfad'),
    text: 'Deine Themen als Pfad aus Stationen – ein Häkchen heißt: sitzt sicher. „Lernen“ bei einer Station nimmt nur deren '
      + 'Karten dran, z. B. vor einer Unterrichtsstunde. Oben erscheint „Schwächen üben“, sobald dir in einer Probeklausur etwas '
      + 'nicht ganz gelungen ist.' },
  { ziel: link('lernpfad'), titel: 'Suche', markiere: '.lupe',
    text: 'Die Lupe oben rechts gibt es auf jeder Seite. Sie durchsucht Karten, Folientexte und Glossar – auch mit kleinen '
      + 'Tippfehlern und ohne Umlaute („oesophagus“ findet „Ösophagus“).' },
  { ziel: link('mehr'), titel: 'Mehr', markiere: nav('mehr'),
    text: 'Unter „Mehr“ liegen alle weiteren Bereiche. Die wichtigsten zeigen wir dir jetzt der Reihe nach.' },
  { ziel: link('karten'), titel: 'Karten', markiere: 'text:Neue Karte',
    text: 'Alle Karten durchsuchen und bearbeiten. „Neue Karte“ legt eigene an – auch Lückentext, Auswahl, Reihenfolge, '
      + 'Bild-Verdecken und Fälle. Ausgewählte Karten lassen sich als Kartenpaket mit der Lerngruppe teilen.' },
  { ziel: link('glossar'), titel: 'Glossar', markiere: 'text:Eintrag hinzufügen',
    text: 'Fachbegriffe und deutsche Begriffe. Es füllt sich von selbst, wenn du Begriffs-Karten annimmst; eigene Einträge über '
      + '„Eintrag hinzufügen“. „als Karte“ macht aus einem Eintrag eine Lernkarte.' },
  { ziel: link('pruefungen'), titel: 'Prüfungen', markiere: 'text:Neue Prüfung',
    text: 'Trage deine Prüfungstermine ein: Du siehst den Countdown, wie viel Stoff schon sitzt, und bekommst einen Lernplan, '
      + 'der die neuen Karten bis zum Termin verteilt. Termine lassen sich in den Kalender exportieren.' },
  { ziel: link('probeklausur'), titel: 'Probeklausur',
    text: 'Die schriftliche Prüfung mit Zeitlimit üben. Am Ende gibt es Punkte und eine Note; was nicht ganz richtig war, '
      + 'übst du danach unter „Schwächen üben“.' },
  { ziel: link('ausbildung'), titel: 'Ausbildung',
    text: 'Die 8 Kompetenzschwerpunkte der OTA-Ausbildung: wie sicher du in jedem Schwerpunkt schon bist und welche '
      + 'Lernpfade und Unterlagen dazugehören.' },
  { ziel: link('simulation'), titel: 'Mündliche Prüfung',
    text: 'Fallsimulation mit Timer: 2–3 Fälle, frei antworten – gern laut und mit Aufnahme, die nur auf deinem Gerät bleibt. '
      + 'Danach hakst du in Ruhe ab, was du genannt hast. Nur fiktive Fälle, keine Patientendaten.' },
  { ziel: link('praxis'), titel: 'Praktische Prüfung',
    text: 'Ablaufpläne schreiben, 90 Minuten aus dem Kopf üben und mit deinem Muster vergleichen, ausdrucken. Dazu die '
      + 'Fallvorstellung mit 20-Minuten-Timer und Fragen zum Reflexionsgespräch.' },
  { ziel: link('statistik'), titel: 'Statistik',
    text: 'Lernzeit, Prognose für die nächsten Tage, Trefferquote und wie viele Karten schon sicher sitzen.' },
  { ziel: link('erfolge'), titel: 'Erfolge und Lerngruppe', markiere: '[data-testid="lernkalender"]',
    text: 'Abzeichen, Level und dein Lernkalender der letzten 26 Wochen. Darunter die Lerngruppe: ein gemeinsames Wochenziel '
      + 'mit Freundinnen und Freunden – ohne Konto und ohne Rangliste, ihr tauscht nur eine kleine Datei aus.' },
  { ziel: link('einstellungen'), titel: 'Einstellungen und Sicherung', markiere: 'text:Lernstand exportieren',
    text: 'Tagesziel, neue Karten pro Tag, Dunkelmodus, Schriftgröße. Wichtig: „Lernstand exportieren“ sichert alles und bringt '
      + 'es auf ein anderes Gerät – ab und zu machen, die App erinnert dich. „Erinnerung in den Kalender“ legt einen täglichen '
      + 'Lern-Termin an. KI-Hilfe ist freiwillig und standardmäßig aus.' },
  { ziel: link('hilfe'), titel: 'Geschafft!',
    text: 'In der Hilfe steht alles noch einmal zum Nachlesen. Den Rundgang kannst du hier oder in den Einstellungen jederzeit '
      + 'neu starten. Viel Erfolg beim Lernen!' },
];

// ---- Zustand (nur Arbeitsspeicher) ----
let schritt: number | null = null;
const hoerer = new Set<() => void>();
function setze(n: number | null) { schritt = n; for (const h of hoerer) h(); }
function abo(cb: () => void) { hoerer.add(cb); return () => { hoerer.delete(cb); }; }

export function useRundgangSchritt(): number | null {
  return useSyncExternalStore(abo, () => schritt, () => null);
}

export function starteRundgang() {
  void schreibeMeta('ersteSchritte', 'erledigt');
  setze(0);
  navigiere(RUNDGANG[0]!.ziel);
}

function geheZu(n: number) {
  setze(n);
  navigiere(RUNDGANG[n]!.ziel);
}

export function beendeRundgang() { setze(null); }

/** Sucht das hervorzuhebende Element (Selektor oder sichtbarer Knopftext). */
function finde(markiere: string): HTMLElement | null {
  if (!markiere.startsWith('text:')) return document.querySelector<HTMLElement>(markiere);
  const text = markiere.slice(5);
  for (const el of document.querySelectorAll<HTMLElement>('.haupt button, .haupt a')) {
    if (el.offsetParent !== null && (el.textContent ?? '').trim().startsWith(text)) return el;
  }
  return null;
}

function useMarkierung(markiere: string | undefined, n: number) {
  useEffect(() => {
    if (!markiere) return;
    let el: HTMLElement | null = null;
    let versuche = 0;
    const ruhig = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Die Zielseite lädt ihre Daten asynchron: kurz nachsehen, bis das Element da ist.
    const t = window.setInterval(() => {
      versuche++;
      const neu = finde(markiere);
      if (neu && neu !== el) {
        el?.classList.remove('rundgang-markiert');
        el = neu;
        el.classList.add('rundgang-markiert');
        if (!el.closest('.navigation, .kopfleiste')) el.scrollIntoView({ block: 'start', behavior: ruhig ? 'auto' : 'smooth' });
      }
      if (versuche > 20) window.clearInterval(t);
    }, 150);
    return () => { window.clearInterval(t); el?.classList.remove('rundgang-markiert'); };
  }, [markiere, n]);
}

function BeispielAktion() {
  const karten = useLiveQuery(() => db.karten.count(), [], -1);
  const [stand, setStand] = useState<'bereit' | 'laeuft' | 'ok' | string>('bereit');
  if (karten !== 0 && stand !== 'ok') return null;
  if (stand === 'ok') return <p className="leise" style={{ margin: 0 }} role="status">Beispiel geladen – die nächsten Seiten zeigen jetzt echte Inhalte.</p>;
  return (
    <div className="stapel" style={{ gap: '0.4rem' }}>
      <div>
        <button type="button" className="knopf" disabled={stand === 'laeuft'} onClick={() => {
          setStand('laeuft');
          ladeBeispiel().then(() => setStand('ok'), (e: Error) => setStand(e.message));
        }}>{stand === 'laeuft' ? 'Beispiel wird geladen …' : 'Beispiel laden'}</button>
      </div>
      <p className="leise" style={{ margin: 0 }}>Noch keine Karten? Mit dem erfundenen Beispiel zeigt der Rundgang gleich echte Inhalte.</p>
      {stand !== 'bereit' && stand !== 'laeuft' && <p className="hinweis fehler" style={{ margin: 0 }}>Beispiel konnte nicht geladen werden: {stand}</p>}
    </div>
  );
}

/** Hinweisfeld des Rundgangs, unten über der Navigation (Daumenzone). */
export function Rundgang() {
  const n = useRundgangSchritt();
  const titel = useRef<HTMLHeadingElement>(null);
  const s = n === null ? undefined : RUNDGANG[n];
  useMarkierung(s?.markiere, n ?? -1);
  useEffect(() => { if (n !== null) titel.current?.focus({ preventScroll: true }); }, [n]);
  useEffect(() => {
    if (n === null) return;
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') beendeRundgang(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [n]);
  if (n === null || !s) return null;
  const letzter = n === RUNDGANG.length - 1;
  return (
    <section className="rundgang" aria-labelledby="rundgang-titel" data-testid="rundgang">
      <div className="rundgang-kopf">
        <span className="leise">Rundgang · {n + 1} von {RUNDGANG.length}</span>
        <div className="rundgang-balken" aria-hidden="true"><span style={{ width: `${((n + 1) / RUNDGANG.length) * 100}%` }} /></div>
        <button type="button" className="knopf klein" onClick={beendeRundgang}>Beenden</button>
      </div>
      <div className="rundgang-text" tabIndex={0}>
        <h2 id="rundgang-titel" tabIndex={-1} ref={titel}>{s.titel}</h2>
        {s.beispiel && <BeispielAktion />}
        <p>{s.text}</p>
      </div>
      <div className="knopf-reihe">
        {n > 0 && <button type="button" className="knopf" onClick={() => geheZu(n - 1)}>Zurück</button>}
        {letzter
          ? <button type="button" className="knopf primaer" onClick={() => { beendeRundgang(); navigiere(link('heute')); }}>Fertig</button>
          : <button type="button" className="knopf primaer" onClick={() => geheZu(n + 1)}>Weiter</button>}
      </div>
    </section>
  );
}
