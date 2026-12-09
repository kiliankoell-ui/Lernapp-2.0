import { useState, type ReactNode } from 'react';
import { achse } from '../../domain/statistik';

// Schlichte eigene SVG-Diagramme (keine Chart-Bibliothek). Farben über CSS-Variablen (hell/dunkel je eigene Stufe).

const zahl = (x: number, stellen = 1) => x.toLocaleString('de-DE', { maximumFractionDigits: stellen });

export interface Datenpunkt { label: string; kurz: string; wert: number }

/** Tabellenansicht (Barrierefreiheit): dieselben Zahlen als Tabelle. */
export function Tabelle({ kopf, zeilen }: { kopf: string[]; zeilen: (string | number)[][] }) {
  return (
    <details className="diagramm-tabelle">
      <summary>Als Tabelle</summary>
      <table>
        <thead><tr>{kopf.map((k) => <th key={k} scope="col">{k}</th>)}</tr></thead>
        <tbody>{zeilen.map((z, i) => <tr key={i}>{z.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{typeof c === 'number' ? zahl(c) : c}</td>))}</tr>)}</tbody>
      </table>
    </details>
  );
}

function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return <div className="diagramm-tipp" role="status" style={{ left: `${x}%`, top: `${y}%` }}>{children}</div>;
}

const B = 640, H = 220, L = 40, R = 12, O = 14, U = 30; // Maße im viewBox

/** Senkrechte Balken mit optionaler Ziellinie. */
export function BalkenDiagramm({ titel, daten, einheit, ziel, zielText, labelJede = 1, testid }: {
  titel: string; daten: Datenpunkt[]; einheit: string; ziel?: number; zielText?: string; labelJede?: number; testid?: string;
}) {
  const [aktiv, setAktiv] = useState<number | null>(null);
  const ax = achse(Math.max(...daten.map((d) => d.wert), ziel ?? 0));
  const breite = (B - L - R) / daten.length;
  const y = (v: number) => O + (H - O - U) * (1 - v / ax.max);
  const lueckenbreite = Math.max(2, breite * 0.25);
  return (
    <figure className="diagramm" data-testid={testid}>
      <figcaption>{titel}</figcaption>
      <div className="diagramm-flaeche">
        <svg viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`${titel}. ${daten.length} Werte, höchster ${zahl(Math.max(...daten.map((d) => d.wert)))} ${einheit}.`}
             onPointerLeave={() => setAktiv(null)}>
          {ax.striche.map((s) => (
            <g key={s}>
              <line className="gitter" x1={L} x2={B - R} y1={y(s)} y2={y(s)} />
              <text className="achse" x={L - 6} y={y(s) + 4} textAnchor="end">{zahl(s)}</text>
            </g>
          ))}
          {daten.map((d, i) => {
            const x = L + i * breite;
            const h = Math.max(0, y(0) - y(d.wert));
            const bb = breite - lueckenbreite;
            const r = Math.min(4, bb / 2, h);
            return (
              <g key={i}>
                {h > 0 && (
                  <path className={'marke' + (aktiv === i ? ' aktiv' : '')} data-wert={d.wert}
                        d={`M${x + lueckenbreite / 2},${y(0)} v${-(h - r)} q0,${-r} ${r},${-r} h${bb - 2 * r} q${r},0 ${r},${r} v${h - r} z`} />
                )}
                {((i % labelJede === 0 && daten.length - 1 - i >= labelJede) || i === daten.length - 1) && <text className="achse" x={x + breite / 2} y={H - 10} textAnchor="middle">{d.kurz}</text>}
                <rect className="treffzone" x={x} y={O} width={breite} height={H - O - U} onPointerEnter={() => setAktiv(i)} onPointerDown={() => setAktiv(i)}>
                  <title>{`${d.label}: ${zahl(d.wert)} ${einheit}`}</title>
                </rect>
              </g>
            );
          })}
          {ziel !== undefined && ziel > 0 && (
            <g>
              <line className="ziellinie" x1={L} x2={B - R} y1={y(ziel)} y2={y(ziel)} />
              <text className="achse zieltext" x={B - R} y={y(ziel) - 5} textAnchor="end">{zielText ?? `Ziel ${zahl(ziel)}`}</text>
            </g>
          )}
          <line className="grundlinie" x1={L} x2={B - R} y1={y(0)} y2={y(0)} />
        </svg>
        {aktiv !== null && daten[aktiv] && (
          <Tooltip x={((L + (aktiv + 0.5) * breite) / B) * 100} y={(y(daten[aktiv]!.wert) / H) * 100}>
            <strong>{daten[aktiv]!.label}</strong><br />{zahl(daten[aktiv]!.wert)} {einheit}
          </Tooltip>
        )}
      </div>
    </figure>
  );
}

