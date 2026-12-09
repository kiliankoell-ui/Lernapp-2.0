import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// M13: Diagramme zeigen die Zahlen des Testdatensatzes.
test('Statistik: Lernzeit, Prognose, Trefferquote, Bestand, Tabellenansicht', async ({ page }) => {
  await page.clock.install();
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  // Uhr anhalten: Nur die vorgespulten 20 s zählen, nicht die echte Wartezeit (langsame CI → sonst 1,1 Min.).
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  // 3 Basic-/Lückentext-Abfragen per Tastatur „Leicht“ bewerten
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: /Aufdecken|Auflösen/ }).click();
    await page.clock.runFor(20_000); // 20 s Lernzeit je Karte
    await page.getByRole('button', { name: /^Leicht/ }).click();
    await expect(page.getByRole('group', { name: 'Bewertung' })).toHaveCount(0);
  }
  await page.clock.resume();
  await page.goto('./#/mehr');
  await page.getByRole('link', { name: /^Statistik/ }).click();

  const lernzeit = page.getByTestId('diagramm-lernzeit');
  await expect(lernzeit.locator('figcaption')).toContainText('letzte 30 Tage');
  await expect(lernzeit.locator('.ziellinie')).toHaveCount(1);
  await expect(lernzeit.getByText('Tagesziel 10 Min.')).toBeVisible();
  await expect(lernzeit.locator('.marke')).toHaveCount(1); // nur heute gelernt
  await expect(lernzeit.locator('.marke')).toHaveAttribute('data-wert', '1'); // 3 × 20 s

  // Prognose: die 3 gelernten Abfragen sind in den nächsten Tagen fällig (Leicht → einige Tage)
  const werte = await page.getByTestId('diagramm-prognose').locator('.marke').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-wert'))));
  expect(werte.reduce((a, b) => a + b, 0)).toBe(3);

  // Bestand: 10 neu, 3 in Wiederholung (noch nicht „sicher“, da gerade erst gelernt? – Leicht ergibt Review)
  const bestand = page.getByTestId('diagramm-bestand');
  await expect(bestand.locator('[data-stufe="neu"]')).toHaveAttribute('data-wert', '10');
  const review = await bestand.locator('[data-stufe="wiederholung"], [data-stufe="sicher"]').evaluateAll((els) => els.reduce((s, e) => s + Number(e.getAttribute('data-wert')), 0));
  expect(review).toBe(3);
  await expect(bestand.getByRole('list', { name: 'Legende' }).getByRole('listitem')).toHaveCount(4);

  // Noch keine Wiederholungen, keine Klausur
  await expect(page.getByText('Trefferquote: noch keine Wiederholungen.')).toBeVisible();
  await expect(page.getByText('Probeklausuren: noch kein Versuch.')).toBeVisible();

  // Tabellenansicht
  await page.getByText('Als Tabelle').first().click();
  await expect(page.locator('.diagramm-tabelle table').first().getByRole('row')).toHaveCount(31);

  // Hover-Tooltip
  await lernzeit.locator('.treffzone').last().hover();
  await expect(lernzeit.locator('.diagramm-tipp')).toContainText('Min.');
});
