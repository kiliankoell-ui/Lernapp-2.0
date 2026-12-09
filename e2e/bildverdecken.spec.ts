import type { Locator } from '@playwright/test';
import { test, expect, BEISPIEL_PDF } from './helfer';

// M9: Bild-Verdecken mit Touch/Stift (iPad-Format). 3 Rechtecke = 3 Abfragen.
test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

/** Zieht mit synthetischen Pointer-Events (Finger oder Stift) von (x1,y1) nach (x2,y2), relativ 0–1 zum Element. */
async function ziehe(el: Locator, x1: number, y1: number, x2: number, y2: number, pointerType: 'touch' | 'pen' = 'touch') {
  const box = (await el.boundingBox())!;
  const punkt = (x: number, y: number) => ({ clientX: box.x + x * box.width, clientY: box.y + y * box.height });
  const basis = { pointerId: 7, pointerType, isPrimary: true, bubbles: true, cancelable: true };
  await el.dispatchEvent('pointerdown', { ...basis, ...punkt(x1, y1), buttons: 1 });
  await el.dispatchEvent('pointermove', { ...basis, ...punkt((x1 + x2) / 2, (y1 + y2) / 2), buttons: 1 });
  await el.dispatchEvent('pointermove', { ...basis, ...punkt(x2, y2), buttons: 1 });
  await el.dispatchEvent('pointerup', { ...basis, ...punkt(x2, y2), buttons: 0 });
}

test('Bild-Verdecken: Ausschnitt per Finger, 3 Rechtecke = 3 Abfragen, Lernen läuft durch', async ({ page }) => {
  await page.goto('./#/bibliothek');
  await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
  await expect(page.getByText('„beispiel-unterlage.pdf“ importiert.')).toBeVisible();
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByRole('link', { name: 'Bild-Karte' }).click();

  await expect(page.getByRole('heading', { name: 'Neue Bild-Verdecken-Karte' })).toBeVisible();
  await expect(page.getByTestId('pdf-seite')).toHaveAttribute('data-zustand', 'fertig');
  await ziehe(page.getByTestId('ausschnitt-ebene'), 0.05, 0.05, 0.95, 0.9);
  await page.getByRole('button', { name: 'Ausschnitt übernehmen' }).click();

  const flaeche = page.getByTestId('rechteck-flaeche');
  await expect(flaeche.getByTestId('bild')).toBeVisible();
  await expect.poll(() => flaeche.getByTestId('bild').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);

  await ziehe(flaeche, 0.1, 0.1, 0.4, 0.2);
  await ziehe(flaeche, 0.5, 0.4, 0.8, 0.5, 'pen');
  await page.waitForTimeout(1100); // kurz nach dem Stift gelten Berührungen als Handballen
  await ziehe(flaeche, 0.1, 0.7, 0.3, 0.8);
  await ziehe(flaeche, 0.6, 0.8, 0.605, 0.805); // zu klein → kein Rechteck
  await expect(flaeche.getByTestId('rechteck')).toHaveCount(3);

  // Rechteck 1 verschieben (ziehen auf dem Rechteck)
  const r1 = flaeche.locator('.verdeckung-rahmen').first();
  const vorher = (await r1.boundingBox())!;
  const fb = (await flaeche.boundingBox())!;
  const basis = { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true };
  await r1.dispatchEvent('pointerdown', { ...basis, clientX: vorher.x + 5, clientY: vorher.y + 5, buttons: 1 });
  await flaeche.dispatchEvent('pointermove', { ...basis, clientX: vorher.x + 5 + fb.width * 0.1, clientY: vorher.y + 5, buttons: 1 });
  await flaeche.dispatchEvent('pointerup', { ...basis, clientX: vorher.x + 5 + fb.width * 0.1, clientY: vorher.y + 5 });
  await expect.poll(async () => (await r1.boundingBox())!.x).toBeGreaterThan(vorher.x + fb.width * 0.05);

  await page.getByLabel('Antwort für Rechteck 1').fill('Fundus');
  await page.getByLabel('Antwort für Rechteck 2').fill('Korpus');
  await page.getByLabel('Antwort für Rechteck 3').fill('Antrum');
  await page.getByText('Alle verdecken, eins abfragen').click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status')).toContainText('3 Abfragen');

  // Heute: 3 neue Abfragen
  await page.goto('./#/heute');
  await expect(page.getByTestId('kachel-neu').locator('.zahl')).toHaveText('3');

  // Lernen: drei Runden, je ein Rechteck gefragt, die anderen verdeckt
  await page.goto('./#/lernen');
  const antworten: string[] = [];
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId('verdeckung-frage')).toBeVisible();
    await expect(page.locator('.deckel.zu')).toHaveCount(2);
    await page.getByRole('button', { name: /Aufdecken/ }).tap();
    await expect(page.getByTestId('verdeckung-offen')).toBeVisible();
    antworten.push(await page.getByTestId('antwort').innerText());
    await page.getByRole('button', { name: /^Leicht/ }).tap();
  }
  expect(antworten.sort()).toEqual(['Antrum', 'Fundus', 'Korpus']);
  await expect(page.getByText('3 Karten bewertet.')).toBeVisible();
});

