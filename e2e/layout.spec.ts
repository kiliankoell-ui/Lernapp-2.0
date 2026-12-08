import { test, expect } from './helfer';

test('Dunkelmodus lässt sich umschalten', async ({ page }) => {
  await page.goto('./#/einstellungen');
  await page.getByText('Dunkel', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-thema', 'dunkel');
  const hg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(hg).toBe('rgb(17, 20, 23)');
  await page.getByText('Hell', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-thema', 'hell');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-thema', 'hell');
});

test('Navigation liegt unten und hat große Treffflächen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('./');
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  const box = (await nav.boundingBox())!;
  expect(box.y + box.height).toBeGreaterThan(660);
  for (const link of await nav.getByRole('link').all()) {
    const b = (await link.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);
  }
});
