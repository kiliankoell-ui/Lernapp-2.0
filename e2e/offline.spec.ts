import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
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
  // Seiten, die erst bei Bedarf geladen werden (eigene Teile im Build), kommen offline aus dem Precache
  for (const [pfad, titel] of [['statistik', 'Statistik'], ['erfolge', 'Erfolge'], ['hilfe', 'Hilfe'], ['probeklausur', 'Probeklausur']]) {
    await page.goto(`./#/${pfad}`);
    await expect(page.getByRole('heading', { name: titel, exact: true }).first()).toBeVisible();
  }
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

test('Neue Version: Hinweis statt automatischem Neuladen, Neuladen erst auf Knopfdruck', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Service Worker in Playwright-WebKit nicht nutzbar (siehe oben)');
  await page.goto('./');
  await warteAufServiceWorker(page);
  // Eine laufende Sitzung simulieren: dieser Merker verschwindet bei jedem Neuladen.
  await page.evaluate(() => { (window as unknown as { merker: boolean }).merker = true; });

  // Neue Version vortäuschen: die gebaute sw.js kurz verändern (Playwright leitet das Nachladen des
  // Service-Worker-Skripts nicht über context.route) und nach Updates suchen lassen.
  const swPfad = fileURLToPath(new URL('../dist/sw.js', import.meta.url));
  const original = await readFile(swPfad, 'utf8');
  await writeFile(swPfad, original + '\n// neue Version\n');
  try {
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  } finally {
    await writeFile(swPfad, original);
  }

  const hinweis = page.getByRole('status').filter({ hasText: 'Neue Version verfügbar.' });
  await expect(hinweis).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { merker?: boolean }).merker)).toBe(true);

  await hinweis.getByRole('button', { name: 'Neu laden' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { merker?: boolean }).merker ?? false), { timeout: 20_000 }).toBe(false);
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await expect(page.getByText('Neue Version verfügbar.')).toHaveCount(0);
});

test('Einstellungen: App-Version sichtbar, „Nach Updates suchen“ findet eine neue Version', async ({ page, browserName }) => {
  await page.goto('./#/einstellungen');
  await expect(page.getByTestId('app-version')).toHaveText(/^\d{4}-\d{2}-\d{2}/);
  test.skip(browserName === 'webkit', 'Service Worker in Playwright-WebKit nicht nutzbar (siehe oben)');
  await warteAufServiceWorker(page);
  const bereich = page.getByTestId('version-bereich');
  await bereich.getByRole('button', { name: 'Nach Updates suchen' }).click();
  await expect(bereich.getByRole('status')).toHaveText('Du hast die neueste Version.', { timeout: 15_000 });

  const swPfad = fileURLToPath(new URL('../dist/sw.js', import.meta.url));
  const original = await readFile(swPfad, 'utf8');
  await writeFile(swPfad, original + '\n// neue Version (Knopf)\n');
  try {
    await bereich.getByRole('button', { name: 'Nach Updates suchen' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Neue Version verfügbar.' })).toBeVisible({ timeout: 20_000 });
  } finally {
    await writeFile(swPfad, original);
  }
  await expect(bereich.getByRole('button', { name: 'Neue Version laden' })).toBeVisible();
});

test.describe('Fehlender Seiten-Teil', () => {
  test.use({ serviceWorkers: 'block' });
  test('zeigt eine Meldung statt leerer App, Navigation bleibt bedienbar', async ({ page }) => {
    await page.route(/assets\/StatistikSeite-.*\.js$/, (r) => r.abort());
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
    // Neulade-Schutz greift sofort (sonst lädt die App einmal neu und der Teil fehlt erneut)
    await page.evaluate(() => sessionStorage.setItem('ota-nachladen', String(Date.now())));
    await page.goto('./#/statistik');
    await expect(page.getByRole('heading', { name: 'Seite konnte nicht geladen werden' })).toBeVisible();
    await page.getByRole('link', { name: 'Heute', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  });
});
