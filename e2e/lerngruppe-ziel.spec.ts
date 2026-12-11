import { test, expect, importiereBeispiel } from './helfer';

// Lerngruppen-Wochenziel (2026-12-10): Gruppe gründen, Stand teilen (Datei), Stand einer anderen Person einlesen.

test('Lerngruppe gründen, Stand teilen und einlesen, Zeile auf Heute', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-09T09:00:00Z') });
  await importiereBeispiel(page, { pdf: false }); // „Heute“ zeigt ohne Karten nur die Begrüßung
  await page.goto('./#/erfolge');
  const bereich = page.getByTestId('lerngruppe');
  await bereich.getByRole('button', { name: 'Gruppe gründen' }).click();
  await bereich.getByLabel('Name der Gruppe').fill('OTA Kurs 24');
  await bereich.getByLabel('Gemeinsames Wochenziel (Karten)').fill('100');
  await bereich.getByLabel('Dein Name in der Gruppe').fill('Kilian');
  await bereich.getByRole('button', { name: 'Gruppe anlegen' }).click();
  await expect(page.getByTestId('lerngruppe-summe')).toHaveText('0 / 100 Karten');

  // Teilen: im Testbrowser ohne Web Share → Datei speichern
  const [download] = await Promise.all([page.waitForEvent('download'), bereich.getByRole('button', { name: 'Meinen Stand teilen' }).click()]);
  expect(download.suggestedFilename()).toBe('lerngruppe-ota-kurs-24-kilian.json');
  const eigene = JSON.parse(await (await download.createReadStream()).toArray().then((t) => Buffer.concat(t).toString('utf8')));
  expect(eigene).toMatchObject({ format: 'ota-lernapp-lerngruppe', gruppe: { name: 'OTA Kurs 24', ziel: 100 }, beitrag: { name: 'Kilian', woche: '2026-12-07', bewertungen: 0 } });
  expect(Object.keys(eigene.beitrag).sort()).toEqual(['bewertungen', 'minuten', 'name', 'stand', 'woche']);

  // Stand von Lena einlesen (gleiche Gruppe)
  const lena = { ...eigene, beitrag: { ...eigene.beitrag, name: 'Lena', bewertungen: 42, minuten: 30 } };
  await page.getByTestId('lerngruppe-datei').setInputFiles({ name: 'lena.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(lena)) });
  await expect(page.getByTestId('lerngruppe-meldung')).toHaveText('Stand von Lena übernommen.');
  await expect(page.getByTestId('lerngruppe-summe')).toHaveText('42 / 100 Karten');
  await expect(page.getByTestId('lerngruppe-mitglieder')).toHaveText(/Kilian \(du\).*Lena/);

  // Eigene Datei und Fremdes werden erkannt
  await page.getByTestId('lerngruppe-datei').setInputFiles({ name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(eigene)) });
  await expect(page.getByTestId('lerngruppe-meldung')).toHaveText('Das ist dein eigener Stand – nichts zu tun.');
  await page.getByTestId('lerngruppe-datei').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"anders"}') });
  await expect(page.getByTestId('lerngruppe-meldung')).toHaveText('Das ist keine Lerngruppen-Datei.');

  await page.goto('./#/heute');
  await expect(page.getByTestId('lerngruppe-zeile')).toContainText('42 von 100 Karten diese Woche');
});

test('Einladung öffnen tritt der Gruppe bei', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-09T09:00:00Z') });
  await page.goto('./#/erfolge');
  const einladung = { format: 'ota-lernapp-lerngruppe', version: 1, gruppe: { id: 'g-1', name: 'Kurs Süd', ziel: 300 },
    beitrag: { name: 'Max', woche: '2026-12-07', bewertungen: 12, minuten: 9, stand: '2026-12-09T08:00:00.000Z' } };
  await page.getByTestId('lerngruppe-datei').setInputFiles({ name: 'e.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(einladung)) });
  await expect(page.getByTestId('lerngruppe-meldung')).toContainText('Du bist der Gruppe „Kurs Süd“ als „Ich“ beigetreten');
  await expect(page.getByTestId('lerngruppe-summe')).toHaveText('12 / 300 Karten');
});
