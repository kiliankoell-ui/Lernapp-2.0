import { readFileSync } from 'node:fs';
import { test, expect, importiereBeispiel, BEISPIEL_PAKET } from './helfer';

test('Beispielpaket importieren, Stationen sehen, Folie 18 öffnen', async ({ page }) => {
  await importiereBeispiel(page);
  await expect(page.getByText('12 neu · 0 aktualisiert · 0 übersprungen')).toBeVisible();

  await page.getByRole('link', { name: 'Lernpfad', exact: true }).click();
  await expect(page.getByTestId('thema')).toContainText('0 von 12 Karten sicher');
  await page.getByRole('link', { name: 'Stationen: Verdauungstrakt – Beispiel' }).click();
  const stationen = page.getByTestId('station');
  await expect(stationen).toHaveCount(3);
  await expect(stationen.nth(0)).toContainText('1. Mundhöhle und Speiseröhre');
  await expect(stationen.nth(1)).toContainText('2. Magen');
  await expect(stationen.nth(2)).toContainText('0 von 4 Karten sicher');

  await page.getByRole('link', { name: 'Bibliothek', exact: true }).click();
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByLabel('Seite', { exact: true }).fill('18');
  await page.getByRole('button', { name: 'Springen' }).click();
  await expect(page.getByText('Seite 18 von 31')).toBeVisible();
  const canvas = page.getByTestId('pdf-seite');
  await expect(canvas).toHaveAttribute('data-seite', '18');
  await expect(canvas).toHaveAttribute('data-zustand', 'fertig');
  // Gerendert und nicht leer: irgendein dunkles Pixel (Text) vorhanden.
  const hatText = await canvas.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4) if (d[i]! < 100 && d[i + 3]! > 0) return true;
    return false;
  });
  expect(hatText).toBe(true);
});

test('Re-Import meldet übersprungene Karten', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles(BEISPIEL_PAKET);
  await expect(page.getByText('0 neu · 0 aktualisiert · 12 übersprungen')).toBeVisible();
});

test('Kaputte Datei wird verständlich abgewiesen', async ({ page }) => {
  await page.goto('./#/bibliothek');
  const p = JSON.parse(readFileSync(BEISPIEL_PAKET, 'utf8'));
  p.karten[2].typ = 'quiz';
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles({
    name: 'kaputt.kartenpaket.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)),
  });
  const alarm = page.getByRole('alert').first();
  await expect(alarm).toContainText('„kaputt.kartenpaket.json“ wurde nicht importiert.');
  await expect(alarm).toContainText('Karte „k03“ (Nr. 3).typ hat einen unbekannten Kartentyp');

  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles({
    name: 'halb.kartenpaket.json', mimeType: 'application/json', buffer: Buffer.from('{"format":'),
  });
  await expect(page.getByRole('alert').first()).toContainText('keine gültige JSON-Datei');
  await page.getByRole('link', { name: 'Lernpfad', exact: true }).click();
  await expect(page.getByText('Noch kein Thema.')).toBeVisible();
});

test('Fehlendes PDF: Hinweis und nachträglich zuordnen', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await expect(page.getByText('(PDF nicht importiert)')).toBeVisible();
  await page.getByLabel('PDF für beispiel-unterlage.pdf wählen').setInputFiles({
    name: 'anderer-name.pdf', mimeType: 'application/pdf', buffer: readFileSync('testdaten/beispiel-unterlage.pdf'),
  });
  await expect(page.getByText('(PDF nicht importiert)')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'beispiel-unterlage' }).first()).toBeVisible();
});
