import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import { lernkalender, type KalenderTag } from '../../domain/lernkalender';
import { useEinstellungen } from '../hooks';
import { Tabelle } from './Diagramme';

// Lernkalender (2026-12-10): die letzten 26 Wochen als Raster. Farben = geordnete Blau-Rampe der Statistik
// (hell/dunkel je eigene, geprüfte Stufen), leere Tage in der Flächenfarbe. Antippen zeigt den Tag; „Als Tabelle“ für Screenreader.

const Z = 14, A = 3, LINKS = 24, OBEN = 16;
const WOCHENTAGE = ['Mo', '', 'Mi', '', 'Fr', '', ''];
const datum = (t: string) => { const [j, m, d] = t.split('-').map(Number); return new Date(j!, m! - 1, d!, 12).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }); };
const kurz = (t: string) => { const [, m, d] = t.split('-').map(Number); return `${d}.${m}.`; };

function beschreibe(t: KalenderTag): string {
  if (t.stufe === 0) return `${datum(t.tag)}: nicht gelernt`;
  return `${datum(t.tag)}: ${t.minuten} Min., ${t.bewertungen} ${t.bewertungen === 1 ? 'Karte' : 'Karten'}`;
}

export function LernkalenderKarte() {
  const ereignisse = useLiveQuery(() => db.lernereignisse.toArray(), []);
  const { tageszielMin } = useEinstellungen();
  const [aktiv, setAktiv] = useState<KalenderTag | null>(null);
  if (!ereignisse) return null;
  const k = lernkalender(ereignisse, tageszielMin, new Date());
  const breite = LINKS + k.wochen.length * (Z + A);
  const hoehe = OBEN + 7 * (Z + A);
  return (
    <figure className="diagramm lernkalender" data-testid="lernkalender">
      <figcaption>Dein Lernkalender <span className="leise klein">– letzte {k.wochen.length} Wochen</span></figcaption>
      <p className="klein" style={{ margin: '0 0 0.5rem' }} data-testid="lernkalender-summe">
        <strong>{k.lerntage}</strong> Lerntage, davon <strong>{k.zielTage}</strong> mit erreichtem Tagesziel · {Math.round(k.minuten / 60 * 10) / 10} Stunden
      </p>
      <svg viewBox={`0 0 ${breite} ${hoehe}`} role="img" aria-label={`Lernkalender: ${k.lerntage} Lerntage in den letzten ${k.wochen.length} Wochen`}>
        {k.monate.map((m) => <text key={m.spalte} className="achse" x={LINKS + m.spalte * (Z + A)} y={11}>{m.name}</text>)}
        {WOCHENTAGE.map((w, i) => w && <text key={i} className="achse" x={0} y={OBEN + i * (Z + A) + Z - 3}>{w}</text>)}
        {k.wochen.map((woche, w) => woche.map((t, i) => !t.zukunft && (
          <rect key={t.tag} x={LINKS + w * (Z + A)} y={OBEN + i * (Z + A)} width={Z} height={Z} rx={3}
            className={`kal-stufe-${t.stufe}${aktiv?.tag === t.tag ? ' aktiv' : ''}`}
            onClick={() => setAktiv(t)} onMouseEnter={() => setAktiv(t)}>
            <title>{beschreibe(t)}</title>
          </rect>
        )))}
      </svg>
      <div className="kal-fuss">
        <span className="klein leise" role="status" data-testid="lernkalender-tag">{aktiv ? beschreibe(aktiv) : 'Tag antippen für Details'}</span>
        <span className="kal-legende klein leise" aria-hidden="true">
          weniger {[0, 1, 2, 3, 4].map((s) => <i key={s} className={`kal-stufe-${s}`} />)} mehr
        </span>
      </div>
      <p className="klein leise" style={{ margin: '0.25rem 0 0' }}>Dunkler = mehr Lernzeit; ab dem dritten Blau ist das Tagesziel ({tageszielMin} Min.) erreicht.</p>
      <Tabelle kopf={['Woche ab', 'Lerntage', 'Minuten', 'Karten']}
        zeilen={k.wochen.map((w) => [kurz(w[0]!.tag), w.filter((t) => t.stufe > 0).length, w.reduce((s, t) => s + t.minuten, 0), w.reduce((s, t) => s + t.bewertungen, 0)]).reverse()} />
    </figure>
  );
}
