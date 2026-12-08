import { test, expect, warteAufServiceWorker, importiereBeispiel } from './helfer';

test('App lässt sich nach erstem Laden offline öffnen', async ({ page, context, browserName }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  // Playwrights WebKit-Build leitet Anfragen nicht über Service Worker, hat keinen Cache Storage und
  // bleibt beim Aktivieren teils in „activating“ hängen (Werkzeug-Einschränkung; echtes Safari kann das).
  // Dort prüfen wir nur die Registrierung; der Offline-Neustart wird in Chromium geprüft und auf den
  // Geräten von Hand abgenommen.
  if (browserName === 'webkit') {
    const zustand = await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state);
    expect(['activating', 'activated']).toContain(zustand);
    return;
  }
  await page.reload();
  await warteAufServiceWorker(page);

  await context.setOffline(true);
  const antwort = await page.goto('./');
  expect(antwort?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await page.getByRole('link', { name: 'Bibliothek', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bibliothek' })).toBeVisible();
  await context.setOffline(false);
});

test('Manifest ist installierbar konfiguriert', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.lang).toBe('de');
  expect(manifest.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});

test('Folie wird offline aus dem lokalen Speicher gerendert', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Service Worker in Playwright-WebKit nicht nutzbar (siehe oben)');
  await page.goto('./');
  await page.reload();
  await warteAufServiceWorker(page);
  await importiereBeispiel(page);
  await context.setOffline(true);
  await page.goto('./#/bibliothek');
  await page.reload();
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByLabel('Seite', { exact: true }).fill('18');
  await page.getByRole('button', { name: 'Springen' }).click();
  await expect(page.getByTestId('pdf-seite')).toHaveAttribute('data-zustand', 'fertig');
  await context.setOffline(false);
});
