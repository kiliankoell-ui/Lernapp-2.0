import { test, expect, importiereBeispiel } from './helfer';

test('Karten annehmen, bearbeiten, verwerfen; Konflikt und Quelle sehen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await importiereBeispiel(page);
  await page.getByRole('link', { name: 'Prüfen', exact: true }).click();
  await expect(page.getByText('12 Karten warten auf Durchsicht.')).toBeVisible();

  // Annehmen
  const k01 = page.locator('[data-karte="beispiel-gi/k01"]');
  await k01.getByRole('button', { name: /Fachbegriff für Speiseröhre/ }).click();
  await expect(k01.getByText('Ösophagus')).toBeVisible();
  await k01.getByRole('button', { name: 'Annehmen' }).click();
  await expect(k01).toHaveCount(0);

  // Konflikt mit Seitenzahlen, Quelle rechts
  const k02 = page.locator('[data-karte="beispiel-gi/k02"]');
  await k02.getByRole('button', { name: /Wie lang ist die Speiseröhre/ }).click();
  const konflikt = k02.getByTestId('konflikt');
  await expect(konflikt).toContainText('Widerspruch in den Unterlagen: Länge der Speiseröhre');
  await expect(konflikt).toContainText('„Die Speiseröhre ist etwa 30 cm lang.“');
  await konflikt.getByRole('button', { name: 'Seite 6' }).click();
  await expect(page.getByTestId('pdf-seite')).toHaveAttribute('data-seite', '6');
  await expect(page.getByTestId('pdf-seite')).toHaveAttribute('data-zustand', 'fertig');

  // Bearbeiten
  await k02.getByRole('button', { name: 'Bearbeiten' }).click();
  const dialog = page.getByRole('dialog', { name: /Karte bearbeiten/ });
  await expect(dialog.getByText('Keine Patientendaten eintragen.')).toBeVisible();
  await dialog.getByLabel('Rückseite / Antwort').fill('ca. 25 cm (laut Folie 4)');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(k02.getByText('ca. 25 cm (laut Folie 4)')).toBeVisible();
  await expect(k02.getByText('bearbeitet', { exact: true })).toBeVisible();

  // Ungültige Bearbeitung wird abgewiesen
  const k03 = page.locator('[data-karte="beispiel-gi/k03"]');
  await k03.getByRole('button', { name: /Speichel/ }).click();
  await k03.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('textbox', { name: /Lückentext/ }).fill('Ohne Lücke');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('alert')).toContainText('mindestens eine Lücke');
  await page.getByRole('button', { name: 'Abbrechen' }).click();

  // Verwerfen
  await k03.getByRole('button', { name: 'Verwerfen' }).click();
  await expect(k03).toHaveCount(0);
  await expect(page.getByText('10 Karten warten auf Durchsicht.')).toBeVisible();
});

test('Station komplett annehmen erst nach Durchsicht', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await page.getByRole('link', { name: 'Prüfen', exact: true }).click();
  const magen = page.getByTestId('pruef-station').filter({ hasText: 'Magen' });
  const sammel = magen.getByRole('button', { name: 'Station komplett annehmen' });
  await expect(sammel).toBeDisabled();
  await expect(magen).toContainText('0 von 4 Karten angesehen');
  const karten = magen.getByTestId('pruef-karte');
  for (let i = 0; i < 4; i++) await karten.nth(i).getByRole('button').first().click();
  await expect(sammel).toBeEnabled();
  await sammel.click();
  await expect(page.getByTestId('pruef-station').filter({ hasText: 'Magen' })).toHaveCount(0);
  await expect(page.getByText('8 Karten warten auf Durchsicht.')).toBeVisible();
});
