import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { test, expect, nimmAlleAn } from './helfer';

// M19: Fall-Karten (eine Abfrage je Leitfrage) und mündliche Prüfungssimulation. Testdaten sind erfunden.

export const FAELLE_PAKET = 'testdaten/faelle.kartenpaket.json';

async function axe(page: Page): Promise<string[]> {
  const e = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return e.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
}

export async function importiereFaelle(page: Page): Promise<void> {
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles(FAELLE_PAKET);
  await expect(page.getByText('„Übungsfälle mündliche Prüfung (erfunden)“ importiert.')).toBeVisible();
  await nimmAlleAn(page);
}

test('Fall-Karten: je Leitfrage eine Abfrage, Checkliste mit Bewertungsvorschlag, Filter im Kartenbrowser', async ({ page }) => {
  await importiereFaelle(page);
  await page.goto('./#/karten');
  await page.getByLabel('Typ').selectOption('fall');
  await expect(page.getByTestId('browser-karte')).toHaveCount(3);

  // 3 Fälle mit 2 + 3 + 2 Leitfragen = 7 Abfragen
  await page.goto('./#/lernen');
  const karte = page.getByTestId('lernkarte');
  await expect(karte).toHaveAttribute('data-typ', 'fall');
  await expect(page.getByText(/0 bewertet von 7/)).toBeVisible();
  await expect(karte.getByText('Nur fiktive Fälle, keine Patientendaten.')).toBeVisible();
  await expect(karte.getByTestId('fall-leitfrage')).toBeVisible();
  await karte.getByRole('textbox').fill('Meine Antwort (erfunden)');
  await page.getByRole('button', { name: 'Aufdecken' }).click();
  const punkte = karte.getByRole('checkbox');
  const n = await punkte.count();
  expect(n).toBeGreaterThan(1);
  await expect(page.locator('[data-vorschlag]')).toContainText('Nochmal');
  for (let i = 0; i < n; i++) {
    await punkte.nth(i).click();
    await expect(punkte.nth(i)).toBeChecked();
  }
  await expect(page.locator('[data-vorschlag]')).toContainText('Gut');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Schwer/ }).click(); // Vorschlag ist änderbar
  await expect(page.getByText(/^1 bewertet/)).toBeVisible();
});

test('Fall im Editor anlegen: Leitfragen, Erwartungshorizont, Vorschau, Hinweis', async ({ page }) => {
  await page.goto('./#/karte/neu');
  await page.getByRole('radiogroup', { name: 'Kartentyp' }).getByText('Fall', { exact: true }).click();
  await expect(page.getByText('Nur fiktive Fälle, keine Patientendaten.').first()).toBeVisible();
  await page.getByLabel(/^Situation/).fill('Ein erfundener Fall im OP. Alles ist fiktiv. Es geht um die Vorbereitung.');
  const felder = page.getByTestId('leitfrage-feld');
  await expect(felder).toHaveCount(2);
  await felder.nth(0).getByLabel('Frage').fill('Was bereitest du vor?');
  await felder.nth(0).getByLabel(/Erwartungshorizont/).fill('Punkt eins\nPunkt zwei');
  await felder.nth(1).getByLabel('Frage').fill('Worauf achtest du?');
  await felder.nth(1).getByLabel(/Erwartungshorizont/).fill('Punkt drei');
  await page.getByRole('button', { name: 'Leitfrage hinzufügen' }).click();
  await expect(felder).toHaveCount(3);
  await felder.nth(2).getByLabel('Frage').fill('Was dokumentierst du?');
  await felder.nth(2).getByLabel(/Erwartungshorizont/).fill('Punkt vier');
  await page.getByTestId('sp-wahl').getByLabel(/SP 3/).click();
  await expect(page.getByTestId('fall-vorschau')).toContainText('Worauf achtest du?');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Karte gespeichert. Sie ist sofort lernbar.')).toBeVisible();

  // drei Leitfragen = drei Abfragen
  await page.goto('./#/lernen');
  await expect(page.getByText(/0 bewertet von 3/)).toBeVisible();
});

