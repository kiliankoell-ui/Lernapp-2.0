import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { db, ladeEinstellungen, leseMeta, schreibeMeta } from '../../db/db';
import {
  STANDARD_ZIEL, dateiname, eigenerBeitrag, gruppenDatei, neueGruppe, pruefeGruppenDatei, raeumeAuf, uebernimm, wochenStand,
  type Lerngruppe,
} from '../../domain/lerngruppe';
import { ACCEPT_LERNGRUPPE } from '../dateitypen';
import { herunterladen } from '../dienste/herunterladen';

// Lerngruppen-Wochenziel (2026-12-10): gemeinsames Ziel ohne Server und ohne Rangliste. Siehe src/domain/lerngruppe.ts.
const META = 'lerngruppe';
const zahl = (n: number) => n.toLocaleString('de-DE');

export function useLerngruppe() {
  const gruppe = useLiveQuery(async () => (await leseMeta<Lerngruppe>(META)) ?? null, []);
  const ereignisse = useLiveQuery(() => db.lernereignisse.toArray(), []);
  if (gruppe === undefined || !ereignisse) return undefined;
  if (!gruppe) return { gruppe: null };
  const jetzt = new Date();
  const eigener = eigenerBeitrag(ereignisse, gruppe.ich, jetzt);
  return { gruppe, eigener, stand: wochenStand(gruppe, eigener, jetzt) };
}

/** Kurze Zeile für „Heute“ (nur mit Gruppe). */
export function LerngruppeZeile() {
  const l = useLerngruppe();
  if (!l?.gruppe || !l.stand) return null;
  const s = l.stand;
  return (
    <a className="flaeche lerngruppe-zeile" href="#/erfolge" data-testid="lerngruppe-zeile">
      <span aria-hidden="true">👥</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong>{l.gruppe.name}</strong>: {zahl(s.summe)} von {zahl(s.ziel)} Karten diese Woche
        <span className="balken" style={{ marginTop: '0.35rem' }}><span style={{ width: `${Math.round(s.anteil * 100)}%` }} /></span>
      </span>
    </a>
  );
}

