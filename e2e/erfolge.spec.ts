import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// Gamification (2026-12-10): XP je Bewertung, Level-Karte und Ringe auf „Heute“, Abzeichen und Sitzungsende.

test('XP beim Lernen, Sitzungsende mit neuem Abzeichen, Erfolge-Seite', async ({ page }) => {
  test.setTimeout(90_000);
  // Fester Werktag 10:00 Uhr: sonst bringen Uhrzeit-Abzeichen (früh/spät/Wochenende) zusätzliche Treffer
  await page.clock.install({ time: new Date('2026-12-08T09:00:00Z') });
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);

  await page.goto('./#/heute');
  await expect(page.getByTestId('level-karte')).toContainText('Level 1');
  await expect(page.getByTestId('xp-heute')).toContainText('+0');
  await expect(page.getByTestId('ringe')).toContainText('0/20');
  await expect(page.getByTestId('tagesaufgaben')).toContainText('Erreiche dein Tagesziel');

  // Eine neue Karte mit „Leicht“ = 10 + 5 (richtig) + 5 (neu) XP
  await page.goto('./#/lernen');
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.getByRole('button', { name: /^Leicht/ }).click();
  await expect(page.getByTestId('xp-plus')).toHaveText('+20 XP');
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.getByRole('button', { name: /^Nochmal/ }).click();
  await expect(page.getByTestId('xp-plus')).toHaveText('+15 XP'); // ehrlich „Nochmal“ bringt trotzdem XP

  // Heute zählt mit; Abzeichen „Erster Schritt“ ist erreicht
  await page.goto('./#/heute');
  await expect(page.getByTestId('xp-heute')).toContainText('+35');
  await expect(page.getByTestId('ringe')).toContainText('2/20');
  await page.getByTestId('level-karte').click();
  await expect(page).toHaveURL(/#\/erfolge/);
  await expect(page.getByTestId('abzeichen-zahl')).toContainText('1 von');
  await expect(page.locator('.abzeichen.erreicht')).toContainText('Erster Schritt');
});

test('Wochenrückblick erscheint in der Folgewoche und lässt sich schließen', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') }); // Dienstag
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.getByRole('button', { name: /^Gut/ }).click();
  await expect(page.getByTestId('xp-plus')).toBeVisible();
  await page.goto('./#/heute');
  await expect(page.getByTestId('level-karte')).toBeVisible();
  await expect(page.getByTestId('wochenrueckblick')).toHaveCount(0); // diese Woche: noch kein Rückblick

  await page.clock.setSystemTime(new Date('2026-12-08T09:00:00Z'));
  await page.reload();
  const r = page.getByTestId('wochenrueckblick');
  await expect(r).toContainText('Deine Woche');
  await expect(r).toContainText('30. November – 6. Dezember');
  await expect(r).toContainText('1 von 7');
  await expect(r).toContainText('+20 XP');
  await expect(page.getByTestId('wochen-vorschlag')).toContainText('4 Tagen');
  await r.getByRole('button', { name: 'Rückblick schließen' }).click();
  await expect(r).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('level-karte')).toBeVisible();
  await expect(page.getByTestId('wochenrueckblick')).toHaveCount(0);
});

test('Sitzungsende zeigt gesammelte XP und neue Abzeichen', async ({ page }) => {
  test.setTimeout(120_000);
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  // alle Abfragen mit „Leicht“ durchgehen, bis die Sitzung endet
  for (let i = 0; i < 40; i++) {
    if (await page.getByTestId('sitzung-ende').isVisible()) break;
    await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
    await page.getByRole('button', { name: /^Leicht/ }).click();
    await expect(page.getByRole('group', { name: 'Bewertung' })).toHaveCount(0);
  }
  const ende = page.getByTestId('sitzung-erfolge');
  await expect(ende).toContainText(/\+\d+ XP gesammelt/);
  await expect(page.getByTestId('neue-abzeichen')).toContainText('Erster Schritt');
});

