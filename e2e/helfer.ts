import { test as basis, expect, type Page } from '@playwright/test';

// Abnahmekriterium 8: keine Netzwerkaufrufe außer zum eigenen Hosting.
// Alle Anfragen des Kontexts (Seiten und Service Worker) werden mitgeschnitten; jede an einen
// fremden Host lässt den Test scheitern. Bewusst ohne context.route(): Routing umgeht den Service Worker.
export const test = basis.extend<{ fremdeAnfragen: string[] }>({
  fremdeAnfragen: [async ({ context, baseURL }, use) => {
    const eigen = new URL(baseURL!).host;
    const fremde: string[] = [];
    context.on('request', (req) => {
      const url = new URL(req.url());
      if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) && url.host !== eigen) fremde.push(url.href);
    });
    await use(fremde);
    expect(fremde, 'Fremde Netzwerkaufrufe').toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function warteAufServiceWorker(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.active?.state === 'activated' && !!navigator.serviceWorker.controller;
  }, undefined, { timeout: 20_000 });
}

export const BEISPIEL_PAKET = 'testdaten/beispiel.kartenpaket.json';
export const BEISPIEL_PDF = 'testdaten/beispiel-unterlage.pdf';

export async function importiereBeispiel(page: Page, { pdf = true } = {}): Promise<void> {
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles(BEISPIEL_PAKET);
  await expect(page.getByText('„Beispielpaket Verdauung (erfunden)“ importiert.')).toBeVisible();
  if (pdf) {
    await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
    await expect(page.getByText('„beispiel-unterlage.pdf“ importiert.')).toBeVisible();
  }
}
