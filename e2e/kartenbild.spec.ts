import AxeBuilder from '@axe-core/playwright';
import { test, expect, zuKlein } from './helfer';

// Bilder auf normalen Lernkarten (2026-12-11): wählen, vorne zeigen, „erst nach dem Aufdecken“, entfernen.
test('Lernkarte mit Bild: vorne, nach dem Aufdecken, entfernen', async ({ page }) => {
  await page.goto('./#/heute');
  const foto = await page.screenshot(); // beliebiges PNG als „Foto“
  await page.goto('./#/karte/neu');
  await page.getByLabel('Vorderseite / Frage').fill('Was zeigt das Bild?');
  await page.getByLabel('Rückseite / Antwort').fill('Eine Testdrüse');
  await page.getByTestId('karten-bild-datei').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: foto });
  const bereich = page.getByTestId('bild-bereich');
  await expect(bereich.getByTestId('karten-bild')).toBeVisible();
  await expect(page.getByTestId('editor-vorschau').getByTestId('karten-bild')).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  expect(await zuKlein(page)).toEqual([]);

  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status')).toContainText('Karte gespeichert');

  // Lernen: Bild schon auf der Vorderseite, Antippen vergrößert
  await page.goto('./#/lernen');
  const karte = page.getByTestId('lernkarte');
  await expect(karte.getByTestId('karten-bild')).toBeVisible();
  await expect.poll(() => karte.locator('.karten-bild img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await karte.getByRole('button', { name: 'Bild vergrößern' }).click();
  await expect(karte.getByRole('button', { name: 'Bild verkleinern' })).toBeVisible();

  // Bearbeiten: erst nach dem Aufdecken zeigen
  await page.goto('./#/karten');
  await page.getByTestId('browser-karte').getByRole('link', { name: /Bearbeiten/ }).click();
  await expect(page.getByTestId('bild-bereich').getByTestId('karten-bild')).toBeVisible();
  await page.getByLabel('Bild erst nach dem Aufdecken zeigen').check();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page).toHaveURL(/#\/karten/);

  await page.goto('./#/lernen?modus=station&station=eigene/allgemein');
  await expect(page.getByTestId('lernkarte')).toContainText('Was zeigt das Bild?');
  await expect(page.getByTestId('lernkarte').getByTestId('karten-bild')).toHaveCount(0);
  await page.getByRole('button', { name: 'Aufdecken' }).click();
  await expect(page.getByTestId('lernkarte').getByTestId('karten-bild')).toBeVisible();

  // Bild entfernen räumt das gespeicherte Bild auf
  await page.goto('./#/karten');
  await page.getByTestId('browser-karte').getByRole('link', { name: /Bearbeiten/ }).click();
  await page.getByRole('button', { name: 'Bild entfernen' }).click();
  await expect(page.getByTestId('bild-bereich').getByTestId('karten-bild')).toHaveCount(0);
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page).toHaveURL(/#\/karten/);
  await expect.poll(() => page.evaluate(() => new Promise<number>((ok) => {
    const r = indexedDB.open('ota-lernapp');
    r.onsuccess = () => { const c = r.result.transaction('bilder').objectStore('bilder').count(); c.onsuccess = () => ok(c.result); };
  }))).toBe(0);
});
