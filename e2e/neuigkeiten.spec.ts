import { test, expect, warteAufDatenbank } from './helfer';
import daten from '../src/neuigkeiten.json' with { type: 'json' };

const aktuell = daten.versionen.find((v) => v.datum)!;

test('Erster Start zeigt keine Neuigkeiten; nach einem Update erscheinen sie einmal auf „Heute“', async ({ page }) => {
  await page.goto('./#/heute');
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await warteAufDatenbank(page);
  await expect(page.getByTestId('neuigkeiten')).toHaveCount(0);
  // Die App merkt sich die Version beim ersten Start still
  await expect.poll(() => page.evaluate(() => new Promise<unknown>((ok) => {
    const r = indexedDB.open('ota-lernapp');
    r.onsuccess = () => { const g = r.result.transaction('meta').objectStore('meta').get('neuigkeitenGesehen'); g.onsuccess = () => ok(g.result?.wert); };
  }))).toBe(aktuell.version);

  // Simuliertes Update: zuletzt gesehen war eine ältere Version
  await page.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open('ota-lernapp');
    r.onsuccess = () => { const t = r.result.transaction('meta', 'readwrite'); t.objectStore('meta').put({ schluessel: 'neuigkeitenGesehen', wert: '0.9.0' }); t.oncomplete = () => ok(); };
  }));
  await page.reload();
  const karte = page.getByTestId('neuigkeiten');
  await expect(karte).toContainText(`Neu in Version ${aktuell.version}`);
  await expect(karte).toContainText(aktuell.punkte[0]!);
  await karte.getByRole('button', { name: 'Verstanden' }).click();
  await expect(karte).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await expect(page.getByTestId('neuigkeiten')).toHaveCount(0);
});

test('Einstellungen › „Was ist neu“ listet nur veröffentlichte Versionen', async ({ page }) => {
  await page.goto('./#/einstellungen');
  await expect(page.getByTestId('release-version')).toHaveText(aktuell.version);
  await page.getByRole('link', { name: 'Was ist neu' }).click();
  await expect(page.getByRole('heading', { name: 'Was ist neu' })).toBeVisible();
  for (const v of daten.versionen) {
    await expect(page.getByRole('heading', { name: `Version ${v.version}`, exact: true })).toHaveCount(v.datum ? 1 : 0);
  }
});
