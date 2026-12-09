import { test, expect, BEISPIEL_PDF } from './helfer';

// M7: Aus dem Test-PDF entstehen die erwarteten Vorschläge je Regel, Fußzeile und Dublette sind weg,
// Widerspruch erkannt (Abnahmekriterium Phase 2 Nr. 3: korrekte Seitenangaben).
test('Regel-Import: Vorschläge aus dem PDF in die Prüf-Warteschlange', async ({ page }) => {
  await page.goto('./#/bibliothek');
  await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
  await expect(page.getByText('„beispiel-unterlage.pdf“ importiert.')).toBeVisible();
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByRole('link', { name: 'Karten vorschlagen' }).click();

  await expect(page.getByRole('heading', { name: 'Vorschläge (21)' })).toBeVisible();
  const gruppe = (r: string) => page.locator(`[data-testid="regel-gruppe"][data-regel="${r}"]`).getByTestId('vorschlag');
  await expect(gruppe('pfeil')).toHaveCount(6);
  await expect(gruppe('klammer')).toHaveCount(6);
  await expect(gruppe('steckbrief')).toHaveCount(4);
  await expect(gruppe('aufzaehlung')).toHaveCount(1);
  await expect(gruppe('reihenfolge')).toHaveCount(2);
  await expect(gruppe('frage')).toHaveCount(2);
  await expect(gruppe('steckbrief').first()).toContainText('Länge des Ösophagus: 25–30 cm');
  await expect(gruppe('steckbrief').first()).toContainText('S. 24, 26');
  await expect(page.getByText('Kurs ATA/OTA L 25')).toHaveCount(0);
  await expect(page.getByTestId('dubletten')).toContainText('Seite 26 gleicht Seite 24');
  await expect(page.getByTestId('widersprueche')).toContainText('Länge des Ösophagus: „Länge: 25–30 cm“ (S. 24) ↔ „Länge: 30 cm“ (S. 27)');
  // S. 1–20 und 21–31 haben verschiedene Fußzeilen → zwei Foliensätze (Phase 3, B3)
  await expect(page.getByTestId('abschnitte').getByRole('listitem')).toHaveCount(4);
  await expect(page.getByTestId('foliensatz')).toHaveCount(2);

  // „Warum?“ zeigt Regel und Quellzeile
  const erster = gruppe('steckbrief').first();
  await erster.getByText('Warum?').click();
  await expect(erster.getByTestId('warum')).toContainText('Regel: Steckbrief „Feld: Wert“');
  await expect(erster.getByTestId('warum')).toContainText('„Länge: 25–30 cm“');

  // Umkehrung abschalten → weniger Vorschläge
  await page.getByLabel('Begriffspaare auch umgekehrt abfragen').click();
  await expect(page.getByRole('heading', { name: 'Vorschläge (15)' })).toBeVisible();
  await page.getByLabel('Begriffspaare auch umgekehrt abfragen').click();
  await expect(page.getByRole('heading', { name: 'Vorschläge (21)' })).toBeVisible();

  // Grenze verschieben
  await page.getByTestId('abschnitte').getByRole('listitem').nth(2).getByRole('button', { name: 'Beginn eine Seite später' }).click();
  await expect(page.getByTestId('abschnitte')).toContainText('S. 23–27');

  // „Ähnliche verwerfen“ wählt alle Vorschläge derselben Regel aus demselben Abschnitt ab, „Alle“ wieder an
  await gruppe('pfeil').first().getByRole('button', { name: 'Ähnliche verwerfen' }).click();
  await expect(page.getByRole('button', { name: 'Ausgewählte übernehmen (15)' })).toBeVisible();
  for (let i = 0; i < 6; i++) await expect(gruppe('pfeil').nth(i).getByRole('checkbox')).not.toBeChecked();
  await page.locator('[data-testid="regel-gruppe"][data-regel="pfeil"]').getByRole('button', { name: 'Alle', exact: true }).click();

  // Eine Karte abwählen, Rest übernehmen
  await gruppe('frage').nth(1).getByRole('checkbox').uncheck();
  await page.getByRole('button', { name: 'Ausgewählte übernehmen (20)' }).click();
  await expect(page.getByTestId('uebernahme-meldung')).toContainText('20 Karten in die Prüf-Warteschlange gelegt. 1 Widerspruch markiert. 6 Begriffe im Glossar.');
  await expect(page.getByText('✓ schon übernommen').first()).toBeVisible();
  await page.getByRole('button', { name: 'Alle übernehmen (1)' }).click();
  await expect(page.getByTestId('uebernahme-meldung')).toContainText('1 Karte in die Prüf-Warteschlange gelegt.');

  await page.getByRole('link', { name: 'Jetzt prüfen →' }).click();
  await expect(page.getByText('21 Karten warten auf Durchsicht.')).toBeVisible();
  const laenge = page.getByTestId('pruef-karte').filter({ hasText: 'Länge des Ösophagus: 30 cm' });
  await laenge.getByRole('button').first().click();
  await expect(page.getByTestId('konflikt')).toContainText('Widerspruch in den Unterlagen: Länge des Ösophagus');
});
