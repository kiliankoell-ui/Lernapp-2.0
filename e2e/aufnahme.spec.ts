import { chromium } from '@playwright/test';
import { test, expect, nimmAlleAn } from './helfer';

// Echte Sprachaufnahme (MediaRecorder) mit dem simulierten Mikrofon von Chromium: Aufnahme starten/beenden,
// in der Auswertung abspielbar, löschbar. WebKit (Linux) hat kein simuliertes Mikrofon → dort übersprungen;
// auf iPhone/iPad bleibt ein Handtest (Safari nimmt als MP4/AAC auf).
test('Sprachaufnahme in der mündlichen Simulation: aufnehmen, abspielen, löschen', async ({ browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'simuliertes Mikrofon nur in Chromium');
  // eigener Browser mit simuliertem Mikrofon (Startoptionen gelten je Browser)
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const kontext = await browser.newContext({ baseURL, locale: 'de-DE', timezoneId: 'Europe/Berlin', permissions: ['microphone'] });
  await kontext.addInitScript(() => localStorage.setItem('ota-ohne-wissen', '1')); // wie im Fixture: keine Wissenspakete
  const fremde: string[] = [];
  kontext.on('request', (r) => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.host !== new URL(baseURL!).host) fremde.push(r.url()); });
  const page = await kontext.newPage();
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles('testdaten/faelle.kartenpaket.json');
  await expect(page.getByText('„Übungsfälle mündliche Prüfung (erfunden)“ importiert.')).toBeVisible();
  await nimmAlleAn(page);

  await page.goto('./#/simulation');
  await page.getByRole('button', { name: 'Simulation starten' }).click();
  await page.getByRole('button', { name: 'Aufnahme starten' }).click();
  await expect(page.getByRole('button', { name: /Aufnahme beenden/ })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /Aufnahme beenden/ }).click();
  await expect(page.getByRole('button', { name: 'Aufnahme starten' })).toBeVisible();

  for (let i = 0; i < 12 && await page.getByRole('button', { name: /^(Nächste Frage|Fertig – abhaken)$/ }).count(); i++) {
    await page.getByRole('button', { name: /^(Nächste Frage|Fertig – abhaken)$/ }).click();
  }
  await page.getByRole('button', { name: 'Auswerten' }).click();
  const aufnahmen = page.getByTestId('sim-aufnahmen');
  await expect(aufnahmen.locator('audio')).toHaveCount(1);
  const gespeichert = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, f) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); r.onerror = () => f(r.error); });
    return new Promise<{ bytes: number; mime: string; dauerMs: number }[]>((ok) => {
      const r = db.transaction('aufnahmen').objectStore('aufnahmen').getAll();
      r.onsuccess = () => ok(r.result.map((a: { daten: ArrayBuffer; mime: string; dauerMs: number }) => ({ bytes: a.daten.byteLength, mime: a.mime, dauerMs: a.dauerMs })));
    });
  });
  expect(gespeichert).toHaveLength(1);
  expect(gespeichert[0]!.bytes).toBeGreaterThan(500);
  expect(gespeichert[0]!.mime).toMatch(/^audio\//);
  expect(gespeichert[0]!.dauerMs).toBeGreaterThan(1000);

  await aufnahmen.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(aufnahmen.locator('audio')).toHaveCount(0);
  expect(fremde).toEqual([]);
  await browser.close();
});