test.describe('Wissenspakete', () => {
  test.use({ mitWissen: true });
  test('laden beim ersten Start automatisch, zeigen Hintergrund und Quellen, bleiben nach dem Entfernen weg', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('./');
    // Begrüßung erscheint trotz der eingebauten Karten
    await expect(page.getByTestId('erste-schritte')).toBeVisible();
    await expect(page.getByTestId('hinweis-pruefen')).toContainText('Karten warten', { timeout: 15_000 });

    await page.goto('./#/pruefen');
    await expect(page.getByRole('heading', { name: /^SP 8 · Hygiene/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Anatomie Bauchraum/ })).toBeVisible();
    await page.goto('./#/bibliothek');
    await expect(page.getByText('Wissenspaket OTA – Grundlagen')).toBeVisible();
    await expect(page.getByText('Wissenspaket Vertiefung – fürs Medizinstudium')).toBeVisible();
    await expect(page.getByText('Wissenspaket Gesundheit, Stress und Arbeitsplatz')).toBeVisible();

    // Eine Karte annehmen und lernen: nach dem Aufdecken stehen Hintergrund und Quellen da
    const ids = await page.evaluate(async () => {
      const req = indexedDB.open('ota-lernapp');
      const dbx: IDBDatabase = await new Promise((r) => { req.onsuccess = () => r(req.result); });
      const tx = dbx.transaction('karten', 'readwrite');
      const st = tx.objectStore('karten');
      const k: { id: string; status: string; geaendertAm: string } = await new Promise((r) => { const g = st.get('wissen-ota-basis/sp8-01'); g.onsuccess = () => r(g.result); });
      k.status = 'geprueft';
      st.put(k);
      await new Promise((r) => { tx.oncomplete = r; });
      return k.id;
    });
    expect(ids).toBe('wissen-ota-basis/sp8-01');
    await page.goto('./#/lernen');
    await page.getByRole('button', { name: 'Aufdecken' }).click();
    const wissen = page.getByTestId('wissen');
    await expect(wissen).toContainText('Hintergrund');
    await expect(wissen.getByRole('link', { name: 'Aktion Saubere Hände' })).toHaveAttribute('href', /^https:\/\/www\.aktion-sauberehaende\.de/);

    // Entfernen: kommt beim nächsten Start nicht zurück, lässt sich aber wieder laden
    await page.goto('./#/bibliothek');
    page.on('dialog', (d) => void d.accept());
    const zeile = page.locator('li', { hasText: 'Vertiefung – fürs Medizinstudium' });
    await zeile.getByRole('button', { name: 'Entfernen' }).click();
    await expect(page.getByTestId('wissen-laden')).toContainText('Vertiefung fürs Medizinstudium');
    await page.reload();
    await expect(page.getByTestId('wissen-laden')).toContainText('Vertiefung fürs Medizinstudium');
    await page.getByTestId('wissen-laden').getByRole('button', { name: 'Laden' }).click();
    await expect(page.getByTestId('wissen-laden')).toHaveCount(0);
  });
});

test('Meilenstein am Sitzungsende mit Rückblick', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.install({ time: new Date('2026-12-08T09:00:00Z') });
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  // 995 ältere Bewertungen an einem Tag im November: die Sitzung überschreitet 1.000 → Meilenstein „Unermüdlich“
  await page.evaluate(async () => {
    const req = indexedDB.open('ota-lernapp');
    const dbx: IDBDatabase = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const tx = dbx.transaction('lernereignisse', 'readwrite');
    const st = tx.objectStore('lernereignisse');
    for (let i = 0; i < 995; i++) {
      st.put({ id: `alt-${i}`, karteId: `alt/${i}`, abfrageId: `alt/${i}`, zeitpunkt: new Date(Date.UTC(2026, 10, 20, 9, 0, i)).toISOString(), bewertung: 3, dauerMs: 6000, geraet: 'Test' });
    }
    await new Promise((r) => { tx.oncomplete = r; });
  });
  await page.goto('./#/lernen');
  for (let i = 0; i < 40; i++) {
    if (await page.getByTestId('sitzung-ende').isVisible()) break;
    await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
    await page.getByRole('button', { name: /^Leicht/ }).click();
    await expect(page.getByRole('group', { name: 'Bewertung' })).toHaveCount(0);
  }
  const m = page.getByTestId('meilenstein');
  await expect(m).toContainText('Meilenstein erreicht!');
  await expect(m).toContainText('Unermüdlich');
  await expect(page.getByTestId('meilenstein-rueckblick')).toContainText('Dabei seit dem 20. November 2026');
  await expect(page.getByTestId('meilenstein-rueckblick')).toContainText('2 Lerntage');
});

test('Lernkalender zeigt Lerntage und Details beim Antippen', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-10T09:00:00Z') });
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await page.getByRole('button', { name: /^Gut/ }).click();
  await page.goto('./#/erfolge');
  const k = page.getByTestId('lernkalender');
  await expect(page.getByTestId('lernkalender-summe')).toContainText('1 Lerntage');
  await expect(k.locator('rect.kal-stufe-1')).toHaveCount(1);
  await k.locator('rect.kal-stufe-1').click();
  await expect(page.getByTestId('lernkalender-tag')).toContainText('10. Dezember: 0 Min., 1 Karte');
  await k.getByText('Als Tabelle').click();
  await expect(k.locator('tbody tr').first()).toContainText('7.12.');
});
