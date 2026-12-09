import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// M20: Praktische Prüfung – Ablaufplan (anlegen, ordnen, verknüpfen, drucken, 90 Minuten üben, vergleichen),
// Fallvorstellung mit Timer, Reflexionsgespräch als Simulation. Alle Inhalte erfunden.

async function axe(page: Page): Promise<string[]> {
  const e = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return e.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
}

async function zeileHinzu(abschnitt: Locator, text: string) {
  await abschnitt.getByRole('button', { name: /^Zeile hinzufügen/ }).click();
  await abschnitt.getByRole('textbox').last().fill(text);
}

const texte = (abschnitt: Locator) => abschnitt.getByTestId('ablauf-zeile').getByRole('textbox').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));

async function legeMusterAn(page: Page) {
  await page.goto('./#/praxis');
  await page.getByRole('link', { name: 'Neuer Ablaufplan' }).click();
  await expect(page.getByText('Nur fiktive Fälle, keine Patientendaten.').first()).toBeVisible();
  await page.getByLabel('Titel').fill('Muster Beispiel-Eingriff');
  await page.getByLabel('Eingriff (fiktiv)').fill('Erfundener Eingriff am Bauch');
  await page.getByLabel(/Muster-Ablaufplan/).click();
  const praeop = page.locator('[data-abschnitt="praeop"]');
  for (const t of ['Saal vorbereiten', 'Geräte prüfen', 'Instrumente richten']) await zeileHinzu(praeop, t);
  const intraop = page.locator('[data-abschnitt="intraop"]');
  for (const t of ['Hautschnitt', 'Präparation']) await zeileHinzu(intraop, t);
  return { praeop, intraop };
}

