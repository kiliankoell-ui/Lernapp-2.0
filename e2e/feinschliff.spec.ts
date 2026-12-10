import type { Page } from '@playwright/test';
import { erzeugeAblaufplaene, erzeugeFaelle, erzeugeKarten, erzeugeSeitentexte } from '../src/test/leistungsdaten';
import { test, expect, importiereBeispiel, nimmAlleAn, warteAufDatenbank } from './helfer';

// M15: Erste Schritte, Erinnerung, Sitzungsabschluss, Schriftgröße, Beschriftungen, Leistung.

/** Interaktive Elemente ohne zugänglichen Namen (Screenreader). */
async function ohneNamen(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const fehlt: string[] = [];
    const sichtbar = (el: Element) => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === 'fixed';
    for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button]')) {
      if (!sichtbar(el)) continue;
      const e = el as HTMLInputElement;
      const name = e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') && document.getElementById(e.getAttribute('aria-labelledby')!)?.textContent)
        || (e.labels && [...e.labels].map((l) => l.textContent).join(' ')) || (e.tagName !== 'INPUT' && e.textContent) || e.title || e.getAttribute('placeholder');
      if (!name || !name.trim()) fehlt.push(e.outerHTML.slice(0, 120));
    }
    return fehlt;
  });
}

