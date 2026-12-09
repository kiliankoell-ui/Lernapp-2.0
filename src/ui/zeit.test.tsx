import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { restMs, uhrText, vergangenMs } from '../domain/timer';
import { useBildschirmAn, useJetzt } from './zeit';

function Restzeit({ ende }: { ende: number }) {
  return <span data-testid="rest">{uhrText(restMs(ende, useJetzt()))}</span>;
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Timer rechnen ab Start-/Endzeit (Abnahme Phase 3 Nr. 7)', () => {
  it('reine Rechnung', () => {
    expect(restMs(10_000, 4_000)).toBe(6_000);
    expect(restMs(10_000, 12_000)).toBe(0);
    expect(vergangenMs(1_000, 61_000)).toBe(60_000);
    expect(uhrText(61_000)).toBe('1:01');
    expect(uhrText(500)).toBe('0:01');
    expect(uhrText(3_600_000 + 5_000)).toBe('1:00:05');
  });

  it('nach simuliertem Hintergrund (Uhr springt, keine Ticks) zeigt die Anzeige die richtige Restzeit', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
    const ende = Date.now() + 30 * 60_000;
    render(<Restzeit ende={ende} />);
    expect(screen.getByTestId('rest').textContent).toBe('30:00');

    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.getByTestId('rest').textContent).toBe('29:57');

    // iOS pausiert die App 12 Minuten: kein einziger Tick, dann wird sie wieder sichtbar
    vi.setSystemTime(new Date(Date.now() + 12 * 60_000));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.getByTestId('rest').textContent).toBe('17:57');

    // Uhr springt über das Ende hinaus → 0:00, nie negativ
    vi.setSystemTime(new Date(Date.now() + 60 * 60_000));
    act(() => { window.dispatchEvent(new Event('pageshow')); });
    expect(screen.getByTestId('rest').textContent).toBe('0:00');
  });
});

function Wach({ an }: { an: boolean }) { useBildschirmAn(an); return null; }

describe('Bildschirm bleibt an (Wake Lock)', () => {
  it('fordert an, wenn verfügbar, und gibt beim Verlassen frei', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release, released: false }));
    vi.stubGlobal('navigator', { ...navigator, wakeLock: { request } });
    const { unmount } = render(<Wach an />);
    await act(async () => {});
    expect(request).toHaveBeenCalledWith('screen');
    unmount();
    expect(release).toHaveBeenCalled();
  });

  it('ohne Wake-Lock-API läuft alles normal weiter', () => {
    vi.stubGlobal('navigator', { ...navigator, wakeLock: undefined });
    expect(() => render(<Wach an />).unmount()).not.toThrow();
  });
});
