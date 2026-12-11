import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// Prüfungsmodus (2026-12-10): 7 Tage vor dem Termin nur neue Karten aus dem Stoff, „Prüfungsstoff wiederholen“,
// Mini-Probeklausur und Ausschalten je Termin.

test('Prüfungsmodus: Stoff zuerst, Wiederholen, Mini-Probeklausur, ausschalten', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-12-08T09:00:00Z') });
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);

  // Prüfung in 3 Tagen mit der letzten Station des ersten Lernpfads als Stoff
  const stoff = await page.evaluate(async () => {
    const dbx: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); });
    const lp: { id: string; stationen: { id: string }[] }[] = await new Promise((ok) => { const g = dbx.transaction('lernpfade').objectStore('lernpfade').getAll(); g.onsuccess = () => ok(g.result); });
    const pfad = lp.sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const station = `${pfad.id}/${pfad.stationen[pfad.stationen.length - 1]!.id}`;
    const tx = dbx.transaction('pruefungen', 'readwrite');
    tx.objectStore('pruefungen').put({ id: 'pm-test', titel: 'Testklausur', art: 'sonstige', datum: '2026-12-11', stationIds: [station], geaendertAm: new Date().toISOString() });
    await new Promise((ok) => { tx.oncomplete = ok; });
    return station;
  });

  await page.goto('./#/heute');
  const pm = page.getByTestId('pruefungsmodus');
  await expect(pm).toContainText('In 3 Tagen: Testklausur');
  await expect(pm).toContainText('nur noch aus dem Prüfungsstoff');

  // Noch nichts gelernt → nichts zu wiederholen
  await pm.getByRole('link', { name: 'Prüfungsstoff wiederholen' }).click();
  await expect(page.getByRole('heading', { name: 'Prüfungsstoff' })).toBeVisible();
  await expect(page.getByTestId('sitzung-ende')).toContainText('Nichts zum Wiederholen');

  // Normales Lernen: die erste neue Karte stammt aus dem Stoff
  await page.goto('./#/lernen');
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.getByRole('button', { name: /^Gut/ }).click();
  await expect(page.getByTestId('xp-plus')).toBeVisible();
  const gelernt = await page.evaluate(async () => {
    const dbx: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); });
    const ev: { karteId: string }[] = await new Promise((ok) => { const g = dbx.transaction('lernereignisse').objectStore('lernereignisse').getAll(); g.onsuccess = () => ok(g.result); });
    const k: { lernpfadId: string; stationId: string } = await new Promise((ok) => { const g = dbx.transaction('karten').objectStore('karten').get(ev[0]!.karteId); g.onsuccess = () => ok(g.result); });
    return `${k.lernpfadId}/${k.stationId}`;
  });
  expect(gelernt).toBe(stoff);

  // Am nächsten Tag: die gelernte Karte kommt beim Wiederholen dran
  await page.clock.setSystemTime(new Date('2026-12-09T09:00:00Z'));
  await page.goto('./#/lernen?modus=pruefung');
  await expect(page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ })).toBeVisible();
  await expect(page.getByText(/1 bewertet|0 bewertet von 1/)).toBeVisible();

  // Mini-Probeklausur: 10 Fragen, 10 Minuten voreingestellt
  await page.goto('./#/heute');
  await page.getByTestId('mini-klausur').click();
  await expect(page).toHaveURL(/probeklausur\?pruefung=pm-test&mini=1/);
  await expect(page.getByLabel(/Anzahl/)).toHaveValue('10');

  // Ausschalten gilt für diesen Termin
  await page.goto('./#/heute');
  await page.getByRole('button', { name: 'Prüfungsmodus für diesen Termin ausschalten' }).click();
  await expect(page.getByTestId('pruefungsmodus')).toHaveCount(0);
});

test('Station gezielt lernen vom Lernpfad aus', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernpfad');
  await page.getByTestId('thema').first().getByRole('link', { name: /^Stationen:/ }).click();
  const station = page.getByTestId('station').first();
  const titel = (await station.locator('strong').first().innerText()).replace(/^\d+\.\s*/, '');
  await station.getByTestId('station-lernen').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(titel);
  await expect(page.getByText(/0 bewertet von \d+/)).toBeVisible();
  // Nur Karten dieser Station: durchlernen bis zum Ende
  for (let i = 0; i < 40; i++) {
    if (await page.getByTestId('sitzung-ende').isVisible()) break;
    await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
    await page.getByRole('button', { name: /^Leicht/ }).click();
    await expect(page.getByRole('group', { name: 'Bewertung' })).toHaveCount(0);
  }
  await expect(page.getByTestId('sitzung-ende')).toContainText('Karten bewertet');
  // Gleich nochmal: mit „Leicht“ gibt es keine Lernschritte – heute ist nichts mehr offen
  await page.reload();
  await expect(page.getByTestId('sitzung-ende')).toContainText('In dieser Station ist heute nichts mehr offen');
});