test('Rundgang: Begrüßung beim ersten Start, führt durch alle Bereiche, erneut über Einstellungen und Hilfe', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./');
  const willkommen = page.getByTestId('erste-schritte');
  await expect(willkommen).toContainText('Rundgang');
  await willkommen.getByRole('button', { name: 'Rundgang starten' }).click();
  const rundgang = page.getByTestId('rundgang');
  await expect(rundgang).toContainText('Willkommen!');
  await expect(willkommen).toHaveCount(0);
  const gesamt = Number((await rundgang.textContent())!.match(/1 von (\d+)/)![1]);
  expect(gesamt).toBeGreaterThanOrEqual(15);

  // Schritt 2: Bibliothek, „PDF importieren“ markiert, Beispiel direkt aus dem Rundgang laden (bleibt auf der Seite)
  await rundgang.getByRole('button', { name: 'Weiter' }).click();
  await expect(page).toHaveURL(/#\/bibliothek/);
  await expect(page.getByRole('button', { name: 'PDF importieren' })).toHaveClass(/rundgang-markiert/);
  await rundgang.getByRole('button', { name: 'Beispiel laden' }).click();
  await expect(rundgang).toContainText('Beispiel geladen', { timeout: 20_000 });
  await expect(page).toHaveURL(/#\/bibliothek/);

  const besucht = new Set<string>();
  for (let i = 3; i <= gesamt; i++) {
    await rundgang.getByRole('button', { name: 'Weiter' }).click();
    await expect(rundgang).toContainText(`${i} von ${gesamt}`);
    besucht.add(new URL(page.url()).hash.split('?')[0]!);
    expect(await ohneNamen(page)).toEqual([]);
  }
  for (const h of ['#/pruefen', '#/heute', '#/lernpfad', '#/karten', '#/glossar', '#/pruefungen', '#/simulation', '#/praxis', '#/einstellungen', '#/hilfe']) {
    expect(besucht, h).toContain(h);
  }
  await expect(page.locator('.rundgang-markiert')).toHaveCount(0);
  await rundgang.getByRole('button', { name: 'Zurück' }).click();
  await expect(page).toHaveURL(/#\/einstellungen/);
  await expect(page.getByRole('button', { name: 'Lernstand exportieren' })).toHaveClass(/rundgang-markiert/);
  await rundgang.getByRole('button', { name: 'Weiter' }).click();
  await rundgang.getByRole('button', { name: 'Fertig' }).click();
  await expect(rundgang).toHaveCount(0);
  await expect(page).toHaveURL(/#\/heute/);
  await expect(page.locator('.rundgang-markiert')).toHaveCount(0);

  // Erneut starten: Einstellungen und Hilfe; „Beenden“ und Escape schließen
  await page.goto('./#/einstellungen');
  await page.getByRole('button', { name: 'Rundgang durch die App starten' }).click();
  await expect(rundgang).toContainText('1 von');
  await expect(page).toHaveURL(/#\/heute/);
  await rundgang.getByRole('button', { name: 'Beenden' }).click();
  await expect(rundgang).toHaveCount(0);
  await page.goto('./#/hilfe');
  await page.getByRole('button', { name: 'Rundgang durch die App starten' }).click();
  await expect(rundgang).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(rundgang).toHaveCount(0);
  await page.reload();
  await expect(willkommen).toHaveCount(0);
});

test('Schriftgröße normal / groß / sehr groß bleibt nach Neuladen', async ({ page }) => {
  await page.goto('./#/einstellungen');
  const groesse = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  expect(await groesse()).toBe('17px');
  await page.getByRole('radiogroup', { name: 'Schriftgröße' }).getByText('Sehr groß').click();
  await expect.poll(groesse).toBe('22px');
  await page.reload();
  await expect.poll(groesse).toBe('22px');
  await page.getByRole('radiogroup', { name: 'Schriftgröße' }).getByText('Groß', { exact: true }).click();
  await expect.poll(groesse).toBe('19.5px');
  expect(await ohneNamen(page)).toEqual([]);
});

test('Lernsitzung: Erinnerung, Fortschrittsbalken und Zusammenfassung; alle Bedienelemente beschriftet', async ({ page }) => {
  test.setTimeout(90_000);
  await importiereBeispiel(page);
  await nimmAlleAn(page);
  await page.goto('./#/heute');
  await expect(page.getByTestId('hinweis-ziel')).toHaveText('Noch 10 Minuten bis zum Tagesziel.');
  expect(await ohneNamen(page)).toEqual([]);

  await page.goto('./#/lernen');
  const balken = page.getByRole('progressbar', { name: 'Fortschritt der Sitzung' });
  await expect(balken).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByText('0 bewertet von 13')).toBeVisible();
  expect(await ohneNamen(page)).toEqual([]);
  const aufdecken = page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ });
  const ende = page.getByTestId('sitzung-ende');
  for (let i = 0; i < 20; i++) {
    await expect(aufdecken.or(ende)).toBeVisible();
    if (await ende.isVisible()) break;
    await aufdecken.click();
    await page.getByRole('button', { name: i === 0 ? /^Schwer/ : /^Leicht/ }).click();
    if (i === 0) {
      await expect(page.getByText(/^1 bewertet von 1[34]$/)).toBeVisible();
      expect(Number(await balken.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    }
  }
  await expect(page.getByText('Geschafft!')).toBeVisible();
  const zusammenfassung = page.getByTestId('sitzung-zusammenfassung');
  await expect(zusammenfassung).toContainText('Lernzeit');
  await expect(zusammenfassung).toContainText(/Trefferquote\s*9\d %/);
  await expect(zusammenfassung).toContainText(/Nochmal \/ Schwer \/ Gut \/ Leicht\s*0 \/ 1 \/ 0 \/ 13/);

  for (const ziel of ['karten', 'mehr', 'statistik', 'pruefungen', 'probeklausur', 'glossar', 'bibliothek', 'lernpfad', 'suche?q=magen', 'ausbildung', 'simulation', 'praxis', 'ablaufplan/neu?art=ablaufplan', 'hilfe']) {
    await page.goto(`./#/${ziel}`);
    await expect(page.locator('h1').first()).toBeVisible();
    expect(await ohneNamen(page), ziel).toEqual([]);
  }
});

test('Leistung: Kartenbrowser und Suche mit 5.000 Karten und 2.000 Folien', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await warteAufDatenbank(page);
  const karten = erzeugeKarten(5000);
  const seiten = erzeugeSeitentexte(2000);
  // Direkt in die IndexedDB der App schreiben (gleiches Schema wie Dexie)
  await page.evaluate(async ({ karten, seiten }) => {
    const db = await new Promise<IDBDatabase>((ok, fehler) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); r.onerror = () => fehler(r.error); });
    await new Promise<void>((ok, fehler) => {
      const tx = db.transaction(['karten', 'seitentexte', 'dokumente', 'lernpfade'], 'readwrite');
      for (const k of karten) tx.objectStore('karten').put(k);
      for (const s of seiten) tx.objectStore('seitentexte').put(s);
      tx.objectStore('dokumente').put({ id: 'perfdok', titel: 'Leistungstest', dateiname: 'perf.pdf', seiten: 2000, sha256: 'perf', daten: new ArrayBuffer(8), importiertAm: new Date().toISOString(), herkunft: 'eigen' });
      tx.objectStore('lernpfade').put({ id: 'perf', titel: 'Leistung', schwerpunkte: [], stationen: Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, titel: `Station ${i}`, reihenfolge: i })) });
      tx.oncomplete = () => ok(); tx.onerror = () => fehler(tx.error);
    });
    db.close();
  }, { karten, seiten });

  await page.goto('./#/karten');
  let t = Date.now();
  await page.reload();
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('5000 von 5000 Karten', { timeout: 10_000 });
  const laden = Date.now() - t;
  t = Date.now();
  await page.getByLabel('Im Kartentext suchen').fill('Nr. 4999');
  await expect(page.getByTestId('treffer-anzahl')).toHaveText('1 von 5000 Karten');
  const filtern = Date.now() - t;

  await page.goto('./#/suche?q=peristaltik');
  t = Date.now();
  await page.reload();
  await expect(page.getByTestId('treffer-folien')).toBeVisible({ timeout: 10_000 });
  const suchen = Date.now() - t;
  t = Date.now();
  await page.getByLabel('Suchbegriff').fill('Folie 1999');
  await expect(page.getByTestId('treffer-folien')).toContainText('Folie 1999');
  const tippen = Date.now() - t;

  console.log(`Leistung: Kartenbrowser laden ${laden} ms, filtern ${filtern} ms, Suche öffnen ${suchen} ms, neue Suche ${tippen} ms`);
  expect(laden).toBeLessThan(3000);
  expect(filtern).toBeLessThan(1000);
  expect(suchen).toBeLessThan(5000);
  expect(tippen).toBeLessThan(1500);
});

