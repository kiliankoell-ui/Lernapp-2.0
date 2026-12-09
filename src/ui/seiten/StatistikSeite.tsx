import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { bestand, BESTAND_STUFEN, BESTAND_TITEL, klausurVerlauf, lernzeitProTag, prognose, trefferquoten } from '../../domain/statistik';
import { useFsrsZustaende } from '../daten';
import { useEinstellungen } from '../hooks';
import { AnteilsBalken, BalkenDiagramm, LinienDiagramm, StapelBalken, Tabelle } from '../komponenten/Diagramme';

const tagLang = (t: string) => { const [j, m, d] = t.split('-').map(Number); return new Date(j!, m! - 1, d!, 12).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }); };
const tagKurz = (t: string) => { const [, m, d] = t.split('-'); return `${Number(d)}.${Number(m)}.`; };

// Statistik (M13): Lernzeit, Prognose, Trefferquote, Bestand, Probeklausur-Verlauf.
export function StatistikSeite() {
  const karten = useLiveQuery(() => db.karten.toArray(), []);
  const lernpfade = useLiveQuery(() => db.lernpfade.toArray(), []);
  const ereignisse = useLiveQuery(() => db.lernereignisse.toArray(), []);
  const klausuren = useLiveQuery(() => db.probeklausuren.toArray(), []);
  const zustaende = useFsrsZustaende();
  const e = useEinstellungen();
  if (!karten || !lernpfade || !ereignisse || !klausuren || !zustaende) return <section><h1>Statistik</h1></section>;
  const jetzt = new Date();
  const zeit = lernzeitProTag(ereignisse, jetzt);
  const prog = prognose(karten, zustaende, jetzt);
  const treffer = trefferquoten(karten, lernpfade, ereignisse);
  const best = bestand(karten, lernpfade, zustaende, jetzt);
  const verlauf = klausurVerlauf(klausuren);
  const gesamtMin = zeit.reduce((s, x) => s + x.wert, 0);

  return (
    <section className="stapel statistik">
      <h1>Statistik</h1>

      <BalkenDiagramm testid="diagramm-lernzeit" titel={`Lernzeit pro Tag, letzte 30 Tage (gesamt ${Math.round(gesamtMin)} Min.)`} einheit="Min."
        daten={zeit.map((z) => ({ label: tagLang(z.tag), kurz: tagKurz(z.tag), wert: z.wert }))} ziel={e.tageszielMin}
        zielText={`Tagesziel ${e.tageszielMin} Min.`} labelJede={7} />
      <Tabelle kopf={['Tag', 'Minuten']} zeilen={zeit.map((z) => [tagLang(z.tag), z.wert])} />

      <BalkenDiagramm testid="diagramm-prognose" titel="Fällige Abfragen, nächste 14 Tage" einheit="Abfragen"
        daten={prog.map((z, i) => ({ label: i === 0 ? `Heute (${tagLang(z.tag)})` : tagLang(z.tag), kurz: i === 0 ? 'heute' : tagKurz(z.tag), wert: z.wert }))} labelJede={2} />
      <Tabelle kopf={['Tag', 'fällig']} zeilen={prog.map((z) => [tagLang(z.tag), z.wert])} />

      {treffer.length > 0
        ? <AnteilsBalken testid="diagramm-treffer" titel="Trefferquote je Station (Gut/Leicht bei Wiederholungen)"
            zeilen={treffer.map((t) => ({ label: t.titel, anteil: t.quote, info: `${t.treffer} von ${t.wiederholungen} Wiederholungen` }))} />
        : <p className="leise">Trefferquote: noch keine Wiederholungen.</p>}

      {best.length > 0 && (
        <>
          <StapelBalken testid="diagramm-bestand" titel="Kartenbestand je Lernpfad (Abfragen angenommener Karten)"
            stufen={BESTAND_STUFEN.map((s) => ({ id: s, titel: BESTAND_TITEL[s] }))}
            zeilen={best.map((b) => ({ label: b.titel, werte: BESTAND_STUFEN.map((s) => b.zahlen[s]) }))} />
          <Tabelle kopf={['Lernpfad', ...BESTAND_STUFEN.map((s) => BESTAND_TITEL[s])]} zeilen={best.map((b) => [b.titel, ...BESTAND_STUFEN.map((s) => b.zahlen[s])])} />
        </>
      )}

      {verlauf.length > 0
        ? (
          <>
            <LinienDiagramm testid="diagramm-klausuren" titel="Probeklausuren: Prozent je Versuch"
              punkte={verlauf.map((v, i) => ({ label: `${i + 1}. ${v.titel}`, kurz: `${i + 1}.`, wert: v.prozent, info: `Note ${v.note}, ${new Date(v.datum).toLocaleDateString('de-DE')}` }))} />
            <Tabelle kopf={['Versuch', 'Prozent', 'Note']} zeilen={verlauf.map((v, i) => [`${i + 1}. ${v.titel} (${new Date(v.datum).toLocaleDateString('de-DE')})`, v.prozent, v.note])} />
          </>
        )
        : <p className="leise">Probeklausuren: noch kein Versuch.</p>}
    </section>
  );
}
