import { SCHWERPUNKTE } from '../../domain/schwerpunkte';

/** Mehrfachauswahl der 8 Kompetenzschwerpunkte (optional). */
export function SpWahl({ wert, onAendern, legende = 'Kompetenzschwerpunkte (optional)', testid = 'sp-wahl' }: {
  wert: readonly number[]; onAendern: (sp: number[]) => void; legende?: string; testid?: string;
}) {
  const gewaehlt = new Set(wert);
  const schalte = (nr: number, an: boolean) => onAendern(SCHWERPUNKTE.map((s) => s.nr).filter((n) => (n === nr ? an : gewaehlt.has(n))));
  return (
    <fieldset className="feld sp-wahl" data-testid={testid}>
      <legend>{legende}</legend>
      <div className="sp-raster">
        {SCHWERPUNKTE.map((s) => (
          <label key={s.nr} className="schalter">
            <input type="checkbox" checked={gewaehlt.has(s.nr)} onChange={(e) => schalte(s.nr, e.target.checked)} />
            <span><strong>SP {s.nr}</strong> {s.kurztitel}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Kurzform „SP 1, SP 5“ */
export const spText = (sp: readonly number[]) => sp.map((n) => `SP ${n}`).join(', ');