test('Ablaufplan: anlegen, ziehen und ordnen, Karte verknüpfen, Reihenfolge-Karten, Druckansicht', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  const { praeop, intraop } = await legeMusterAn(page);
  await expect(page.getByTestId('ablauf-abschnitt')).toHaveCount(5);

  // Pfeile
  await praeop.getByRole('button', { name: 'Zeile 3 nach oben' }).click();
  expect(await texte(praeop)).toEqual(['Saal vorbereiten', 'Instrumente richten', 'Geräte prüfen']);
  // Ziehen am Griff (Zeile 1 ans Ende)
  const griff = praeop.getByTestId('griff').first();
  const letzte = praeop.getByTestId('ablauf-zeile').last();
  await praeop.scrollIntoViewIfNeeded();
  const g = (await griff.boundingBox())!, z = (await letzte.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2, z.y + z.height - 5, { steps: 8 });
  await page.mouse.up();
  expect(await texte(praeop)).toEqual(['Instrumente richten', 'Geräte prüfen', 'Saal vorbereiten']);

  // Karte verknüpfen
  await intraop.getByRole('button', { name: 'Zeile 1 mit Karte verknüpfen' }).click();
  await page.getByTestId('karten-wahl').getByLabel('Karte suchen').fill('Speiseröhre');
  await page.getByTestId('karten-wahl').getByRole('button').first().click();
  await expect(intraop.getByRole('link', { name: /Verknüpfte Karte öffnen/ })).toHaveAttribute('href', /#\/karte\/beispiel-gi/);
  expect(await axe(page)).toEqual([]);
  // iPhone 14: kein seitliches Überlaufen, Bedienelemente der Zeilen ≥ 44 px
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const klein = await praeop.locator('button, input, a, [data-testid="griff"]').evaluateAll((els) => els
    .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && (r.width < 44 || r.height < 44)).length);
  expect(klein).toBe(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  await page.getByRole('button', { name: 'Reihenfolge üben (Karten erzeugen)' }).click();
  await expect(page.getByRole('status')).toContainText('2 neue und 0 aktualisierte Reihenfolge-Karten');

  // Druckansicht: nur der Plan, ohne Bedienelemente
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.druckansicht')).toBeVisible();
  await expect(page.locator('.druckansicht')).toContainText('Instrumente richten');
  await expect(page.getByRole('button', { name: 'Speichern' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  // Reihenfolge-Karten liegen in der Prüf-Warteschlange
  await page.goto('./#/pruefen');
  await expect(page.getByTestId('pruef-station').filter({ hasText: 'Muster Beispiel-Eingriff' }).getByTestId('pruef-karte')).toHaveCount(2);

  // Übersicht
  await page.goto('./#/praxis');
  await expect(page.getByTestId('ablaufplaene')).toContainText('Muster');
  await expect(page.getByTestId('ablaufplan-geuebt')).toHaveText('Ablaufplan geübt: 0-mal');
});

test('Ablaufplan 90 Minuten: Timer ab Startzeit, Zeitablauf gibt ab, Vergleich mit dem Muster', async ({ page }) => {
  await page.clock.install();
  await legeMusterAn(page);
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  await page.goto('./#/praxis');
  await page.getByRole('link', { name: '90 Minuten üben' }).click();
  await expect(page.getByTestId('uebung-restzeit')).toHaveText(/^1:(30:00|29:5\d)$/);
  await page.getByLabel(/^Präoperativ/).fill('saal vorbereiten\nGeraete pruefen\nKaffee kochen');
  await page.getByLabel(/^Intraoperativ/).fill('Hautschnitt');
  expect(await axe(page)).toEqual([]);
  await page.clock.fastForward('01:30:00');

  await expect(page.getByRole('heading', { name: 'Auswertung: Ablaufplan: Muster Beispiel-Eingriff' })).toBeVisible();
  await expect(page.getByTestId('sim-anteil')).toHaveText('60 %');
  const praeop = page.getByTestId('vergleich-abschnitt').filter({ hasText: 'Präoperativ' });
  await expect(praeop.getByTestId('vergleich-fehlend')).toHaveText('Instrumente richten');
  await expect(praeop.getByTestId('vergleich-ueberzaehlig')).toHaveText('Kaffee kochen');
  await expect(page.getByTestId('vergleich-abschnitt').filter({ hasText: 'Intraoperativ' }).getByTestId('vergleich-fehlend')).toHaveText('Präparation');
  expect(await axe(page)).toEqual([]);
  await page.goto('./#/praxis');
  await expect(page.getByTestId('ablaufplan-geuebt')).toHaveText('Ablaufplan geübt: 1-mal');
  await expect(page.getByTestId('praxis-verlauf')).toContainText('Ablaufplan: Muster Beispiel-Eingriff');
});

test('Fallvorstellung: Stichpunkte groß, Timer 20 Minuten mit Hinweisen bei 15 und 19 Minuten', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#/praxis');
  await page.getByRole('link', { name: 'Neue Fallvorstellung' }).click();
  await page.getByLabel('Titel').fill('Meine Fallvorstellung');
  await page.getByLabel('Thema der Fallvorstellung').fill('Erfundener Eingriff');
  await expect(page.getByTestId('ablauf-abschnitt')).toHaveCount(8);
  await zeileHinzu(page.locator('[data-abschnitt="lagerung"]'), 'Rückenlage (erfunden)');
  await zeileHinzu(page.locator('[data-abschnitt="rolle"]'), 'Instrumentieren');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  await page.getByRole('link', { name: 'Vortragen' }).click();

  await expect(page.locator('.stichpunkte').first()).toContainText('Rückenlage (erfunden)');
  await expect(page.getByTestId('vortrag-restzeit')).toHaveText(/^(20:00|19:5\d)$/);
  await page.clock.fastForward('15:00');
  await expect(page.getByTestId('vortrag-hinweis')).toHaveText('Noch 5 Minuten.');
  await page.clock.fastForward('04:00');
  await expect(page.getByTestId('vortrag-hinweis')).toHaveText('Noch 1 Minute.');
  await page.clock.fastForward('01:00');
  await expect(page.getByTestId('vortrag-hinweis')).toHaveText('Die Zeit ist um – komm zum Schluss.');
  await expect(page.getByTestId('vortrag-restzeit')).toHaveText('0:00');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Vortrag beenden' }).click();
  await expect(page.getByRole('heading', { name: 'Auswertung: Fallvorstellung: Meine Fallvorstellung' })).toBeVisible();
  await expect(page.getByText(/Dauer 20:0\d von 20:00/)).toBeVisible();
});

test('Reflexionsgespräch: Fall-Karten „Reflexion“, Simulation mit 20 Minuten; Prüfungskalender verlinkt', async ({ page }) => {
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles('testdaten/reflexion.kartenpaket.json');
  await expect(page.getByText('„Reflexionsgespräch – Übungsfragen (erfunden)“ importiert.')).toBeVisible();
  await nimmAlleAn(page);

  // mündliche Simulation nimmt keine Reflexionsfragen
  await page.goto('./#/simulation');
  await expect(page.getByTestId('sim-verfuegbar')).toContainText('0 passende Fälle');

  await page.goto('./#/pruefung/neu');
  await page.getByLabel('Titel').fill('Praktische Prüfung (Test)');
  await page.getByLabel('Art').selectOption('staatlich_praktisch');
  await page.getByLabel('Datum').fill('2027-06-01');
  await page.getByRole('button', { name: 'Speichern' }).click();
  const termin = page.getByTestId('pruefung');
  await expect(termin.getByTestId('ablaufplan-geuebt')).toHaveText('Ablaufplan geübt: 0-mal');
  await expect(termin.getByRole('link', { name: 'Ablaufplan' })).toBeVisible();
  await expect(termin.getByRole('link', { name: 'Fallvorstellung' })).toBeVisible();
  await termin.getByRole('link', { name: 'Reflexion' }).click();

  await expect(page.getByRole('heading', { name: 'Reflexionsgespräch üben' })).toBeVisible();
  await expect(page.getByText(/Für: Praktische Prüfung \(Test\)/)).toBeVisible();
  await expect(page.getByTestId('sim-sp')).toHaveCount(0);
  await expect(page.getByTestId('sim-verfuegbar')).toContainText('3 passende Fälle');
  await page.getByRole('button', { name: 'Simulation starten' }).click();
  await expect(page.getByTestId('sim-restzeit')).toHaveText(/^(20:00|19:5\d)$/);
  await expect(page.getByRole('heading', { name: 'Reflexionsgespräch' })).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /^(Nächste Frage|Fertig – abhaken)$/ }).click();
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByRole('heading', { name: 'Auswertung: Reflexionsgespräch' })).toBeVisible();
  await page.goto('./#/praxis');
  await expect(page.getByTestId('praxis-verlauf')).toContainText('Reflexionsgespräch');
});
