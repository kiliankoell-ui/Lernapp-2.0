import { starteRundgang } from '../komponenten/Rundgang';
import { useEffect, useState } from 'react';
import { speichereEinstellungen } from '../../db/db';
import { link } from '../../router';
import type { Einstellungen } from '../../db/typen';
import { useEinstellungen } from '../hooks';
import { LernstandBereich } from '../komponenten/LernstandBereich';
import { LoeschenBereich } from '../komponenten/LoeschenBereich';
import { SpeicherBereich } from '../komponenten/SpeicherBereich';
import { KiBereich } from '../komponenten/Ki';
import { VersionBereich } from '../komponenten/VersionBereich';
import { ErinnerungBereich } from '../komponenten/ErinnerungBereich';
import { effektiveNeueProTag } from '../../domain/pruefungen';
import { lerntagSchluessel } from '../../domain/zeit';

/** Zahlenfeld, das erst bei gültiger Eingabe speichert (leeres Feld während des Tippens erlaubt). */
function ZahlFeld({ label, wert, min, max, onWert }: { label: string; wert: number; min: number; max: number; onWert: (n: number) => void }) {
  const [text, setText] = useState(String(wert));
  useEffect(() => setText(String(wert)), [wert]);
  return (
    <label className="beschriftung">{label}
      <input type="number" inputMode="numeric" min={min} max={max} value={text}
             onChange={(e) => {
               setText(e.target.value);
               const n = Number(e.target.value);
               if (e.target.value !== '' && Number.isInteger(n) && n >= min && n <= max) onWert(n);
             }} />
    </label>
  );
}

export function EinstellungenSeite() {
  const e = useEinstellungen();
  const [name, setName] = useState(e.geraeteName);
  useEffect(() => setName(e.geraeteName), [e.geraeteName]);

  return (
    <section className="stapel" style={{ maxWidth: 720 }}>
      <h1>Einstellungen</h1>
      <a className="knopf" href={link('hilfe')}>Hilfe: Kurzanleitung</a>

      <h2>Lernen</h2>
      <ZahlFeld label="Tagesziel in Minuten" wert={e.tageszielMin} min={1} max={240} onWert={(n) => speichereEinstellungen({ tageszielMin: n })} />
      <ZahlFeld label="Neue Karten pro Tag" wert={e.neueProTag} min={0} max={200} onWert={(n) => speichereEinstellungen({ neueProTag: n })} />
      {e.neuePlan && effektiveNeueProTag(e, new Date()) === e.neuePlan.wert && lerntagSchluessel(new Date()) <= e.neuePlan.bis && (
        <p className="hinweis" data-testid="plan-aktiv">
          Prüfungs-Lernplan aktiv: {e.neuePlan.wert} neue pro Tag bis {e.neuePlan.bis.split('-').reverse().join('.')}.{' '}
          <button type="button" className="knopf" onClick={() => speichereEinstellungen({ neuePlan: undefined })}>Aufheben</button>
        </p>
      )}

      <ErinnerungBereich tageszielMin={e.tageszielMin} />

      <h2>Probeklausur</h2>
      <fieldset className="feld" data-testid="notenschluessel">
        <legend>Notenschlüssel (Mindestprozent je Note; darunter Note 6)</legend>
        {e.notenSchluessel.map((w, i) => (
          <ZahlFeld key={i} label={`Note ${i + 1} ab … %`} wert={w} min={0} max={100}
                    onWert={(n) => speichereEinstellungen({ notenSchluessel: e.notenSchluessel.map((x, j) => (j === i ? n : x)) })} />
        ))}
        <button type="button" className="knopf" onClick={() => speichereEinstellungen({ notenSchluessel: [92, 81, 67, 50, 30] })}>IHK-Schlüssel wiederherstellen</button>
      </fieldset>

      <h2>Darstellung</h2>
      <fieldset className="feld">
        <legend>Dunkelmodus</legend>
        <div className="segment" role="radiogroup" aria-label="Dunkelmodus">
          {(['auto', 'an', 'aus'] as Einstellungen['dunkel'][]).map((w) => (
            <label key={w} className={'segment-teil' + (e.dunkel === w ? ' aktiv' : '')}>
              <input type="radio" name="dunkel" value={w} checked={e.dunkel === w}
                     onChange={() => speichereEinstellungen({ dunkel: w })} />
              {w === 'auto' ? 'Automatisch' : w === 'an' ? 'Dunkel' : 'Hell'}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="feld">
        <legend>Schriftgröße</legend>
        <div className="segment" role="radiogroup" aria-label="Schriftgröße">
          {(['normal', 'gross', 'sehrgross'] as Einstellungen['schrift'][]).map((w) => (
            <label key={w} className={'segment-teil' + (e.schrift === w ? ' aktiv' : '')}>
              <input type="radio" name="schrift" value={w} checked={e.schrift === w}
                     onChange={() => speichereEinstellungen({ schrift: w })} />
              {w === 'normal' ? 'Normal' : w === 'gross' ? 'Groß' : 'Sehr groß'}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" className="knopf" onClick={starteRundgang}>Rundgang durch die App starten</button>

      <h2>KI</h2>
      <KiBereich />

      <h2>Gerät</h2>
      <label className="beschriftung">Gerätename (erscheint im Lernstand-Export)
        <input type="text" value={name} placeholder="z. B. iPad" maxLength={40}
               onChange={(ev) => setName(ev.target.value)}
               onBlur={() => speichereEinstellungen({ geraeteName: name.trim() })} />
      </label>
      <VersionBereich />

      <h2>Lernstand übertragen</h2>
      <LernstandBereich />

      <h2>Speicher</h2>
      <SpeicherBereich />

      <h2>Alles löschen</h2>
      <LoeschenBereich />
    </section>
  );
}