test('Bild-Verdecken: Foto vom Gerät, Rechteck löschen, bearbeiten', async ({ page }) => {
  await page.goto('./#/heute');
  const foto = await page.screenshot(); // beliebiges PNG als „Foto“
  await page.goto('./#/bildkarte/neu');
  await page.getByTestId('bild-datei').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: foto });
  const flaeche = page.getByTestId('rechteck-flaeche');
  await expect.poll(() => flaeche.getByTestId('bild').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await ziehe(flaeche, 0.1, 0.1, 0.3, 0.2);
  await ziehe(flaeche, 0.5, 0.5, 0.7, 0.6);
  await expect(flaeche.getByTestId('rechteck')).toHaveCount(2);
  await page.getByRole('button', { name: 'Rechteck 1 löschen' }).click();
  await expect(flaeche.getByTestId('rechteck')).toHaveCount(1);
  await page.getByLabel('Antwort für Rechteck 1').fill('Pylorus');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status')).toContainText('1 Abfrage');

  await page.goto('./#/karten');
  const zeile = page.getByTestId('browser-karte');
  await expect(zeile).toHaveCount(1);
  await expect(zeile).toContainText('Bild verdecken');
  await zeile.getByRole('link', { name: /Bearbeiten/ }).click();
  await expect(page.getByRole('heading', { name: 'Bild-Karte bearbeiten' })).toBeVisible();
  await expect(page.getByLabel('Antwort für Rechteck 1')).toHaveValue('Pylorus');
  await page.getByLabel('Antwort für Rechteck 1').fill('Pylorus (Magenpförtner)');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page).toHaveURL(/#\/karten/);
  await page.getByLabel('Im Kartentext suchen').fill('magenpfoertner');
  await expect(page.getByTestId('browser-karte')).toHaveCount(1);
});

test('Bild-Verdecken: Stift und Finger erzeugen dieselben Rechtecke, Handballen wird ignoriert', async ({ page }) => {
  await page.goto('./#/heute');
  const foto = await page.screenshot();
  await page.goto('./#/bildkarte/neu');
  await page.getByTestId('bild-datei').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: foto });
  const flaeche = page.getByTestId('rechteck-flaeche');
  await expect.poll(() => flaeche.getByTestId('bild').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  const lage = (i: number) => flaeche.getByTestId('rechteck').nth(i).evaluate((el) => {
    const r = (el.closest('.verdeckung-rahmen') ?? el) as HTMLElement;
    return [r.style.left, r.style.top, r.style.width, r.style.height].join(' ');
  });

  // Gleiche Bewegung mit Finger und Stift → gleiche Rechteck-Maße
  await ziehe(flaeche, 0.1, 0.1, 0.3, 0.2, 'touch');
  await ziehe(flaeche, 0.1, 0.5, 0.3, 0.6, 'pen');
  await expect(flaeche.getByTestId('rechteck')).toHaveCount(2);
  const [finger, stift] = [await lage(0), await lage(1)];
  expect(finger.split(' ')[0]).toBe(stift.split(' ')[0]);   // links
  expect(finger.split(' ').slice(2)).toEqual(stift.split(' ').slice(2)); // Breite, Höhe

  // Stift zeichnet, Handballen liegt gleichzeitig woanders auf → nur ein Rechteck (das vom Stift)
  const box = (await flaeche.boundingBox())!;
  const p = (x: number, y: number) => ({ clientX: box.x + x * box.width, clientY: box.y + y * box.height });
  const stiftB = { pointerId: 21, pointerType: 'pen', isPrimary: true, bubbles: true, cancelable: true };
  const ballen = { pointerId: 22, pointerType: 'touch', isPrimary: false, bubbles: true, cancelable: true };
  await flaeche.dispatchEvent('pointerdown', { ...stiftB, ...p(0.6, 0.1), buttons: 1 });
  await flaeche.dispatchEvent('pointerdown', { ...ballen, ...p(0.7, 0.7), buttons: 1 });
  await flaeche.dispatchEvent('pointermove', { ...ballen, ...p(0.95, 0.95), buttons: 1 });
  await flaeche.dispatchEvent('pointermove', { ...stiftB, ...p(0.8, 0.3), buttons: 1 });
  await flaeche.dispatchEvent('pointerup', { ...ballen, ...p(0.95, 0.95), buttons: 0 });
  await flaeche.dispatchEvent('pointerup', { ...stiftB, ...p(0.8, 0.3), buttons: 0 });
  await expect(flaeche.getByTestId('rechteck')).toHaveCount(3);
  expect((await lage(2)).split(' ')[0]).toMatch(/^6\d(\.\d+)?%$/); // beginnt bei 60 %, nicht beim Handballen
});
