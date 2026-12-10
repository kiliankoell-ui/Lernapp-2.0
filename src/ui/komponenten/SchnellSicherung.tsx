import { useEffect, useState } from 'react';
import { db } from '../../db/db';
import { exportiereLernstand, merkeExport, type ExportDatei } from '../../domain/lernstand';
import { link } from '../../router';
import { herunterladen } from '../dienste/herunterladen';

// Sicherung mit einem Tipp (2026-12-10, Ideenliste Punkt 10): Die Datei wird schon vorbereitet, während der Hinweis auf „Heute“
// steht (ohne PDFs, ohne „letzter Export“ zu merken). Der Tipp auf „Jetzt sichern“ öffnet dann sofort das Teilen-Menü – Safari
// verlangt dafür eine frische Nutzeraktion, deshalb darf davor nichts Asynchrones mehr passieren. Gemerkt wird erst nach dem
// Teilen bzw. Speichern; Abbrechen im Teilen-Menü zählt nicht als Sicherung.

type Art = 'nie' | 'alt' | 'viele';
const TEXT: Record<Art, string> = {
  nie: 'Du hast deinen Lernstand noch nie gesichert.',
  alt: 'Dein letzter Export ist älter als 7 Tage.',
  viele: 'Seit dem letzten Export hast du über 200 Karten bewertet.',
};

function alsDatei(d: ExportDatei): File {
  return new File([d.bytes as BlobPart], d.dateiname, { type: d.mime });
}
const teilbar = (f: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] });
const istApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;

export function SchnellSicherung({ art, stand }: { art: Art; /** ändert sich, wenn neue Ereignisse dazukommen */ stand: number }) {
  const [datei, setDatei] = useState<{ d: ExportDatei; zeit: Date } | null>(null);
  const [meldung, setMeldung] = useState('');
  useEffect(() => {
    let aktiv = true;
    const zeit = new Date();
    exportiereLernstand(db, { mitPdfs: false, jetzt: zeit, merken: false })
      .then((d) => { if (aktiv) setDatei({ d, zeit }); })
      .catch(() => { if (aktiv) setMeldung('Die Sicherung konnte nicht vorbereitet werden – nutze die Einstellungen.'); });
    return () => { aktiv = false; };
  }, [stand]);

  function sichern() {
    if (!datei) return;
    const f = alsDatei(datei.d);
    if (teilbar(f)) {
      navigator.share({ files: [f], title: datei.d.dateiname })
        .then(() => merkeExport(datei.zeit, db))
        .catch((e: unknown) => { if ((e as Error)?.name !== 'AbortError') setMeldung('Teilen hat nicht geklappt – nutze „Als Datei speichern“ in den Einstellungen.'); });
    } else {
      herunterladen(datei.d);
      void merkeExport(datei.zeit, db);
    }
  }

  return (
    <div className="hinweis stapel" data-testid="hinweis-export" style={{ gap: '0.5rem' }}>
      <div><strong>Lernstand sichern:</strong> {TEXT[art]}</div>
      <div className="knopf-reihe">
        <button className="knopf primaer" disabled={!datei} onClick={sichern} data-testid="schnell-sichern">
          {datei ? 'Jetzt sichern' : 'Wird vorbereitet …'}
        </button>
        <a className="knopf" href={link('einstellungen')}>Mehr Optionen</a>
      </div>
      <p className="klein leise" style={{ margin: 0 }}>
        {istApple() ? 'Im Teilen-Menü „In Dateien sichern“ wählen – z. B. iCloud Drive. ' : ''}
        Ohne PDFs; zum Übertragen auf ein anderes Gerät dort in den Einstellungen importieren.
      </p>
      {meldung && <p className="fehler" role="alert" style={{ margin: 0 }}>{meldung}</p>}
    </div>
  );
}
