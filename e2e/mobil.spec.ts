import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// iPhone 14 (390 × 664 sichtbare Fläche), in Chromium und WebKit.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });

// Abnahmekriterium 9: Einhandbedienung am iPhone 14 – Hauptknöpfe in der unteren Bildschirmhälfte.
test('iPhone: Hauptknöpfe unten, Quelle als Overlay', async ({ page }) => {
  await importiereBeispiel(page);
  await nimmAlleAn(page);
  const hoehe = page.viewportSize()!.height;
  const untenHaelfte = async (name: RegExp) => {
    const b = (await page.getByRole('button', { name }).first().boundingBox())!;
    expect(b.y, `${name} liegt in der unteren Hälfte`).toBeGreaterThan(hoehe / 2);
    expect(b.height).toBeGreaterThanOrEqual(44);
  };

  await page.goto('./#/lernen');
  await expect(page.getByTestId('lernkarte')).toBeVisible();
  await untenHaelfte(/^(Aufdecken|Auflösen)$/);
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  for (const n of [/^Nochmal/, /^Schwer/, /^Gut/, /^Leicht/]) await untenHaelfte(n);

  await page.getByRole('button', { name: 'Quelle' }).click();
  const overlay = page.getByRole('dialog', { name: 'Quelle' });
  await expect(overlay.getByTestId('pdf-seite')).toHaveAttribute('data-zustand', 'fertig');
  await untenHaelfte(/^Schließen$/);
  await overlay.getByRole('button', { name: 'Schließen' }).click();
  await expect(overlay).toHaveCount(0);

  await page.goto('./#/heute');
  const nav = (await page.getByRole('navigation', { name: 'Hauptnavigation' }).boundingBox())!;
  expect(nav.y).toBeGreaterThan(hoehe / 2);
});
