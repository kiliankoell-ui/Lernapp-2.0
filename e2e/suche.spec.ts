import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// M10: „oesophagus“ findet „Ösophagus“ in Karten und Folien; Folientreffer öffnet die Folie mit Markierung.
test('Volltextsuche: oesophagus findet Ösophagus in Karten und Folien', async ({ page }) => {
  await importiereBeispiel(page);
  await page.getByRole('link', { name: 'Suchen' }).click();
  await page.getByLabel('Suchbegriff').fill('oesophagus');

  const karten = page.getByTestId('treffer-karten');
  await expect(karten.getByRole('listitem').first()).toBeVisible();
  await expect(karten.locator('mark').first()).toHaveText(/Ösophagus/);
  const folien = page.getByTestId('treffer-folien');
  await expect(folien.getByRole('listitem').first()).toContainText('Folie');
  await expect(folien.locator('mark').first()).toHaveText(/Ösophagus/);

  // Tippfehler und Präfix
  await page.getByLabel('Suchbegriff').fill('osophagus');
  await expect(page.getByTestId('treffer-karten').getByRole('listitem').first()).toBeVisible();

  await page.getByLabel('Suchbegriff').fill('oesophagus');
  await folien.getByRole('link').first().click();
  await expect(page).toHaveURL(/#\/dokument\/.+seite=\d+.*suche=oesophagus/);
  await expect(page.getByTestId('pdf-seite')).toHaveAttribute('data-zustand', 'fertig');
  await expect(page.getByTestId('textebene').locator('.treffer').first()).toBeAttached();
});

test('Glossar: alphabetisch, beidseitig suchbar, als Karte', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await page.getByLabel('PDF-Datei wählen').setInputFiles('testdaten/beispiel-unterlage.pdf');
  await expect(page.getByText('„beispiel-unterlage.pdf“ importiert.')).toBeVisible();
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByRole('link', { name: 'Karten vorschlagen' }).click();
  await page.getByRole('button', { name: /^Alle übernehmen/ }).click();
  await expect(page.getByTestId('uebernahme-meldung')).toContainText('6 Begriffe im Glossar');

  await page.getByRole('link', { name: 'Mehr', exact: true }).click();
  await page.getByRole('link', { name: /^Glossar/ }).click();
  const eintraege = page.getByTestId('glossar-eintrag');
  await expect(eintraege).toHaveCount(6);
  const erste = await eintraege.locator('strong').allInnerTexts();
  expect(erste).toEqual([...erste].sort((a, b) => a.localeCompare(b, 'de')));

  await page.getByLabel('Glossar durchsuchen').fill('oesoph');      // Fachbegriff-Seite
  await expect(eintraege).toHaveCount(1);
  await page.getByLabel('Glossar durchsuchen').fill('speiseroehre'); // deutsche Seite
  await expect(eintraege).toHaveCount(1);
  await expect(eintraege).toContainText('Speiseröhre – Ösophagus');
  await eintraege.getByRole('link', { name: 'als Karte' }).click();
  await expect(page.getByRole('heading', { name: 'Neue Karte' })).toBeVisible();
  await expect(page.getByLabel('Vorderseite / Frage')).toHaveValue('Speiseröhre');
  await expect(page.getByLabel('Rückseite / Antwort')).toHaveValue('Ösophagus');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status')).toContainText('Karte gespeichert');

  // Globale Suche findet den Glossar-Eintrag
  await page.getByRole('link', { name: 'Suchen' }).click();
  await page.getByLabel('Suchbegriff').fill('speiseroehre');
  await expect(page.getByTestId('treffer-glossar')).toContainText('Speiseröhre – Ösophagus');
});

// Glossar-Pflege (2026-12-10): Annehmen einer Begriffspaar-Karte füllt das Glossar; Einträge von Hand anlegen/ändern/löschen.
test('Glossar: aus angenommenen Karten, hinzufügen, bearbeiten, löschen', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/glossar');
  const eintraege = page.getByTestId('glossar-eintrag');
  await expect(eintraege).toHaveCount(1);
  await expect(eintraege).toContainText('Speiseröhre – Ösophagus');

  await page.getByRole('button', { name: 'Eintrag hinzufügen' }).click();
  await page.getByLabel('Deutsch', { exact: true }).fill('Leber');
  await page.getByLabel('Fachbegriff', { exact: true }).fill('Heper');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(eintraege).toHaveCount(2);

  const leber = eintraege.filter({ hasText: 'Leber' });
  await leber.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Fachbegriff', { exact: true }).fill('Hepar');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(eintraege.filter({ hasText: 'Leber – Hepar' })).toHaveCount(1);

  page.once('dialog', (d) => void d.accept());
  await eintraege.filter({ hasText: 'Leber' }).getByRole('button', { name: 'Löschen' }).click();
  await expect(eintraege).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId('glossar-eintrag')).toHaveCount(1);
});
