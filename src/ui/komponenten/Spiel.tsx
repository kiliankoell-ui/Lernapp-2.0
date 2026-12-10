import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { berechneErfolge, neuErreicht, type Abzeichen, type Aufgabe, type Erfolge, XP } from '../../domain/erfolge';
import { link } from '../../router';
import { useFsrsZustaende } from '../daten';
import { useEinstellungen } from '../hooks';

// Spielerische Elemente (2026-12-10): Level mit XP, Aktivitätsringe wie bei der Apple Watch, Tagesaufgaben, Abzeichen.
// Alle Werte stehen zusätzlich als Text da (Screenreader, Kontrast); Grafik ist Beiwerk.

/** Ziel für den Ring „Karten“ (Bewertungen am Tag). */
export const KARTEN_ZIEL = 20;

export function useErfolge(): Erfolge | undefined {
  const einstellungen = useEinstellungen();
  const zustaende = useFsrsZustaende();
  const daten = useLiveQuery(async () => ({
    ereignisse: await db.lernereignisse.toArray(),
    karten: await db.karten.toArray(),
    lernpfade: await db.lernpfade.toArray(),
    probeklausuren: await db.probeklausuren.toArray(),
    simulationen: await db.simulationen.toArray(),
  }), []);
  if (!daten || !zustaende) return undefined;
  return berechneErfolge({ ...daten, zustaende, tageszielMin: einstellungen.tageszielMin, jetzt: new Date() });
}

const zahl = (n: number) => n.toLocaleString('de-DE');

/** Level-Karte: Level, Titel, Fortschritt zum nächsten Level und XP von heute. */
export function LevelKarte({ e, kompakt = false }: { e: Erfolge; kompakt?: boolean }) {
  const s = e.stand;
  const inhalt = (
    <>
      <div className="level-zeile">
        <div className="level-plakette" aria-hidden="true"><span>{s.level}</span></div>
        <div style={{ minWidth: 0 }}>
          <div className="level-oben">Level {s.level}</div>
          <div className="level-titel">{s.titel}</div>
        </div>
        <div className="level-heute" data-testid="xp-heute"><strong>+{zahl(e.heute.xp)}</strong><span>XP heute</span></div>
      </div>
      <div className="level-balken" role="progressbar" aria-label={`Fortschritt bis Level ${s.level + 1}`}
           aria-valuemin={0} aria-valuemax={s.bisNaechstes} aria-valuenow={s.imLevel}>
        <span style={{ width: `${Math.max(3, s.anteil * 100)}%` }} />
      </div>
      <div className="level-unten">
        <span>{zahl(e.xp)} XP gesamt</span>
        <span>noch {zahl(s.bisNaechstes - s.imLevel)} XP bis Level {s.level + 1}</span>
      </div>
    </>
  );
  return kompakt
    ? <a className="level-karte" href={link('erfolge')} data-testid="level-karte">{inhalt}</a>
    : <section className="level-karte" data-testid="level-karte" aria-label={`Level ${s.level}, ${s.titel}`}>{inhalt}</section>;
}

function RingKreis({ r, anteil, klasse }: { r: number; anteil: number; klasse: string }) {
  const umfang = 2 * Math.PI * r;
  return (
    <>
      <circle className={`aring-hg ${klasse}`} cx="60" cy="60" r={r} />
      <circle className={`aring ${klasse}`} cx="60" cy="60" r={r} strokeDasharray={umfang}
              strokeDashoffset={umfang * (1 - Math.min(1, anteil))} transform="rotate(-90 60 60)" />
    </>
  );
}

