import { test, expect, importiereBeispiel } from './helfer';

// M17 (Phase 3): vorbeugende Härtung für iOS/Windows.

test('Datei-Eingaben nennen Endungen und MIME-Typen (iOS-Dateien-App)', async ({ page }) => {
  await page.goto('./#/bibliothek');
  const paket = (await page.getByLabel('Kartenpaket-Datei wählen').getAttribute('accept'))!.split(',');
  expect(paket).toEqual(expect.arrayContaining(['.json', 'application/json']));
  const pdf = (await page.getByLabel('PDF-Datei wählen').getAttribute('accept'))!.split(',');
  expect(pdf).toEqual(expect.arrayContaining(['.pdf', 'application/pdf']));

  await page.goto('./#/einstellungen');
  const lernstand = (await page.getByLabel('Lernstand-Datei wählen').getAttribute('accept'))!.split(',');
  expect(lernstand).toEqual(expect.arrayContaining(['.json', '.zip', 'application/json', 'application/zip', 'application/x-zip-compressed']));
});

test('Im Browser-Tab erklärt „Heute“, wie man die App installiert; Hinweis lässt sich ausblenden', async ({ page }) => {
  await page.goto('./#/heute');
  const hinweis = page.getByTestId('hinweis-home');
  await expect(hinweis).toContainText('Als App installieren');
  await hinweis.getByRole('button', { name: 'Hinweis ausblenden' }).click();
  await expect(hinweis).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await expect(page.getByTestId('hinweis-home')).toHaveCount(0);
});

test('Als installierte App (display-mode: standalone) erscheint kein Installations-Hinweis', async ({ page }) => {
  await page.addInitScript(() => {
    const echt = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => (q.includes('display-mode: standalone')
      ? { ...echt(q), matches: true, media: q } as MediaQueryList : echt(q));
  });
  await importiereBeispiel(page);
  await page.goto('./#/heute');
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await expect(page.getByTestId('kachel-ziel')).toBeVisible();
  await expect(page.getByTestId('hinweis-home')).toHaveCount(0);
});
