import { speichereEinstellungen } from '../../db/db';
import type { Einstellungen } from '../../db/typen';
import { useEinstellungen } from '../hooks';

export function EinstellungenSeite() {
  const e = useEinstellungen();
  return (
    <section>
      <h1>Einstellungen</h1>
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
    </section>
  );
}
