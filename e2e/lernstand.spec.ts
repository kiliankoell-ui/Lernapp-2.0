import type { Locator, Page } from '@playwright/test';
import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

/** Zellen „neu, aktualisiert, unverändert“ einer Art in der Import-Zusammenfassung */
const zeile = (ergebnis: Locator, art: string) =>
  ergebnis.getByRole('row').filter({ has: ergebnis.page().getByRole('rowheader', { name: art, exact: true }) }).getByRole('cell');

async function geraeteName(page: Page, name: string) {
  await page.goto('./#/einstellungen');
  const feld = page.getByLabel(/Gerätename/);
  await feld.fill(name);
  await feld.blur();
}

async function lerne(page: Page, anzahl: number) {
  await page.goto('./#/lernen');
  for (let i = 0; i < anzahl; i++) {
    await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
    await page.getByRole('button', { name: /^Gut/ }).click();
    await expect(page.getByRole('group', { name: 'Bewertung' })).toHaveCount(0);
  }
}

async function exportiere(page: Page, pfad: string, { mitPdfs = false } = {}): Promise<string> {
  await page.goto('./#/einstellungen');
  if (mitPdfs) await page.getByLabel(/PDFs mit einpacken/).check();
  await page.getByRole('button', { name: 'Lernstand exportieren' }).click();
  await expect(page.getByTestId('export-bereit')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Als Datei speichern' }).click()]);
  await download.saveAs(pfad);
  return download.suggestedFilename();
}

async function importiere(page: Page, pfad: string) {
  await page.goto('./#/einstellungen');
  // Als Buffer übergeben: Pfade mit Sonderzeichen (Testtitel mit „→“) kommen sonst nicht an.
  const { readFileSync } = await import('node:fs');
  await page.getByLabel('Lernstand-Datei wählen').setInputFiles({
    name: pfad.split('/').pop()!, mimeType: pfad.endsWith('.zip') ? 'application/zip' : 'application/json', buffer: readFileSync(pfad),
  });
  return page.getByTestId('import-ergebnis');
}

test('Abgleich A → B → A ohne Verlust und ohne Doppelungen; zweiter Import ändert nichts', async ({ page: a, browser, baseURL }, info) => {
  test.setTimeout(120_000);
  const kontextB = await browser.newContext({ baseURL, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await kontextB.addInitScript(() => localStorage.setItem('ota-ohne-wissen', '1')); // wie im Fixture: keine Wissenspakete
  const fremde: string[] = [];
  kontextB.on('request', (r) => { if (new URL(r.url()).host !== new URL(baseURL!).host) fremde.push(r.url()); });
  const b = await kontextB.newPage();

  // Gerät A
  await importiereBeispiel(a, { pdf: false });
  await nimmAlleAn(a);
  await geraeteName(a, 'Surface');
  await lerne(a, 3);
  const dateiA = await exportiere(a, info.outputPath('a.json'));
  expect(dateiA).toMatch(/^lernstand-surface-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
  await a.goto('./#/heute');
  await expect(a.getByTestId('hinweis-export')).toHaveCount(0); // gerade exportiert

  // Gerät B: importieren, weiterlernen
  await geraeteName(b, 'iPad');
  let ergebnis = await importiere(b, info.outputPath('a.json'));
  await expect(ergebnis).toContainText('Lernstand von „Surface“ übernommen.');
  await expect(zeile(ergebnis, 'Lernereignisse')).toHaveText(['3', '0', '0']);   // neu, aktualisiert, unverändert
  await expect(zeile(ergebnis, 'Karten')).toHaveText(['12', '0', '0']);
  await lerne(b, 2);
  await exportiere(b, info.outputPath('b.json'));

  // Zurück auf A
  ergebnis = await importiere(a, info.outputPath('b.json'));
  await expect(zeile(ergebnis, 'Lernereignisse')).toHaveText(['2', '0', '3']);
  await expect(ergebnis.getByTestId('import-warnung')).toHaveCount(0);
  await expect(a.getByTestId('bestand')).toContainText('12 Karten · 5 Lernereignisse');

  // Zweiter Import ändert nichts
  ergebnis = await importiere(a, info.outputPath('b.json'));
  await expect(zeile(ergebnis, 'Lernereignisse')).toHaveText(['0', '0', '5']);
  await expect(zeile(ergebnis, 'Karten')).toHaveText(['0', '0', '12']);
  await expect(a.getByTestId('bestand')).toContainText('12 Karten · 5 Lernereignisse');

  // Beide Geräte zeigen dieselben Zahlen auf „Heute“
  await a.goto('./#/heute');
  await b.goto('./#/heute');
  for (const kachel of ['kachel-neu', 'kachel-faellig', 'kachel-serie']) {
    await expect(a.getByTestId(kachel)).toHaveText((await b.getByTestId(kachel).textContent())!);
  }
  expect(fremde).toEqual([]);
  await kontextB.close();
});

test('Export mit PDFs als ZIP bringt das PDF auf das andere Gerät', async ({ page: a, browser, baseURL }, info) => {
  await importiereBeispiel(a);
  const name = await exportiere(a, info.outputPath('mit-pdf.zip'), { mitPdfs: true });
  expect(name).toMatch(/\.zip$/);
  const kontextB = await browser.newContext({ baseURL });
  await kontextB.addInitScript(() => localStorage.setItem('ota-ohne-wissen', '1')); // wie im Fixture: keine Wissenspakete
  const b = await kontextB.newPage();
  const ergebnis = await importiere(b, info.outputPath('mit-pdf.zip'));
  await expect(zeile(ergebnis, 'PDFs')).toHaveText(['1', '0', '0']);
  await b.goto('./#/bibliothek');
  await expect(b.getByRole('link', { name: 'beispiel-unterlage' }).first()).toBeVisible();
  await expect(b.getByText('(PDF nicht importiert)')).toHaveCount(0);
  await kontextB.close();
});

test('Kaputter Lernstand wird abgewiesen', async ({ page }) => {
  await page.goto('./#/einstellungen');
  await page.getByLabel('Lernstand-Datei wählen').setInputFiles({ name: 'lernstand-x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"ota-lernapp-lernstand"') });
  await expect(page.getByRole('alert')).toContainText('Der Lernstand wurde nicht importiert.');
  await expect(page.getByRole('alert')).toContainText('keine gültige JSON-Datei');
});

test('Speicherstatus und Alles löschen mit Bestätigung', async ({ page }) => {
  await importiereBeispiel(page);
  await page.goto('./#/einstellungen');
  await expect(page.getByTestId('dauerhaft')).toHaveText(/ja|nein|unbekannt/);
  await expect(page.getByTestId('belegt')).toHaveText(/\d+(,\d)? (KB|MB|GB)/);
  await expect(page.getByTestId('bestand')).toContainText('12 Karten · 0 Lernereignisse · 1 PDFs');

  const knopf = page.getByRole('button', { name: 'Alles löschen' });
  await expect(knopf).toBeDisabled();
  await page.getByLabel(/LÖSCHEN.*eintippen/).fill('löschen');
  await expect(knopf).toBeDisabled();
  await page.getByLabel(/LÖSCHEN.*eintippen/).fill('LÖSCHEN');
  await expect(knopf).toBeEnabled();
  await knopf.click();
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await expect(page.getByText('Noch keine Karten vorhanden.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Noch keine Karten vorhanden.')).toBeVisible();
});
