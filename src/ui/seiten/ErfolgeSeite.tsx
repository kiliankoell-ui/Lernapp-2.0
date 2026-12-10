import { XP, xpAbLevel } from '../../domain/erfolge';
import { LerngruppeBereich } from '../komponenten/Lerngruppe';
import { LernkalenderKarte } from '../komponenten/Lernkalender';
import { AbzeichenKachel, AktivitaetsRinge, LevelKarte, Tagesaufgaben, useErfolge } from '../komponenten/Spiel';

// Erfolge (2026-12-10): Level, Ringe, Tagesaufgaben, Abzeichen-Sammlung und wie man XP bekommt.
export function ErfolgeSeite() {
  const e = useErfolge();
  if (!e) return <section><h1>Erfolge</h1></section>;
  const erreicht = e.abzeichen.filter((a) => a.erreicht).length;
  const sortiert = [...e.abzeichen].sort((a, b) => Number(b.erreicht) - Number(a.erreicht) || b.wert / b.ziel - a.wert / a.ziel);
  return (
    <section className="stapel">
      <h1>Erfolge</h1>
      <LevelKarte e={e} />
      <AktivitaetsRinge e={e} />
      <Tagesaufgaben e={e} />
      <LernkalenderKarte />
      <LerngruppeBereich />

      <div className="karten-kopf" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ margin: 0 }}>Abzeichen</h2>
        <span className="leise" data-testid="abzeichen-zahl">{erreicht} von {e.abzeichen.length}</span>
      </div>
      <ul className="abzeichen-raster">{sortiert.map((a) => <AbzeichenKachel key={a.id} a={a} />)}</ul>

      <details className="flaeche">
        <summary><strong>So sammelst du XP</strong></summary>
        <ul className="xp-regeln">
          <li>Jede bewertete Karte: <strong>{XP.bewertung} XP</strong>, mit Gut oder Leicht <strong>+{XP.richtig}</strong></li>
          <li>Eine Karte zum ersten Mal gelernt: <strong>+{XP.neu} XP</strong></li>
          <li>Tagesziel erreicht: <strong>+{XP.tagesziel} XP</strong></li>
          <li>Jede Tagesaufgabe: <strong>+{XP.aufgabe} XP</strong>, alle drei: <strong>+{XP.alleAufgaben} XP</strong> Bonus</li>
          <li>Probeklausur: <strong>{XP.probeklausur} XP</strong> + dein Ergebnis in Prozent</li>
          <li>Mündliche Prüfung, Ablaufplan-Übung oder Fallvorstellung: <strong>{XP.simulation} XP</strong></li>
        </ul>
        <p className="leise klein">Ehrlich bewerten lohnt sich: „Nochmal“ bringt fast genauso viele XP wie „Gut“ – wichtig ist, dass du dranbleibst.
          Level {e.stand.level + 1} erreichst du bei {xpAbLevel(e.stand.level + 1).toLocaleString('de-DE')} XP. Beste Lern-Serie bisher: {e.besteSerie} {e.besteSerie === 1 ? 'Tag' : 'Tage'}.
          Alles wird aus deinem Lernstand berechnet und ist auf allen Geräten gleich.</p>
      </details>
    </section>
  );
}
