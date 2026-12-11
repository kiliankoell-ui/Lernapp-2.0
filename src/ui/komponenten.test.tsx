import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Karte } from '../db/typen';
import { LernKarte } from './komponenten/LernKarte';
import { LoeschenBereich } from './komponenten/LoeschenBereich';
import { UpdateHinweis } from './komponenten/UpdateHinweis';
import { neueVersionBereit, updateZuruecksetzen } from './update';
import { act } from 'react';

const mc: Karte = {
  id: 'p/mc', lernpfadId: 'lp', stationId: 's', typ: 'mc', vorne: 'Welche Aufgaben hat die Magensäure?',
  optionen: ['Keime abtöten', 'Eiweiß denaturieren', 'Fett emulgieren'], richtig: [0, 1],
  quelle: { dokumentDateiname: 'a.pdf', seiten: [18] }, herkunft: 'kartenpaket', status: 'geprueft', geaendertAm: '',
};

describe('LernKarte (Auswahl)', () => {
  it('meldet beim Auflösen richtig, wenn genau die richtigen Optionen gewählt sind', async () => {
    const onErgebnis = vi.fn();
    const { rerender } = render(<LernKarte karte={mc} aufgedeckt={false} durchgang={1} onErgebnis={onErgebnis} />);
    expect(screen.getByText('Mehrere Antworten sind richtig.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keime abtöten' }));
    await userEvent.click(screen.getByRole('button', { name: 'Eiweiß denaturieren' }));
    rerender(<LernKarte karte={mc} aufgedeckt durchgang={1} onErgebnis={onErgebnis} />);
    expect(onErgebnis).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: 'Keime abtöten' })).toHaveClass('richtig');
  });

  it('meldet falsch bei unvollständiger Auswahl', async () => {
    const onErgebnis = vi.fn();
    const { rerender } = render(<LernKarte karte={mc} aufgedeckt={false} durchgang={1} onErgebnis={onErgebnis} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fett emulgieren' }));
    rerender(<LernKarte karte={mc} aufgedeckt durchgang={1} onErgebnis={onErgebnis} />);
    expect(onErgebnis).toHaveBeenCalledWith(false);
    expect(screen.getByRole('button', { name: 'Fett emulgieren' })).toHaveClass('falsch');
  });
});

describe('Alles löschen', () => {
  it('erst nach Eintippen von „LÖSCHEN“ möglich', async () => {
    render(<LoeschenBereich />);
    const knopf = screen.getByRole('button', { name: 'Alles löschen' });
    expect(knopf).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/eintippen/), 'LÖSCHE');
    expect(knopf).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/eintippen/), 'N');
    expect(knopf).toBeEnabled();
  });
});

describe('Update-Hinweis', () => {
  afterEach(() => updateZuruecksetzen());

  it('erscheint erst, wenn eine neue Version bereitliegt, und lädt nur auf Knopfdruck neu', async () => {
    const aktualisieren = vi.fn();
    render(<UpdateHinweis />);
    expect(screen.queryByText('Neue Version verfügbar.')).not.toBeInTheDocument();
    act(() => neueVersionBereit(aktualisieren));
    expect(screen.getByRole('status')).toHaveTextContent('Neue Version verfügbar.');
    expect(aktualisieren).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    expect(aktualisieren).toHaveBeenCalledTimes(1);
  });
});

describe('LernKarte (Fall)', () => {
  const fall: Karte = {
    id: 'p/f', lernpfadId: 'lp', stationId: 's', typ: 'fall', vorne: 'Erfundene Situation im OP.',
    leitfragen: ['Was bereitest du vor?', 'Worauf achtest du?'], erwartung: [['Punkt A', 'Punkt B', 'Punkt C', 'Punkt D', 'Punkt E'], ['X']],
    quelle: { dokumentDateiname: '', seiten: [] }, herkunft: 'hand', status: 'geprueft', geaendertAm: '',
  };

  it('zeigt Situation, eine Leitfrage und den Hinweis; nach dem Aufdecken Checkliste mit Bewertungsvorschlag', async () => {
    const onVorschlag = vi.fn();
    const p = { karte: fall, leitfrage: 1, durchgang: 1, onErgebnis: vi.fn(), onVorschlag };
    const { rerender } = render(<LernKarte {...p} aufgedeckt={false} />);
    expect(screen.getByText('Erfundene Situation im OP.')).toBeInTheDocument();
    expect(screen.getByText('Was bereitest du vor?')).toBeInTheDocument();
    expect(screen.queryByText('Worauf achtest du?')).not.toBeInTheDocument();
    expect(screen.getByText('Nur fiktive Fälle, keine Patientendaten.')).toBeInTheDocument();
    rerender(<LernKarte {...p} aufgedeckt />);
    expect(onVorschlag).toHaveBeenLastCalledWith(1);
    for (const n of ['Punkt A', 'Punkt B', 'Punkt C']) await userEvent.click(screen.getByLabelText(n));
    expect(onVorschlag).toHaveBeenLastCalledWith(2); // 60 % → Schwer
    await userEvent.click(screen.getByLabelText('Punkt D'));
    expect(onVorschlag).toHaveBeenLastCalledWith(3); // 80 % → Gut
    expect(screen.getByTestId('fall-anteil')).toHaveTextContent('4 von 5 genannt');
  });
});