test('Mündliche Simulation: Timer ab Startzeit, Zeit um, abhaken, Auswertung; Aufnahme nur auf dem Gerät', async ({ page }, info) => {
  await page.clock.install();
  await importiereFaelle(page);
  await page.goto('./#/mehr');
  await page.getByRole('link', { name: /Mündliche Prüfung/ }).click();
  await expect(page.getByText('Nur fiktive Fälle, keine Patientendaten.')).toBeVisible();
  await expect(page.getByTestId('sim-verfuegbar')).toContainText('3 passende Fälle');
  await page.getByTestId('sim-sp').getByLabel(/SP 6/).click();
  await expect(page.getByTestId('sim-verfuegbar')).toContainText('2 passende Fälle');
  await page.getByLabel('Gesamtzeit').selectOption('30');
  await page.getByRole('button', { name: 'Simulation starten' }).click();

  await expect(page.getByTestId('sim-restzeit')).toHaveText('30:00');
  await expect(page.getByTestId('sim-position')).toContainText('Fall 1 von 2 · Leitfrage 1 von');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('textbox', { name: /Deine Antwort/ }).fill('Erste Antwort (erfunden)');
  await page.clock.fastForward('02:00');
  await expect(page.getByTestId('sim-restzeit')).toHaveText(/^(28:00|27:[0-5]\d)$/); // Uhr läuft weiter
  await page.getByRole('button', { name: 'Nächste Frage' }).click();
  await expect(page.getByTestId('sim-position')).toContainText('Leitfrage 2');

  // Zeit läuft ab → automatisch zum Abhaken
  await page.clock.fastForward('29:00');
  await expect(page.getByText('Die Zeit ist um.')).toBeVisible();
  await expect(page.getByTestId('sim-fall')).toHaveCount(2);
  const erste = page.getByTestId('sim-leitfrage').first();
  await expect(erste).toContainText('Erste Antwort (erfunden)');
  await erste.getByRole('checkbox').first().click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Auswerten' }).click();

  await expect(page.getByRole('heading', { name: 'Auswertung: Mündliche Simulation' })).toBeVisible();
  await expect(page.getByTestId('sim-anteil')).toHaveText(/^\d+ %$/);
  await expect(page.getByTestId('sim-fall-ergebnis')).toHaveCount(2);
  await expect(page.getByTestId('sim-fehlend').first()).toBeVisible();
  await expect(page.getByTestId('sim-je-sp')).toContainText('SP 3');
  await expect(page.getByTestId('sim-fall-ergebnis').first()).toContainText(/· 2:0\d/); // Zeit der ersten Frage (2 Min. vorgespult + echte Sekunden)
  await expect(page.getByText('als Schwäche markiert').first()).toBeVisible();
  const simId = decodeURIComponent(new URL(page.url()).hash.split('/')[2]!);

  // Aufnahme direkt in die Tabelle legen (MediaRecorder ist im Testbrowser ohne Mikrofon nicht nutzbar)
  await page.evaluate(async (simulationId) => {
    const db = await new Promise<IDBDatabase>((ok, f) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); r.onerror = () => f(r.error); });
    await new Promise<void>((ok, f) => {
      const tx = db.transaction('aufnahmen', 'readwrite');
      tx.objectStore('aufnahmen').put({ id: 'aufnahme-e2e', simulationId, bezug: 'x#f1', daten: new Uint8Array([1, 2, 3, 4]).buffer, mime: 'audio/webm', dauerMs: 4000, erstelltAm: new Date().toISOString() });
      tx.oncomplete = () => ok(); tx.onerror = () => f(tx.error);
    });
    db.close();
  }, simId);
  await page.reload();
  const aufnahmen = page.getByTestId('sim-aufnahmen');
  await expect(aufnahmen).toContainText('nur auf diesem Gerät');
  await expect(aufnahmen.locator('audio')).toHaveCount(1);
  expect(await axe(page)).toEqual([]);

  // Export: Simulation ja, Aufnahme nie
  await page.goto('./#/einstellungen');
  await page.getByRole('button', { name: 'Lernstand exportieren' }).click();
  await expect(page.getByTestId('export-bereit')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Als Datei speichern' }).click()]);
  const pfad = info.outputPath('lernstand.json');
  await download.saveAs(pfad);
  const inhalt = await readFile(pfad, 'utf8');
  expect(inhalt).toContain(simId);
  expect(inhalt).not.toContain('aufnahme-e2e');
  expect(JSON.parse(inhalt).aufnahmen).toBeUndefined();

  // Verlauf und Aufnahmen löschen
  await page.goto('./#/simulation');
  await expect(page.getByTestId('sim-verlauf').getByRole('listitem')).toHaveCount(1);
  await page.getByTestId('sim-verlauf').getByRole('link').click();
  await page.getByRole('button', { name: 'Alle Aufnahmen löschen' }).click();
  await expect(page.getByTestId('sim-aufnahmen')).toHaveCount(0);
});

test('Simulation aus dem Prüfungskalender übernimmt die mündlichen SP', async ({ page }) => {
  await importiereFaelle(page);
  await page.goto('./#/pruefung/neu');
  await page.getByLabel('Titel').fill('Mündliche Prüfung (Test)');
  await page.getByLabel('Art').selectOption('staatlich_muendlich');
  await page.getByLabel('Datum').fill('2027-06-01');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByTestId('pruefung').getByRole('link', { name: 'Simulation' }).click();
  await expect(page.getByText(/Für: Mündliche Prüfung \(Test\)/)).toBeVisible();
  for (const n of [3, 4, 6]) await expect(page.getByTestId('sim-sp').getByLabel(new RegExp(`SP ${n}`))).toBeChecked();
});