/** Waagerechte Anteilsbalken (0–100 %), je Zeile beschriftet. */
export function AnteilsBalken({ titel, zeilen, testid }: { titel: string; zeilen: { label: string; anteil: number; info: string }[]; testid?: string }) {
  return (
    <figure className="diagramm" data-testid={testid}>
      <figcaption>{titel}</figcaption>
      <ul className="anteil-liste">
        {zeilen.map((z) => (
          <li key={z.label} title={`${z.label}: ${Math.round(z.anteil * 100)} % (${z.info})`}>
            <div className="anteil-kopf"><span>{z.label}</span><span className="wert">{Math.round(z.anteil * 100)} %</span></div>
            <div className="anteil-spur" role="progressbar" aria-label={z.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(z.anteil * 100)}>
              <span style={{ width: `${z.anteil * 100}%` }} />
            </div>
            <div className="leise klein">{z.info}</div>
          </li>
        ))}
      </ul>
      <div className="anteil-achse leise klein" aria-hidden="true"><span>0 %</span><span>50 %</span><span>100 %</span></div>
    </figure>
  );
}

/** Gestapelter Balken je Zeile, Stufen als geordnete Blau-Rampe (hell → dunkel). */
export function StapelBalken({ titel, stufen, zeilen, testid }: {
  titel: string; stufen: { id: string; titel: string }[]; zeilen: { label: string; werte: number[] }[]; testid?: string;
}) {
  const [aktiv, setAktiv] = useState<string | null>(null);
  return (
    <figure className="diagramm" data-testid={testid}>
      <figcaption>{titel}</figcaption>
      <ul className="legende" aria-label="Legende">
        {stufen.map((s, i) => <li key={s.id}><span className={`farbfeld stufe-${i + 1}`} aria-hidden="true" />{s.titel}</li>)}
      </ul>
      <ul className="stapel-liste">
        {zeilen.map((z) => {
          const summe = z.werte.reduce((a, b) => a + b, 0) || 1;
          return (
            <li key={z.label}>
              <div className="anteil-kopf"><span>{z.label}</span><span className="wert">{z.werte.reduce((a, b) => a + b, 0)} Abfragen</span></div>
              <div className="stapel-spur" role="img" aria-label={`${z.label}: ${stufen.map((s, i) => `${z.werte[i]} ${s.titel}`).join(', ')}`}>
                {z.werte.map((w, i) => (w === 0 ? null : (
                  <span key={i} className={`stufe-${i + 1}` + (aktiv === `${z.label}${i}` ? ' aktiv' : '')} style={{ flexGrow: w / summe }}
                        title={`${stufen[i]!.titel}: ${w}`} data-stufe={stufen[i]!.id} data-wert={w}
                        onPointerEnter={() => setAktiv(`${z.label}${i}`)} onPointerLeave={() => setAktiv(null)}>
                    {w / summe >= 0.08 ? w : ''}
                  </span>
                )))}
              </div>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/** Linie mit Punkten (Prozent je Versuch, Achse 0–100). */
export function LinienDiagramm({ titel, punkte, testid }: { titel: string; punkte: { label: string; kurz: string; wert: number; info: string }[]; testid?: string }) {
  const [aktiv, setAktiv] = useState<number | null>(null);
  const striche = [0, 25, 50, 75, 100];
  const y = (v: number) => O + (H - O - U) * (1 - v / 100);
  const n = punkte.length;
  const x = (i: number) => (n === 1 ? (L + B - R) / 2 : L + 16 + (i * (B - R - L - 32)) / (n - 1));
  return (
    <figure className="diagramm" data-testid={testid}>
      <figcaption>{titel}</figcaption>
      <div className="diagramm-flaeche">
        <svg viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`${titel}. ${n} Versuche, zuletzt ${zahl(punkte[n - 1]?.wert ?? 0)} %.`} onPointerLeave={() => setAktiv(null)}>
          {striche.map((s) => (
            <g key={s}>
              <line className="gitter" x1={L} x2={B - R} y1={y(s)} y2={y(s)} />
              <text className="achse" x={L - 6} y={y(s) + 4} textAnchor="end">{s} %</text>
            </g>
          ))}
          {n > 1 && <polyline className="linie" points={punkte.map((p, i) => `${x(i)},${y(p.wert)}`).join(' ')} />}
          {punkte.map((p, i) => (
            <g key={i}>
              <circle className={'punkt' + (aktiv === i ? ' aktiv' : '')} cx={x(i)} cy={y(p.wert)} r={aktiv === i ? 6 : 5} data-wert={p.wert} />
              <text className="achse" x={x(i)} y={H - 10} textAnchor="middle">{p.kurz}</text>
              {i === n - 1 && <text className="wertlabel" x={x(i)} y={y(p.wert) - 10} textAnchor="middle">{zahl(p.wert)} %</text>}
              <rect className="treffzone" x={x(i) - 20} y={O} width={40} height={H - O - U} onPointerEnter={() => setAktiv(i)} onPointerDown={() => setAktiv(i)}>
                <title>{`${p.label}: ${zahl(p.wert)} % (${p.info})`}</title>
              </rect>
            </g>
          ))}
        </svg>
        {aktiv !== null && punkte[aktiv] && (
          <Tooltip x={(x(aktiv) / B) * 100} y={(y(punkte[aktiv]!.wert) / H) * 100}>
            <strong>{punkte[aktiv]!.label}</strong><br />{zahl(punkte[aktiv]!.wert)} % · {punkte[aktiv]!.info}
          </Tooltip>
        )}
      </div>
    </figure>
  );
}