/** Drei Ringe: Lernzeit (Tagesziel), Karten (Bewertungen), Aufgaben. */
export function AktivitaetsRinge({ e }: { e: Erfolge }) {
  const h = e.heute;
  const erledigt = h.aufgaben.filter((a) => a.erledigt).length;
  const werte = [
    { klasse: 'r-zeit', titel: 'Lernzeit', text: `${h.minuten}/${h.zielMin} Min.`, anteil: h.zielMin ? h.minuten / h.zielMin : 1 },
    { klasse: 'r-karten', titel: 'Karten', text: `${h.bewertungen}/${KARTEN_ZIEL}`, anteil: h.bewertungen / KARTEN_ZIEL },
    { klasse: 'r-aufgaben', titel: 'Aufgaben', text: `${erledigt}/${h.aufgaben.length}`, anteil: h.aufgaben.length ? erledigt / h.aufgaben.length : 0 },
  ];
  return (
    <section className="flaeche ringe-karte" aria-labelledby="ringe-titel" data-testid="ringe">
      <h2 id="ringe-titel" className="karten-titel">Deine Ringe</h2>
      <div className="ringe-zeile">
        <svg className="aktivitaet" viewBox="0 0 120 120" aria-hidden="true">
          <RingKreis r={52} anteil={werte[0]!.anteil} klasse="r-zeit" />
          <RingKreis r={39} anteil={werte[1]!.anteil} klasse="r-karten" />
          <RingKreis r={26} anteil={werte[2]!.anteil} klasse="r-aufgaben" />
        </svg>
        <dl className="ringe-legende">
          {werte.map((w) => (
            <div key={w.klasse} className={w.klasse}>
              <dt>{w.titel}</dt>
              <dd>{w.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function AufgabeZeile({ a }: { a: Aufgabe }) {
  return (
    <li className={'aufgabe' + (a.erledigt ? ' erledigt' : '')}>
      <span className="aufgabe-symbol" aria-hidden="true">{a.symbol}</span>
      <div className="aufgabe-mitte">
        <div className="aufgabe-text">{a.text}</div>
        {a.ziel > 1 && <div className="balken klein-balken" aria-hidden="true"><span style={{ width: `${(a.wert / a.ziel) * 100}%` }} /></div>}
      </div>
      <span className="aufgabe-stand">
        {a.erledigt
          ? <span className="haken" aria-label="erledigt">✓</span>
          : <span>{a.ziel > 1 ? `${a.wert}/${a.ziel}` : 'offen'}</span>}
      </span>
    </li>
  );
}

export function Tagesaufgaben({ e }: { e: Erfolge }) {
  const alle = e.heute.aufgaben.every((a) => a.erledigt);
  return (
    <section className="flaeche" aria-labelledby="aufgaben-titel" data-testid="tagesaufgaben">
      <div className="karten-kopf">
        <h2 id="aufgaben-titel" className="karten-titel">Tagesaufgaben</h2>
        <span className="leise klein">+{XP.aufgabe} XP je Aufgabe</span>
      </div>
      <ul className="aufgaben-liste">{e.heute.aufgaben.map((a) => <AufgabeZeile key={a.id} a={a} />)}</ul>
      <p className={'klein ' + (alle ? 'erfolg' : 'leise')} style={{ margin: '0.5rem 0 0' }}>
        {alle ? `Alle Aufgaben geschafft – +${XP.alleAufgaben} XP Bonus!` : `Alle drei geschafft: +${XP.alleAufgaben} XP Bonus. Morgen gibt es neue.`}
      </p>
    </section>
  );
}

export function AbzeichenKachel({ a }: { a: Abzeichen }) {
  return (
    <li className={'abzeichen' + (a.erreicht ? ' erreicht' : '') + (a.meilenstein ? ' meilenstein' : '')} data-testid="abzeichen">
      <span className="abzeichen-medaille" aria-hidden="true">{a.symbol}</span>
      <strong>{a.titel}</strong>
      {a.meilenstein && <span className="klein meilenstein-marke">Meilenstein</span>}
      <span className="leise klein">{a.text}</span>
      {a.erreicht
        ? <span className="marke geschafft">geschafft</span>
        : <span className="klein leise">{a.ziel > 1 ? `${zahl(a.wert)} / ${zahl(a.ziel)}` : 'noch offen'}</span>}
    </li>
  );
}

const datum = (t: string) => { const [j, m, d] = t.split('-').map(Number); return new Date(j!, m! - 1, d!, 12).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }); };

/** Ein großer Moment: Meilenstein-Abzeichen mit Rückblick auf den ganzen Lernweg. */
export function MeilensteinKarte({ meilensteine, e }: { meilensteine: Abzeichen[]; e: Erfolge }) {
  const g = e.gesamt;
  const stunden = g.minuten >= 120 ? `${zahl(Math.round(g.minuten / 60))} Stunden` : `${zahl(g.minuten)} Minuten`;
  return (
    <div className="meilenstein-karte" data-testid="meilenstein" role="status">
      <div className="meilenstein-symbole" aria-hidden="true">{meilensteine.map((a) => a.symbol).join(' ')}</div>
      <p className="meilenstein-kopf">Meilenstein erreicht!</p>
      <p className="meilenstein-titel"><strong>{meilensteine.map((a) => a.titel).join(' · ')}</strong></p>
      <p className="klein" style={{ margin: 0 }}>{meilensteine[0]!.text}</p>
      <ul className="meilenstein-rueckblick" data-testid="meilenstein-rueckblick">
        {g.ersterTag && <li>Dabei seit dem <strong>{datum(g.ersterTag)}</strong></li>}
        <li><strong>{zahl(g.lerntage)}</strong> {g.lerntage === 1 ? 'Lerntag' : 'Lerntage'}</li>
        <li><strong>{zahl(g.bewertungen)}</strong> Karten bewertet</li>
        <li><strong>{stunden}</strong> gelernt</li>
        <li><strong>{zahl(g.sicher)}</strong> Karten sicher</li>
      </ul>
      <p className="klein" style={{ margin: 0 }}>Das ist dein Weg – Schritt für Schritt. Weiter so!</p>
    </div>
  );
}

/** Am Ende einer Lernsitzung: gesammelte XP, Fortschritt im Level, Level-Aufstieg und neue Abzeichen. */
export function SitzungsErfolge({ vorher, nachher }: { vorher: Erfolge; nachher: Erfolge }) {
  const neu = neuErreicht(vorher, nachher);
  const s = nachher.stand;
  const meilensteine = neu.abzeichen.filter((a) => a.meilenstein);
  return (
    <div className="sitzung-erfolge stapel" data-testid="sitzung-erfolge">
      {meilensteine.length > 0 && <MeilensteinKarte meilensteine={meilensteine} e={nachher} />}
      <p className="xp-gewonnen"><strong>+{zahl(Math.max(0, neu.xp))} XP</strong> gesammelt</p>
      {neu.levelAuf && (
        <p className="level-auf" data-testid="level-auf"><span aria-hidden="true">⭐ </span>Level {s.level} erreicht: <strong>{s.titel}</strong></p>
      )}
      <div className="level-mini">
        <span>Level {s.level}</span>
        <div className="level-balken" role="progressbar" aria-label={`Fortschritt bis Level ${s.level + 1}`}
             aria-valuemin={0} aria-valuemax={s.bisNaechstes} aria-valuenow={s.imLevel}>
          <span style={{ width: `${Math.max(3, s.anteil * 100)}%` }} />
        </div>
        <span>{s.level + 1}</span>
      </div>
      {neu.abzeichen.length > 0 && (
        <div className="neue-abzeichen" data-testid="neue-abzeichen">
          <p><strong>{neu.abzeichen.length === 1 ? 'Neues Abzeichen' : `${neu.abzeichen.length} neue Abzeichen`}</strong></p>
          <ul>
            {neu.abzeichen.map((a) => (
              <li key={a.id}><span className="abzeichen-medaille klein" aria-hidden="true">{a.symbol}</span><span>{a.titel}</span></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
