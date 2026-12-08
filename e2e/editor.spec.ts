import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

test('Karte aus markiertem Folientext erstellen, Lücke per Antippen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await importiereBeispiel(page);
  await page.goto('./#/bibliothek');
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByLabel('Seite', { exact: true }).fill('18');
  await page.getByRole('button', { name: 'Springen' }).click();
  await page.getByRole('link', { name: 'Neue Karte' }).click();

  await expect(page.getByRole('heading', { name: 'Neue Karte' })).toBeVisible();
  const panel = page.getByTestId('folien-panel');
  await expect(panel.getByText('Folie 18')).toBeVisible();
  await expect(panel.getByTestId('textebene').getByText('Hier steht der Inhalt von Folie 18 (Magen).')).toBeAttached();

  // Text auf der Folie markieren (wie mit Finger/Maus) und in die Vorderseite übernehmen
  await panel.getByTestId('textebene').getByText('Hier steht der Inhalt von Folie 18 (Magen).').evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = document.getSelection()!;
    s.removeAllRanges();
    s.addRange(r);
  });
  await expect(panel.getByTestId('markiert')).toContainText('Hier steht der Inhalt');
  await page.getByText('Lückentext', { exact: true }).click();
  await panel.getByRole('button', { name: '→ Vorderseite' }).click();
  await expect(page.getByRole('textbox', { name: /^Lückentext/ })).toHaveValue('Hier steht der Inhalt von Folie 18 (Magen).');

  // Wort antippen → Lücke
  await page.getByTestId('luecken-tipper').getByRole('button', { name: 'Magen', exact: true }).click();
  await expect(page.getByRole('textbox', { name: /^Lückentext/ })).toHaveValue('Hier steht der Inhalt von Folie 18 ({{c1::Magen}}).');
  await expect(page.getByTestId('editor-vorschau')).toContainText('Lückentext · Folie 18');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status')).toContainText('Karte gespeichert');

  // Im Kartenbrowser: von Hand, angenommen, Station „Eigene Karten › Allgemein“
  await page.goto('./#/karten');
  await page.getByLabel('Im Kartentext suchen').fill('inhalt folie 18');
  const zeile = page.getByTestId('browser-karte');
  await expect(zeile).toHaveCount(1);
  await expect(zeile).toContainText('von Hand');
  await expect(zeile).toContainText('angenommen');
  await expect(zeile).toContainText('Eigene Karten › Allgemein');
});

test('Kartenbrowser: Suche, Filter und Sammelaktionen', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await page.getByRole('link', { name: 'Mehr', exact: true }).click();
  await page.getByRole('link', { name: /^Karten/ }).click();
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('12 von 12 Karten');
  await page.getByLabel('Im Kartentext suchen').fill('oesophagus');
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('1 von 12 Karten');
  await page.getByLabel('Im Kartentext suchen').fill('');
  await page.getByLabel('Typ').selectOption({ label: 'Auswahl' });
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('2 von 12 Karten');
  await page.getByRole('button', { name: 'Alle 2 auswählen' }).click();
  await page.getByTestId('sammelaktionen').getByLabel('Ziel-Station').selectOption({ label: 'Magen' });
  await page.getByRole('button', { name: 'Station ändern' }).click();
  await expect(page.getByRole('status')).toContainText('2 Karten verschoben.');
  await page.getByLabel('Typ').selectOption({ label: 'alle' });
  await page.getByLabel('hat Widerspruch').check();
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('1 von 12 Karten');
  await page.getByLabel('hat Widerspruch').uncheck();
  await page.getByLabel('Station').first().selectOption({ label: 'Magen' });
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('5 von 12 Karten');
  await page.getByRole('button', { name: 'Alle 5 auswählen' }).click();
  await page.getByRole('button', { name: 'Verwerfen' }).click();
  await page.getByLabel('Status').selectOption({ label: 'verworfen' });
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('5 von 12 Karten');
});

test('Rückgängig nimmt die letzte Bewertung zurück', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  const erste = await page.getByTestId('lernkarte').innerText();
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.getByRole('button', { name: /^Leicht/ }).click();
  await expect(page.getByText('1 bewertet')).toBeVisible();
  await expect(page.getByTestId('lernkarte')).not.toHaveText(erste);
  await page.getByRole('button', { name: 'Letzte Bewertung zurücknehmen' }).click();
  await expect(page.getByText('0 bewertet')).toBeVisible();
  await expect(page.getByTestId('lernkarte')).toHaveText(erste);
  await expect(page.getByRole('button', { name: 'Letzte Bewertung zurücknehmen' })).toHaveCount(0);
  await page.goto('./#/heute');
  await expect(page.getByTestId('kachel-neu')).toContainText('13');
  await page.goto('./#/einstellungen');
  await expect(page.getByTestId('bestand')).toContainText('2 Lernereignisse'); // Bewertung + Storno, nichts gelöscht
});
