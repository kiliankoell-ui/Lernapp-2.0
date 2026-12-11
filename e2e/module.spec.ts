import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, importiereBeispiel, nimmAlleAn, BEISPIEL_PDF, zuKlein } from './helfer';

const lerntagPlusText = (page: Page, n: number) => page.evaluate((n) => {
  const d = new Date(Date.now() - 4 * 3_600_000);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, n);

// Module und Themen (2026-12-11): Modul → Thema → Stationen; PDF einem Thema zuordnen; Prüfung wählt Themen; Thema lernen.

test('Modul anlegen, Thema zuordnen, gezielt lernen und als Prüfungsstoff wählen', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);

  await page.goto('./#/lernpfad');
  await page.getByLabel('Neues Modul').fill('Modul 4');
  await page.getByRole('button', { name: 'Modul anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Modul 4' })).toBeVisible();
  // Umbenennen direkt am Namen (Befund Kilian 2026-12-11)
  await page.getByRole('button', { name: 'Modul umbenennen: Modul 4' }).click();
  await expect(page.getByTestId('modul-umbenennen').getByLabel('Name des Moduls')).toHaveValue('Modul 4');
  await page.getByTestId('modul-umbenennen').getByLabel('Name des Moduls').fill('Modul 4 – Verdauung');
  await page.getByRole('button', { name: 'Namen speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Modul 4 – Verdauung' })).toBeVisible();
  await page.getByRole('button', { name: 'Modul umbenennen: Modul 4 – Verdauung' }).click();
  await expect(page.getByTestId('modul-umbenennen').getByLabel('Name des Moduls')).toHaveValue('Modul 4 – Verdauung');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByText('Noch kein Thema in diesem Modul.')).toBeVisible();

  // Thema dem Modul zuordnen
  await page.getByRole('link', { name: 'Stationen: Verdauungstrakt – Beispiel' }).click();
  await expect(page.getByTestId('station')).toHaveCount(3);
  await page.getByText('Thema bearbeiten').click();
  await page.getByRole('combobox', { name: 'Modul' }).selectOption({ label: 'Modul 4 – Verdauung' });
  await expect(page.getByTestId('thema-info')).toContainText('Modul: Modul 4 – Verdauung');
  expect(await zuKlein(page)).toEqual([]);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map((v) => v.id)).toEqual([]);

  // Übersicht: Thema unter dem Modul, „Ohne Modul“ gibt es nicht mehr
  await page.getByRole('link', { name: 'Alle Themen' }).click();
  const modul = page.getByTestId('modul').filter({ hasText: 'Modul 4 – Verdauung' });
  await expect(modul.getByTestId('thema')).toContainText('Verdauungstrakt – Beispiel');
  await expect(page.getByRole('heading', { name: 'Ohne Modul' })).toHaveCount(0);
  await page.getByText(/^Modul bearbeiten/).click();
  expect(await zuKlein(page)).toEqual([]);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map((v) => v.id)).toEqual([]);

  // Thema lernen: alle Stationen des Themas
  await modul.getByTestId('thema-lernen').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verdauungstrakt – Beispiel');
  await expect(page.getByText(/0 bewertet von \d+/)).toBeVisible();

  // Prüfung: ganzes Modul als Stoff
  await page.goto('./#/pruefung/neu');
  await page.getByLabel('Titel').fill('Klausur Modul 4');
  await page.getByLabel('Datum').fill(await lerntagPlusText(page, 20));
  await page.getByTestId('stoff').getByLabel(/Modul 4 – Verdauung/).check();
  await expect(page.getByTestId('stoff').getByLabel('Verdauungstrakt – Beispiel')).toBeChecked();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByTestId('pruefung').getByTestId('stoff-bereit')).toHaveText('Stoff bereit: 0 %');
});

test('PDF beim Import einem neuen Thema in einem neuen Modul zuordnen; Vorschläge landen im Thema', async ({ page }) => {
  await page.goto('./#/bibliothek');
  await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
  const zuordnen = page.getByTestId('sp-zuordnen');
  await zuordnen.getByRole('combobox', { name: 'Modul' }).selectOption({ label: 'Neues Modul …' });
  await zuordnen.getByLabel('Name des neuen Moduls').fill('Modul 2');
  await zuordnen.getByRole('combobox', { name: 'Thema' }).selectOption({ label: 'Neues Thema …' });
  await zuordnen.getByLabel('Name des neuen Themas').fill('Verdauung');
  await zuordnen.getByRole('button', { name: 'Zuordnung speichern' }).click();
  await expect(zuordnen).toHaveCount(0);
  await expect(page.getByTestId('pdf-thema')).toContainText('Thema: Verdauung · Modul 2');

  await page.getByRole('link', { name: 'Verdauung', exact: true }).click();
  await expect(page.getByTestId('thema-pdfs')).toContainText('beispiel-unterlage');
  await page.getByRole('link', { name: 'Karten vorschlagen: beispiel-unterlage' }).click();
  await expect(page.getByLabel('Thema (Lernpfad)')).toHaveValue(/^thema\//);
  await page.getByRole('button', { name: /^Alle übernehmen/ }).click();
  await expect(page.getByTestId('uebernahme-meldung')).toBeVisible();

  await page.goto('./#/lernpfad');
  const modul = page.getByTestId('modul').filter({ hasText: 'Modul 2' });
  await expect(modul.getByTestId('thema')).toHaveCount(1);
  await expect(modul.getByTestId('thema')).toContainText('Verdauung');
  await expect(modul.getByTestId('thema')).not.toContainText(' 0 Stationen');
});