test('Leistung Phase 3: 300 Fälle und 50 Ablaufpläne (Praxis, Simulation, Plan-Editor)', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await warteAufDatenbank(page);
  const faelle = erzeugeFaelle(300);
  const plaene = erzeugeAblaufplaene(50);
  await page.evaluate(async ({ faelle, plaene }) => {
    const db = await new Promise<IDBDatabase>((ok, fehler) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); r.onerror = () => fehler(r.error); });
    await new Promise<void>((ok, fehler) => {
      const tx = db.transaction(['karten', 'ablaufplaene', 'lernpfade'], 'readwrite');
      for (const k of faelle) tx.objectStore('karten').put(k);
      for (const p of plaene) tx.objectStore('ablaufplaene').put(p);
      tx.objectStore('lernpfade').put({ id: 'perf-faelle', titel: 'Fälle', schwerpunkte: [], stationen: Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, titel: `F${i}`, reihenfolge: i })) });
      tx.oncomplete = () => ok(); tx.onerror = () => fehler(tx.error);
    });
    db.close();
  }, { faelle, plaene });

  const muster = plaene.filter((p) => p.art === 'ablaufplan').length;
  await page.goto('./#/praxis');
  let t = Date.now();
  await page.reload();
  await expect(page.getByTestId('ablaufplaene').getByRole('listitem')).toHaveCount(muster, { timeout: 10_000 });
  const praxis = Date.now() - t;

  await page.goto('./#/simulation');
  t = Date.now();
  await page.reload();
  // SP 3/4/6 vorgewählt: alle mündlichen Fälle (jeder 10. ist eine Reflexionsfrage)
  await expect(page.getByTestId('sim-verfuegbar')).toContainText('270 passende Fälle', { timeout: 10_000 });
  const simulation = Date.now() - t;

  await page.goto('./#/ablaufplan/perf-plan-0');
  t = Date.now();
  await page.reload();
  await expect(page.getByTestId('ablauf-zeile')).toHaveCount(40, { timeout: 10_000 });
  const editor = Date.now() - t;

  console.log(`Leistung Phase 3: Praxis ${praxis} ms, Simulation ${simulation} ms, Plan-Editor ${editor} ms`);
  expect(praxis).toBeLessThan(3000);
  expect(simulation).toBeLessThan(3000);
  expect(editor).toBeLessThan(3000);
});
