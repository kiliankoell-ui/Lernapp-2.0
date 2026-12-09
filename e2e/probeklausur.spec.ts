import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// M12: Zeitlimit, Note, Schwächen-Pfad.
test('Probeklausur: überspringen, markieren, Übersicht, Selbstbewertung, Note, Schwächen-Pfad', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/mehr');
  await page.getByRole('link', { name: /^Probeklausur/ }).click();
  await expect(page.getByLabel('Zeitlimit (Minuten)')).toHaveValue('45');
  // nur Freitext-Fragen → alle per Selbstbewertung
  for (const t of ['Lückentext', 'Auswahl', 'Reihenfolge', 'Zuordnung']) await page.getByRole('checkbox', { name: t, exact: true }).uncheck();
  await expect(page.getByTestId('pool')).toContainText('4 passende angenommene Karten');
  await page.getByRole('button', { name: 'Probeklausur starten' }).click();

  await expect(page.getByTestId('frage-nr')).toContainText('Frage 1 von 4');
  await expect(page.getByTestId('restzeit')).toContainText(/4[45]:\d\d/);
  await expect(page.getByRole('button', { name: 'Quelle' })).toHaveCount(0); // keine Hilfen
  await page.getByLabel(/^Deine Antwort/).fill('meine Antwort');
  await page.getByRole('button', { name: '⚑ Markieren' }).click();
  await page.getByRole('button', { name: 'Weiter ›' }).click();
  await expect(page.getByTestId('frage-nr')).toContainText('Frage 2 von 4');
  await page.getByRole('button', { name: 'Überspringen ›' }).click();
  await page.getByRole('button', { name: 'Übersicht' }).click();
  const uebersicht = page.getByTestId('uebersicht');
  await expect(uebersicht.getByRole('button', { name: 'Frage 1, beantwortet, markiert' })).toBeVisible();
  await expect(uebersicht.getByRole('button', { name: 'Frage 2, offen' })).toBeVisible();
  await uebersicht.getByRole('button', { name: /^Frage 1,/ }).click();
  await expect(page.getByLabel(/^Deine Antwort/)).toHaveValue('meine Antwort'); // nichts verloren

  page.once('dialog', (d) => { expect(d.message()).toContain('3 Fragen sind unbeantwortet'); void d.accept(); });
  await page.getByRole('button', { name: 'Abgeben' }).click();

  await expect(page.getByRole('heading', { name: 'Selbstbewertung' })).toBeVisible();
  const zeilen = page.getByTestId('selbstbewertung');
  await expect(zeilen).toHaveCount(4);
  await zeilen.nth(0).getByText('richtig', { exact: true }).click();
  await zeilen.nth(1).getByText('richtig', { exact: true }).click();
  await zeilen.nth(2).getByText('teilweise', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Noch 1 zu bewerten' })).toBeDisabled();
  await zeilen.nth(3).getByText('falsch', { exact: true }).click();
  await page.getByRole('button', { name: 'Auswertung anzeigen' }).click();

  // 2,5 von 4 = 62,5 % → Note 4 (IHK)
  await expect(page.getByTestId('prozent')).toHaveText('62,5 %');
  await expect(page.getByTestId('note')).toHaveText('Note 4');
  await expect(page.getByTestId('stationen').getByRole('progressbar').first()).toBeVisible();
  await expect(page.getByTestId('falsche-fragen').getByRole('listitem')).toHaveCount(2);

  // Keine FSRS-Bewertung: Heute zeigt weiter alle 13 als neu; Schwächen-Pfad hat 2 Karten
  await page.goto('./#/heute');
  await expect(page.getByTestId('kachel-neu').locator('.zahl')).toHaveText('13');
  await page.goto('./#/lernpfad');
  await expect(page.getByTestId('schwaechen')).toContainText('2 Karten');
  await page.getByRole('link', { name: 'Schwächen üben' }).click();
  await expect(page.getByRole('heading', { name: 'Meine Schwächen' })).toBeVisible();
  // jede Karte zweimal „Gut“ → Pfad leer
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: /Aufdecken/ }).click();
    await page.getByRole('button', { name: /^Gut/ }).click();
  }
  await expect(page.getByText('Geschafft!')).toBeVisible();
  await page.goto('./#/lernpfad');
  await expect(page.getByTestId('schwaechen')).toHaveCount(0);
});

test('Probeklausur: Zeitlimit gibt automatisch ab', async ({ page }) => {
  await page.clock.install();
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/probeklausur');
  await page.getByRole('checkbox', { name: 'Frage', exact: true }).uncheck();
  await page.getByLabel('Anzahl Fragen').fill('3');
  await page.getByLabel('Zeitlimit (Minuten)').fill('1');
  await page.getByRole('button', { name: 'Probeklausur starten' }).click();
  await expect(page.getByTestId('restzeit')).toContainText('1:00');
  await page.clock.runFor(30_000);
  await expect(page.getByTestId('restzeit')).toContainText('0:30');
  await page.clock.runFor(31_000);
  // nur automatisch bewertbare Typen → direkt zur Auswertung, unbeantwortet = falsch
  await expect(page.getByTestId('note')).toHaveText('Note 6');
  await expect(page.getByTestId('prozent')).toHaveText('0 %');
  await page.goto('./#/probeklausur');
  await expect(page.getByTestId('verlauf').getByRole('listitem')).toHaveCount(1);
});
