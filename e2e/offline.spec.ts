import { test, expect, warteAufServiceWorker } from './helfer';

test('App lässt sich nach erstem Laden offline öffnen', async ({ page, context, browserName }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await page.reload();
  await warteAufServiceWorker(page);

  // Playwrights WebKit-Build leitet Anfragen nicht über Service Worker und hat keinen Cache Storage
  // (Werkzeug-Einschränkung; echtes Safari kann das). Dort prüfen wir Registrierung + Aktivierung,
  // der eigentliche Offline-Neustart wird in Chromium geprüft und auf den Geräten von Hand abgenommen.
  if (browserName === 'webkit') {
    const zustand = await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state);
    expect(zustand).toBe('activated');
    return;
  }

  await context.setOffline(true);
  const antwort = await page.goto('./');
  expect(antwort?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await page.getByRole('link', { name: 'Bibliothek' }).click();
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
