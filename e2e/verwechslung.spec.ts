import { test, expect, importiereBeispiel } from './helfer';

// Verwechslungsgefahr (2026-12-10): ähnliche Begriffe finden und als Gegenüberstellung lernen.

test('Ähnliche Begriffe werden gefunden und als Gegenüberstellung in „Prüfen“ angelegt', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await page.evaluate(async () => {
    const dbx: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); });
    const tx = dbx.transaction('glossar', 'readwrite');
    const st = tx.objectStore('glossar');
    const jetzt = new Date().toISOString();
    st.put({ id: 'test-ileum', deutsch: 'Krummdarm', fachbegriff: 'Ileum', seiten: [], geaendertAm: jetzt });
    st.put({ id: 'test-ilium', deutsch: 'Darmbein', fachbegriff: 'Ilium', seiten: [], geaendertAm: jetzt });
    await new Promise((ok) => { tx.oncomplete = ok; });
  });

  await page.goto('./#/mehr');
  await page.getByRole('link', { name: /^Verwechslungsgefahr/ }).click();
  const liste = page.getByTestId('verwechslungen');
  const zeile = liste.getByRole('listitem').filter({ hasText: 'Ileum' });
  await expect(zeile).toContainText('Ilium');
  await expect(zeile).toContainText('ähnlich geschrieben');
  await zeile.getByRole('button', { name: 'Anlegen: Ileum und Ilium' }).click();
  await expect(page.getByTestId('verwechslung-meldung')).toContainText('1 Gegenüberstellung');
  await expect(zeile).toContainText('✓ angelegt');

  await page.goto('./#/pruefen');
  await expect(page.getByRole('heading', { name: 'Ähnliche Begriffe' })).toBeVisible();
  await expect(page.getByText('Nicht verwechseln: Ileum oder Ilium?')).toBeVisible();
});
