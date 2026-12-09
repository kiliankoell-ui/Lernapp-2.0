import { readFileSync } from 'node:fs';
import { test, expect, BEISPIEL_PAKET, BEISPIEL_PDF } from './helfer';

// M18: 8 Kompetenzschwerpunkte als Gerüst.

const kachel = (page: import('@playwright/test').Page, nr: number) => page.locator(`[data-testid="sp-kachel"][data-sp="${nr}"]`);

test('Ausbildung: 8 SP sichtbar; Paket mit schwerpunkte; PDF und Regel-Import übernehmen den SP', async ({ page }) => {
  await page.goto('./#/mehr');
  await page.getByRole('link', { name: /Ausbildung/ }).click();
  await expect(page.getByTestId('sp-kachel')).toHaveCount(8);
  for (const t of ['Schriftliche Prüfung', 'Mündliche Prüfung', 'Nur im praktischen Teil (dort zusammen mit allen SP)']) {
    await expect(page.getByRole('heading', { name: t })).toBeVisible();
  }
  await expect(kachel(page, 3)).toContainText('Noch keine Unterlagen');

  // Kartenpaket mit schwerpunkte (Lernpfad SP 2)
  const paket = JSON.parse(readFileSync(BEISPIEL_PAKET, 'utf8'));
  paket.lernpfad.schwerpunkte = [2];
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles({ name: 'sp.kartenpaket.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(paket)) });
  await expect(page.getByText('„Beispielpaket Verdauung (erfunden)“ importiert.')).toBeVisible();
  await page.goto('./#/ausbildung');
  await expect(kachel(page, 2).getByTestId('sp-zahlen')).toHaveText('12 Karten · 0 % sicher');
  await expect(kachel(page, 2)).toContainText('Verdauungstrakt – Beispiel');
  await page.goto('./#/lernpfad');
  await expect(page.getByTestId('lernpfad-sp').first()).toContainText('SP 2 Diagnostik und Therapie');

  // „PDF zuordnen“ bei SP 8 → Bibliothek mit Vorwahl → nach dem Import SP bestätigen
  await page.goto('./#/ausbildung');
  await kachel(page, 8).getByRole('link', { name: 'PDF zuordnen' }).click();
  await expect(page.getByTestId('sp-vorwahl')).toContainText('SP 8');
  await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
  const zuordnen = page.getByTestId('sp-zuordnen');
  await expect(zuordnen.getByLabel(/SP 8 Hygiene/)).toBeChecked();
  await zuordnen.getByLabel(/SP 5 Recht/).check();
  await zuordnen.getByRole('button', { name: 'Zuordnung speichern' }).click();
  await expect(zuordnen).toHaveCount(0);
  await expect(page.getByRole('listitem').filter({ hasText: 'beispiel-unterlage.pdf' })).toContainText('SP 5, SP 8');

  // Regel-Import: neuer Lernpfad übernimmt die SP des PDFs
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByRole('link', { name: 'Karten vorschlagen' }).click();
  await expect(page.getByRole('heading', { name: /^Vorschläge/ })).toBeVisible();
  const wahl = page.getByTestId('sp-wahl');
  await expect(wahl.getByLabel(/SP 8 Hygiene/)).toBeChecked();
  await expect(wahl.getByLabel(/SP 5 Recht/)).toBeChecked();
  await page.getByRole('button', { name: /^Alle übernehmen/ }).click();
  await expect(page.getByTestId('uebernahme-meldung')).toBeVisible();
  await page.goto('./#/ausbildung');
  await expect(kachel(page, 8).getByTestId('sp-zahlen')).toContainText('21 Karten');
  await expect(kachel(page, 5)).toContainText('beispiel-unterlage');
});

test('SP-Detail: Lernpfad und einzelne Station zuordnen', async ({ page }) => {
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles(BEISPIEL_PAKET);
  await expect(page.getByText('„Beispielpaket Verdauung (erfunden)“ importiert.')).toBeVisible();
  await page.goto('./#/ausbildung');
  await page.getByRole('link', { name: 'SP 1 – Details und Zuordnung' }).click();
  await expect(page.getByTestId('sp-langtitel')).toHaveText('Berufsbezogene Aufgaben im ambulanten und stationären Bereich eigenverantwortlich planen und strukturiert ausführen');
  const pfad = page.getByTestId('sp-lernpfad');
  // Gesteuerte Schalter: Zustand kommt erst nach dem Speichern zurück → klicken, dann warten
  await pfad.getByLabel('Verdauungstrakt – Beispiel').click();
  await expect(pfad.getByLabel('Verdauungstrakt – Beispiel')).toBeChecked();
  await pfad.getByText(/Einzelne Stationen/).click();
  await expect(pfad.getByText('Einzelne Stationen (3 von 3)')).toBeVisible();
  await pfad.getByLabel('Magen').click();
  await expect(pfad.getByLabel('Magen')).not.toBeChecked();
  await expect(pfad.getByText('Einzelne Stationen (2 von 3)')).toBeVisible();
  await expect(pfad.getByText('eigene Zuordnung')).toBeVisible();
  await page.goto('./#/ausbildung');
  await expect(kachel(page, 1)).toContainText('Verdauungstrakt – Beispiel');
  await expect(kachel(page, 1).getByTestId('sp-zahlen')).not.toContainText('12 Karten');
});

test('Prüfungskalender: schriftliche Prüfung mit drei Klausuren und SP-Stoff', async ({ page }) => {
  const paket = JSON.parse(readFileSync(BEISPIEL_PAKET, 'utf8'));
  paket.lernpfad.schwerpunkte = [2];
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles({ name: 'sp.kartenpaket.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(paket)) });
  await expect(page.getByText('„Beispielpaket Verdauung (erfunden)“ importiert.')).toBeVisible();

  await page.goto('./#/pruefung/neu');
  await page.getByLabel('Art').selectOption('staatlich_schriftlich');
  const sp = page.getByTestId('pruefung-sp');
  await expect(sp.getByLabel(/SP 1 /)).toBeChecked();
  await expect(sp.getByLabel(/SP 2 /)).not.toBeChecked();
  await page.getByLabel('Datum', { exact: true }).fill('2027-05-03');
  await page.getByLabel('Datum Klausur 2').fill('2027-05-05');
  await page.getByLabel('Datum Klausur 3').fill('2027-05-07');
  await page.getByRole('button', { name: 'Speichern' }).click();

  const eintraege = page.getByTestId('pruefung');
  await expect(eintraege).toHaveCount(3);
  await expect(eintraege.nth(0)).toContainText('Schriftliche Prüfung – Klausur 1');
  await expect(eintraege.nth(0)).toContainText('SP 1');
  await expect(eintraege.nth(1)).toContainText('Klausur 2');
  await expect(eintraege.nth(2)).toContainText('SP 5, SP 8');
  // Klausur 2 = SP 2 → Stoff = Lernpfad mit SP 2
  await expect(eintraege.nth(1).getByTestId('stoff-bereit')).toHaveText('Stoff bereit: 0 %');
  await expect(eintraege.nth(0).getByTestId('stoff-bereit')).toHaveCount(0);
});
