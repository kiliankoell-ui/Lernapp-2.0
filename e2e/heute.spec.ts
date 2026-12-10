import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// Fester Zeitpunkt: Dienstag, 8. Dezember 2026, 10:00 Uhr (Europe/Berlin).
const START = new Date('2026-12-08T09:00:00Z');

async function lerneKarten(page: import('@playwright/test').Page, anzahl: number, sekundenProKarte: number) {
  await page.goto('./#/lernen');
  for (let i = 0; i < anzahl; i++) {
    await expect(page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ })).toBeVisible();
    await page.clock.fastForward(sekundenProKarte * 1000);
    await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
    await page.getByRole('button', { name: /^Leicht/ }).click();
    await expect(page.getByRole('group', { name: 'Bewertung' })).toHaveCount(0);
  }
}

test('Zahlen auf „Heute“: fällig, neu, Tagesziel, Serie mit Joker, Hinweise', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: START });
  await importiereBeispiel(page, { pdf: false });

  await page.goto('./#/heute');
  await expect(page.getByTestId('hinweis-pruefen')).toContainText('12 Karten warten');
  await expect(page.getByTestId('kachel-neu')).toContainText('0');

  await nimmAlleAn(page);
  await page.goto('./#/heute');
  await expect(page.getByTestId('hinweis-pruefen')).toHaveCount(0);
  await expect(page.getByTestId('kachel-neu')).toContainText('13');         // 12 Karten, ein Lückentext mit 2 Lücken
  await expect(page.getByTestId('kachel-faellig')).toContainText('0');
  await expect(page.getByTestId('kachel-serie')).toContainText('0 Tage');
  await expect(page.getByTestId('hinweis-export')).toHaveCount(0);           // noch nichts gelernt

  // Tag 1: 3 Karten à 40 s = 2 Minuten
  await lerneKarten(page, 3, 40);
  await page.goto('./#/heute');
  await expect(page.getByTestId('kachel-neu')).toContainText('10');
  await expect(page.getByTestId('kachel-ziel')).toContainText('2/10');
  await expect(page.getByTestId('kachel-serie')).toContainText('1 Tag');
  await expect(page.getByTestId('joker')).toContainText('2 von 2');
  await expect(page.getByTestId('hinweis-export')).toContainText('noch nie gesichert');

  // Einstellung „neue Karten pro Tag“ wirkt sofort
  await page.goto('./#/einstellungen');
  await page.getByLabel('Neue Karten pro Tag').fill('5');
  await page.goto('./#/heute');
  await expect(page.getByTestId('kachel-neu')).toContainText('2');

  // Donnerstag (Mittwoch ausgelassen → Joker): neuer Tag, Tagesziel zurückgesetzt
  await page.clock.setSystemTime(new Date('2026-12-10T09:00:00Z'));
  await page.reload();
  await expect(page.getByTestId('kachel-serie')).toContainText('1 Tag');
  await expect(page.getByTestId('kachel-serie')).toContainText('heute noch lernen');
  await expect(page.getByTestId('joker')).toContainText('1 von 2');
  await expect(page.getByTestId('kachel-ziel')).toContainText('0/10');
  await expect(page.getByTestId('kachel-neu')).toContainText('5');

  await lerneKarten(page, 1, 30);
  await page.goto('./#/heute');
  await expect(page.getByTestId('kachel-serie')).toContainText('2 Tage');
  await expect(page.getByTestId('kachel-neu')).toContainText('4');
  await expect(page.getByTestId('kachel-ziel')).toContainText('1/10');
});

test('iPhone: „Lernen“ liegt in der unteren Bildschirmhälfte', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/heute');
  const b = (await page.getByRole('link', { name: 'Lernen', exact: true }).boundingBox())!;
  expect(b.y).toBeGreaterThan(664 / 2);
  expect(b.y + b.height).toBeLessThan(664);
});

test('5-Minuten-Modus endet nach 5 Minuten', async ({ page }) => {
  await page.clock.install({ time: START });
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/heute');
  await page.getByRole('link', { name: 'Nur 5 Minuten' }).click();
  await expect(page.getByText(/noch 5:00|noch 4:5\d/)).toBeVisible();
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.clock.fastForward('05:01');
  await page.getByRole('button', { name: /^Leicht/ }).click();
  await expect(page.getByText('Zeit um!')).toBeVisible();
  await expect(page.getByText('1 Karten bewertet.')).toBeVisible();
});

test('Lernstand mit einem Tipp sichern (Heute)', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.getByRole('button', { name: /^Gut/ }).click();
  await page.goto('./#/heute');
  const hinweis = page.getByTestId('hinweis-export');
  await expect(hinweis).toContainText('noch nie gesichert');
  // Vorbereiten merkt noch keine Sicherung
  await expect(page.getByTestId('schnell-sichern')).toHaveText('Jetzt sichern');
  await page.reload();
  await expect(hinweis).toContainText('noch nie gesichert');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('schnell-sichern').click()]);
  expect(download.suggestedFilename()).toMatch(/^lernstand-.+\.json$/);
  await expect(hinweis).toHaveCount(0);
});
