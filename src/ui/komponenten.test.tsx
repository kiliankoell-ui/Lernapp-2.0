import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Karte } from '../db/typen';
import { LernKarte } from './komponenten/LernKarte';
import { LoeschenBereich } from './komponenten/LoeschenBereich';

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
    expect(screen.getByRole('button', { name: '✓ Keime abtöten' })).toBeInTheDocument();
  });

  it('meldet falsch bei unvollständiger Auswahl', async () => {
    const onErgebnis = vi.fn();
    const { rerender } = render(<LernKarte karte={mc} aufgedeckt={false} durchgang={1} onErgebnis={onErgebnis} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fett emulgieren' }));
    rerender(<LernKarte karte={mc} aufgedeckt durchgang={1} onErgebnis={onErgebnis} />);
    expect(onErgebnis).toHaveBeenCalledWith(false);
    expect(screen.getByRole('button', { name: '✗ Fett emulgieren' })).toBeInTheDocument();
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
