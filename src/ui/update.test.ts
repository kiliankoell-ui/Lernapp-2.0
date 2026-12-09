import { afterEach, describe, expect, it } from 'vitest';
import { neueVersionBereit, setzeUpdatePruefer, sucheUpdate, updateZuruecksetzen } from './update';

afterEach(() => { updateZuruecksetzen(); setzeUpdatePruefer(null); });

describe('Nach Updates suchen', () => {
  it('ohne Service Worker: nicht verfügbar', async () => {
    expect(await sucheUpdate(0)).toBe('nicht-verfuegbar');
  });
  it('gefundene Version meldet „neu“', async () => {
    let geprueft = 0;
    setzeUpdatePruefer(async () => { geprueft++; setTimeout(() => neueVersionBereit(() => {}), 50); });
    expect(await sucheUpdate(2000)).toBe('neu');
    expect(geprueft).toBe(1);
  });
  it('nichts Neues: aktuell', async () => {
    setzeUpdatePruefer(async () => {});
    expect(await sucheUpdate(300)).toBe('aktuell');
  });
  it('Fehler beim Prüfen gilt als offline', async () => {
    setzeUpdatePruefer(async () => { throw new Error('netz'); });
    expect(await sucheUpdate(0)).toBe('offline');
  });
  it('wartet schon eine Version, wird nicht erneut gesucht', async () => {
    neueVersionBereit(() => {});
    setzeUpdatePruefer(async () => { throw new Error('nicht aufrufen'); });
    expect(await sucheUpdate(0)).toBe('neu');
  });
});
