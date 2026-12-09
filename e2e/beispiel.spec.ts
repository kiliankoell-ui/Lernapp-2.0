import { test, expect } from './helfer';

// „Beispiel ausprobieren“: erfundene Karten + PDF aus den App-Dateien (gleicher Server, kein fremder Aufruf).
test('Beispiel ausprobieren lädt Karten, Fälle, Reflexion und PDF', async ({ page }) => {
  await page.goto('./#/heute');
  await page.getByRole('button', { name: 'Beispiel ausprobieren' }).click();
  await expect(page.getByRole('heading', { name: 'Prüfen', level: 1 })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Karten warten auf Durchsicht/)).toBeVisible();
  await page.goto('./#/bibliothek');
  await expect(page.getByText('beispiel-unterlage.pdf').first()).toBeVisible();
  for (const titel of ['Beispielpaket Verdauung (erfunden)', 'Übungsfälle mündliche Prüfung (erfunden)', 'Reflexionsgespräch – Übungsfragen (erfunden)']) {
    await expect(page.getByText(titel).first()).toBeVisible();
  }

  // Nach dem Ausprobieren wieder sauber: Beispiel entfernen räumt Karten und Beispiel-PDF weg
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Beispiel entfernen' }).click();
  await expect(page.getByRole('button', { name: 'Beispiel ausprobieren' })).toBeVisible();
  await expect(page.getByText('Noch kein PDF importiert.')).toBeVisible();
  await page.goto('./#/pruefen');
  await expect(page.getByText(/Karten warten auf Durchsicht/)).toHaveCount(0);
});
