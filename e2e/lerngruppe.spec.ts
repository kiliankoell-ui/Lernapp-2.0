import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// Lerngruppe ohne Server (Phase 3, M21): Paket aus Browser A in Browser B → Warteschlange mit Autor, kein Lernstand.

test('Geteiltes Paket A → B: Warteschlange zeigt Autor, Quelle „nicht vorhanden“, kein Lernstand im Paket', async ({ page: a, browser, baseURL }, info) => {
  test.setTimeout(120_000);
  await importiereBeispiel(a);
  await nimmAlleAn(a);
  await a.goto('./#/einstellungen');
  const name = a.getByLabel(/Gerätename/);
  await name.fill('Anna');
  await name.blur();
  // etwas lernen: Lernereignisse dürfen nicht ins Paket
  await a.goto('./#/lernen');
  await a.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await a.getByRole('button', { name: /^Gut/ }).click();

  await a.goto('./#/karten');
  // ganzer Lernpfad: Titel wird vorgeschlagen
  await a.getByText('Ganzen Lernpfad teilen').click();
  const pfadWahl = a.getByTestId('lernpfad-teilen').getByLabel('Lernpfad');
  await pfadWahl.selectOption({ index: 1 });
  const pfadTitel = (await pfadWahl.locator('option:checked').textContent())!;
  await a.getByRole('button', { name: 'Lernpfad als Kartenpaket teilen' }).click();
  const bereich = a.getByTestId('teilen-bereich');
  await expect(bereich.getByLabel('Titel des Pakets')).toHaveValue(pfadTitel);
  await expect(bereich.getByTestId('teilen-hinweis')).toHaveText('Nur eigene Karten teilen. Folieninhalte der Schule nicht weitergeben, wenn das nicht erlaubt ist.');
  await expect(bereich.getByLabel(/^Autor/)).toHaveValue('Anna');
  const axe = await new AxeBuilder({ page: a }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await bereich.getByRole('button', { name: 'Abbrechen' }).click();

  // Auswahl im Browser teilen
  await a.getByRole('button', { name: /^Alle \d+ auswählen$/ }).click();
  await a.getByTestId('sammelaktionen').getByRole('button', { name: 'Als Kartenpaket teilen' }).click();
  await bereich.getByLabel('Titel des Pakets').fill('Lerngruppe GI');
  await bereich.getByRole('button', { name: 'Paket erzeugen' }).click();
  await expect(bereich.getByTestId('teilen-bereit')).toContainText(/Bereit: lerngruppe-gi\.kartenpaket\.(json|zip)/);
  const [download] = await Promise.all([a.waitForEvent('download'), bereich.getByRole('button', { name: 'Als Datei speichern' }).click()]);
  const dateiname = download.suggestedFilename();
  const pfad = info.outputPath(dateiname);
  await download.saveAs(pfad);
  const bytes = readFileSync(pfad);
  const text = dateiname.endsWith('.zip')
    ? strFromU8(Object.values(unzipSync(new Uint8Array(bytes)))[0]!)
    : bytes.toString('utf8');
  const paket = JSON.parse(text);
  expect(paket.format).toBe('ota-lernapp-kartenpaket');
  expect(paket.paket.autor).toBe('Anna');
  expect(Object.keys(paket).sort()).toEqual(['format', 'karten', 'konflikte', 'lernpfad', 'paket', 'version']);
  expect(text).not.toMatch(/lernereignis|schwaeche|bewertung|"status"|aufnahme|%PDF/i);

  // Gerät B: ohne PDF
  const kontextB = await browser.newContext({ baseURL, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await kontextB.addInitScript(() => localStorage.setItem('ota-ohne-wissen', '1')); // wie im Fixture: keine Wissenspakete
  const b = await kontextB.newPage();
  await b.goto('./#/bibliothek');
  await b.getByLabel('Kartenpaket-Datei wählen').setInputFiles({
    name: dateiname, mimeType: dateiname.endsWith('.zip') ? 'application/zip' : 'application/json', buffer: bytes,
  });
  await expect(b.getByText('„Lerngruppe GI“ importiert.')).toBeVisible();
  await expect(b.getByText(/von Anna/).first()).toBeVisible();
  await b.goto('./#/pruefen');
  await expect(b.getByTestId('pruef-autor').first()).toHaveText(' · von Anna');
  const mitQuelle = b.getByTestId('pruef-karte').first();
  await mitQuelle.getByRole('button').first().click();
  await expect(b.getByTestId('quelle')).toContainText(/Folie \d+(, \d+)* aus beispiel-unterlage\.pdf/);
  await expect(b.getByTestId('quelle')).toContainText('(nicht vorhanden)');
  // B hat keinen Lernstand von A bekommen
  await b.goto('./#/heute');
  const zaehlung = await b.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, f) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); r.onerror = () => f(r.error); });
    const anzahl = (t: string) => new Promise<number>((ok) => { const r = db.transaction(t).objectStore(t).count(); r.onsuccess = () => ok(r.result); });
    return { ereignisse: await anzahl('lernereignisse') };
  });
  expect(zaehlung.ereignisse).toBe(0);
  await kontextB.close();
});