export function LerngruppeBereich() {
  const l = useLerngruppe();
  const [form, setForm] = useState<{ name: string; ziel: string; ich: string } | null>(null);
  const [meldung, setMeldung] = useState('');
  const [geraet, setGeraet] = useState('');
  const eingabe = useRef<HTMLInputElement>(null);
  useEffect(() => { void ladeEinstellungen().then((e) => setGeraet(e.geraeteName)); }, []);
  if (!l) return null;

  async function speichere(g: Lerngruppe) { await schreibeMeta(META, raeumeAuf(g, new Date())); }

  async function anlegen() {
    if (!form) return;
    const ziel = Math.max(1, Math.min(100_000, Math.round(Number(form.ziel) || STANDARD_ZIEL)));
    if (!form.name.trim() || !form.ich.trim()) { setMeldung('Bitte Gruppenname und deinen Namen angeben.'); return; }
    await speichere(neueGruppe(form.name, ziel, form.ich));
    setForm(null);
    setMeldung('Gruppe angelegt. Teile jetzt deinen Stand – die Datei ist zugleich die Einladung.');
  }

  async function einlesen(dateien: FileList | null) {
    const f = dateien?.[0];
    if (!f) return;
    const r = pruefeGruppenDatei(await f.text());
    if (!r.ok) { setMeldung(r.fehler); return; }
    const u = uebernimm(l!.gruppe, r.datei, l!.gruppe?.ich ?? geraet);
    const n = r.datei.beitrag.name;
    if (u.art === 'andere-gruppe') { setMeldung(`Die Datei gehört zur Gruppe „${r.datei.gruppe.name}“. Verlasse erst deine Gruppe, um ihr beizutreten.`); return; }
    if (u.art === 'eigener') { setMeldung('Das ist dein eigener Stand – nichts zu tun.'); return; }
    if (u.art === 'aelter') { setMeldung(`Von ${n} ist schon ein neuerer Stand da.`); return; }
    await speichere(u.gruppe);
    setMeldung(u.art === 'beigetreten'
      ? `Du bist der Gruppe „${u.gruppe.name}“ als „${u.gruppe.ich}“ beigetreten. Den Namen änderst du unter „Gruppe bearbeiten“; dann deinen Stand teilen.`
      : `Stand von ${n} übernommen.`);
  }

  function teilen() {
    if (!l?.gruppe || !l.eigener) return;
    const d = { dateiname: dateiname(l.gruppe, l.gruppe.ich), mime: 'application/json', bytes: JSON.stringify(gruppenDatei(l.gruppe, l.eigener), null, 2) };
    const datei = new File([d.bytes], d.dateiname, { type: d.mime });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [datei] })) {
      navigator.share({ files: [datei], title: d.dateiname }).catch((e: unknown) => {
        if ((e as Error)?.name !== 'AbortError') herunterladen(d);
      });
    } else herunterladen(d);
  }

  async function verlassen() {
    if (!window.confirm('Lerngruppe auf diesem Gerät verlassen? Deine Lernkarten bleiben unberührt.')) return;
    await db.meta.delete(META);
    setMeldung('');
  }

  const einlesenKnopf = (text: string) => <button className="knopf" onClick={() => eingabe.current?.click()}>{text}</button>;

  return (
    <section className="flaeche stapel" data-testid="lerngruppe" aria-labelledby="lerngruppe-titel">
      <h2 id="lerngruppe-titel" style={{ margin: 0 }}>Lerngruppe</h2>
      <input ref={eingabe} type="file" accept={ACCEPT_LERNGRUPPE} hidden aria-label="Lerngruppen-Datei wählen" data-testid="lerngruppe-datei"
        onChange={(e) => { void einlesen(e.target.files); e.target.value = ''; }} />
      {!l.gruppe ? (
        form ? (
          <div className="stapel">
            <label className="beschriftung">Name der Gruppe
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} /></label>
            <label className="beschriftung">Gemeinsames Wochenziel (Karten)
              <input type="number" inputMode="numeric" min={1} value={form.ziel} onChange={(e) => setForm({ ...form, ziel: e.target.value })} /></label>
            <label className="beschriftung">Dein Name in der Gruppe
              <input value={form.ich} onChange={(e) => setForm({ ...form, ich: e.target.value })} maxLength={60} /></label>
            <div className="knopf-reihe">
              <button className="knopf primaer" onClick={() => void anlegen()}>Gruppe anlegen</button>
              <button className="knopf" onClick={() => setForm(null)}>Abbrechen</button>
            </div>
          </div>
        ) : (
          <>
            <p className="leise" style={{ margin: 0 }}>Lernt zusammen auf ein gemeinsames Wochenziel hin – ohne Konto, ohne Rangliste.
              Jede:r teilt ab und zu eine kleine Datei mit dem eigenen Wochenstand (z. B. per AirDrop oder Messenger).</p>
            <div className="knopf-reihe">
              <button className="knopf primaer" onClick={() => setForm({ name: '', ziel: String(STANDARD_ZIEL), ich: geraet })}>Gruppe gründen</button>
              {einlesenKnopf('Einladung öffnen')}
            </div>
          </>
        )
      ) : l.stand && (
        <>
          <div className="karten-kopf">
            <strong>{l.gruppe.name}</strong>
            <span className="leise" data-testid="lerngruppe-summe">{zahl(l.stand.summe)} / {zahl(l.stand.ziel)} Karten</span>
          </div>
          <div className="balken" role="progressbar" aria-label="Gemeinsames Wochenziel" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(l.stand.anteil * 100)}>
            <span style={{ width: `${Math.round(l.stand.anteil * 100)}%` }} />
          </div>
          <p className="leise klein" style={{ margin: 0 }}>
            {l.stand.anteil >= 1 ? 'Wochenziel geschafft – stark als Team! ' : ''}
            Dein Beitrag diese Woche: {zahl(l.stand.eigene)} Karten. Gemeinsam {zahl(l.stand.minuten)} Minuten gelernt.
          </p>
          <div>
            <div className="leise klein">Diese Woche dabei:</div>
            <ul className="lerngruppe-mitglieder" data-testid="lerngruppe-mitglieder">
              {l.stand.mitglieder.map((m) => <li key={m.name + m.ich}>✓ {m.name}{m.ich ? ' (du)' : ''}</li>)}
            </ul>
          </div>
          <div className="knopf-reihe">
            <button className="knopf primaer" onClick={teilen}>Meinen Stand teilen</button>
            {einlesenKnopf('Stand einlesen')}
          </div>
          <details>
            <summary className="leise">Gruppe bearbeiten</summary>
            <div className="stapel" style={{ marginTop: '0.5rem' }}>
              <label className="beschriftung">Dein Name in der Gruppe
                <input defaultValue={l.gruppe.ich} maxLength={60}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== l.gruppe!.ich) void speichere({ ...l.gruppe!, ich: v }); }} /></label>
              <p className="leise klein" style={{ margin: 0 }}>Auf iPad und iPhone denselben Namen verwenden – dann zählt nur der neueste Stand.
                Jedes Gerät zählt seine eigenen Bewertungen; gleiche deine Geräte vorher per Lernstand ab.</p>
              <button className="knopf" onClick={() => void verlassen()}>Gruppe verlassen</button>
            </div>
          </details>
        </>
      )}
      {meldung && <p role="status" className="klein" data-testid="lerngruppe-meldung" style={{ margin: 0 }}>{meldung}</p>}
      <p className="leise klein" style={{ margin: 0 }}>Geteilt werden nur Name, Woche, Anzahl Karten und Minuten – keine Karten, kein Lernstand.</p>
    </section>
  );
}
