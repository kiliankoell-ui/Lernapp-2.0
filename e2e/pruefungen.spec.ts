import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

/** Datum JJJJ-MM-TT relativ zum heutigen Lerntag (beginnt um 4 Uhr) im Browser. */
const lerntagPlus = (page: Page, n: number) => page.evaluate((n) => {
  const d = new Date(Date.now() - 4 * 3_600_000);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, n);

// M11: Empfehlung stimmt, „übernehmen“ wirkt auf Heute, .ics ist gültig, Ergebnis wird angemahnt.
test('Prüfungskalender: Countdown, Stoff bereit, Lernplan, .ics', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/mehr');
  await page.getByRole('link', { name: /^Prüfungen/ }).click();
  await page.getByRole('link', { name: 'Neue Prüfung' }).click();

  await page.getByLabel('Titel').fill('Klausur Darm');
  await page.getByLabel('Datum').fill(await lerntagPlus(page, 3));
  await page.getByLabel('Uhrzeit (optional)').fill('08:30');
  await page.getByLabel('Ort (optional)').fill('Raum 3');
  await page.getByTestId('stoff').getByText('Einzelne Stationen', { exact: true }).click();
  await page.getByTestId('stoff').getByLabel('Dünn- und Dickdarm').check();
  await page.getByRole('button', { name: 'Speichern' }).click();

  const eintrag = page.getByTestId('pruefung');
  await expect(eintrag).toHaveCount(1);
  await expect(eintrag.getByTestId('countdown')).toHaveText('in 3 Tagen');
  await expect(eintrag.getByTestId('stoff-bereit')).toHaveText('Stoff bereit: 0 %');
  // 4 neue Abfragen im Stoff, Einführung heute und morgen (bis 2 Tage vorher) → 2 pro Tag
  await expect(eintrag.getByTestId('lernplan')).toContainText('Empfohlen: 2 neue pro Tag');

  const download = page.waitForEvent('download');
  await eintrag.getByRole('button', { name: 'In Kalender (.ics)' }).click();
  const datei = await download;
  expect(datei.suggestedFilename()).toMatch(/^pruefung-\d{4}-\d{2}-\d{2}\.ics$/);
  const ics = readFileSync((await datei.path())!, 'utf8');
  expect(ics).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  expect(ics).toContain('SUMMARY:Klausur Darm');
  expect(ics).toContain('LOCATION:Raum 3');
  expect(ics).toMatch(/DTSTART:\d{8}T083000/);
  expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);

  // Heute: Countdown und Empfehlung; übernehmen setzt das Tageskontingent
  await page.getByRole('link', { name: 'Heute', exact: true }).click();
  const karte = page.getByTestId('naechste-pruefung');
  await expect(karte).toContainText('Klausur Darm');
  await expect(karte.getByTestId('countdown')).toHaveText('in 3 Tagen');
  // Prüfungsmodus (≤ 7 Tage): neue Karten nur noch aus dem Stoff – die 4 Darm-Abfragen statt aller 13
  await expect(page.getByTestId('pruefungsmodus')).toContainText('In 3 Tagen: Klausur Darm');
  await expect(page.getByTestId('kachel-neu').locator('.zahl')).toHaveText('4');
  await karte.getByRole('button', { name: 'übernehmen' }).click();
  await expect(karte.getByText('✓ übernommen')).toBeVisible();
  await expect(page.getByTestId('kachel-neu').locator('.zahl')).toHaveText('2');

  // Lernen: die neuen Karten kommen aus dem Prüfungsstoff (Darm)
  await page.goto('./#/lernen');
  await expect(page.getByTestId('lernkarte')).toContainText(/Dünndarm|Vitamin B12/);
});

test('Vergangene Prüfung ohne Ergebnis wird auf Heute angemahnt', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await page.goto('./#/pruefung/neu');
  await page.getByLabel('Titel').fill('Zwischenprüfung');
  await page.getByLabel('Art').selectOption('zwischenpruefung');
  await page.getByLabel('Datum').fill(await lerntagPlus(page, -2));
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByTestId('countdown')).toHaveText('vor 2 Tagen');

  await page.goto('./#/heute');
  const hinweis = page.getByTestId('hinweis-ergebnis');
  await expect(hinweis).toContainText('Wie lief „Zwischenprüfung“?');
  await hinweis.click();
  await page.getByLabel(/^Ergebnis/).fill('2,3');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByTestId('pruefung')).toContainText('Ergebnis: 2,3');
  await page.goto('./#/heute');
  await expect(page.getByTestId('hinweis-ergebnis')).toHaveCount(0);
});

test('Tägliche Erinnerung als Kalendertermin', async ({ page }) => {
  await page.goto('./#/einstellungen');
  const b = page.getByTestId('erinnerung');
  await b.getByLabel('Uhrzeit').fill('07:30');
  await b.getByLabel('Nur Montag bis Freitag').check();
  const [download] = await Promise.all([page.waitForEvent('download'), b.getByRole('button', { name: 'Erinnerung in den Kalender' }).click()]);
  expect(download.suggestedFilename()).toBe('lern-erinnerung.ics');
  const text = Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8');
  expect(text).toMatch(/DTSTART:\d{8}T073000/);
  expect(text).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
  expect(text).toContain('DURATION:PT10M');
  await expect(page.getByTestId('erinnerung-fertig')).toBeVisible();
});
