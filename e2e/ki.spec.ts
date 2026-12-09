import { readFile } from 'node:fs/promises';
import type { Page, Route } from '@playwright/test';
import { test, expect, BEISPIEL_PDF, nimmAlleAn } from './helfer';

// M14: KI-Funktionen, vollständig gemockt (kein echter Schlüssel). Mit eingeschalteter KI darf nur
// api.anthropic.com angesprochen werden; die Fixture schlägt bei jedem anderen fremden Host fehl.
test.use({ erlaubteHosts: ['api.anthropic.com'], serviceWorkers: 'block' });

const SCHLUESSEL = 'sk-ant-test-e2e-NICHT-ECHT';

interface Aufruf { url: string; schluessel: string | undefined; system: string; inhalt: string }

async function mockeKi(page: Page): Promise<Aufruf[]> {
  const aufrufe: Aufruf[] = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
  await page.route('https://api.anthropic.com/**', async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
    const body = req.postDataJSON() as { model: string; system: string; messages: { content: string }[] };
    const inhalt = body.messages[body.messages.length - 1]!.content;
    aufrufe.push({ url: req.url(), schluessel: req.headers()['x-api-key'], system: body.system, inhalt });
    let text = 'OK';
    if (body.system.includes('Übungsfälle')) {
      // Erwartungspunkte aus dem gesendeten Text, dazu einer ohne Beleg (muss verworfen werden)
      const zeilen = inhalt.split('\n').filter((z) => z.trim() && !z.startsWith('===') && !z.startsWith('Unterlage'));
      const seite = Number(/=== Seite (\d+) ===/.exec(inhalt)![1]);
      text = JSON.stringify({ faelle: [{ situation: 'Erfundener Übungsfall im OP. Alles ist fiktiv.', leitfragen: ['Was ist wichtig?', 'Was noch?'],
        erwartung: [[zeilen[0], 'Quantenverschränkung beim Zahnarztbesuch'], [zeilen[1]]], seiten: [seite] }] });
    } else if (body.system.includes('Prüferin')) {
      text = inhalt.includes('Rückfrage, die') ? 'Woran erkennst du das noch?' : '{"genannt":[0,1]}';
    } else if (body.system.includes('Karteikarten')) {
      const seite = Number(/=== Seite (\d+) ===/.exec(inhalt)![1]);
      text = '```json\n' + JSON.stringify({ karten: [
        { typ: 'basic', vorne: `KI-Frage zu Seite ${seite}`, hinten: 'KI-Antwort', seiten: [seite] },
        { typ: 'mc', vorne: 'kaputt', optionen: ['a'], richtig: [0], seiten: [seite] },
      ] }) + '\n```';
    } else if (body.system.includes('erklärst')) {
      text = 'Stell dir vor, du reichst im OP gerade das Instrument an.\n\nDas ist eine Erklärung (über die Folie hinaus).';
    } else if (body.system.includes('Tutor')) {
      text = 'Laut Unterlagen steht es hier [Q1].';
    } else if (body.system.includes('vergleichst')) {
      text = '{"ergebnis":"teilweise","begruendung":"Ein Teil fehlt."}';
    }
    await route.fulfill({
      status: 200, headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 1200, output_tokens: 300 } }),
    });
  });
  return aufrufe;
}

async function kiEinschalten(page: Page) {
  await page.goto('./#/einstellungen');
  await page.getByLabel('KI-Funktionen einschalten').check();
  await page.getByLabel('API-Schlüssel (Anthropic)').fill(SCHLUESSEL);
  await page.getByLabel('API-Schlüssel (Anthropic)').blur();
  await expect(page.getByText('Der Schlüssel ist auf diesem Gerät gespeichert. Setze beim Anbieter zusätzlich ein Ausgabenlimit.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verbindung testen' })).toBeEnabled();
}

test('KI an (gemockt): Vorschläge, Antwort bewerten, Erklären, Tutor – nur api.anthropic.com', async ({ page }, info) => {
  const aufrufe = await mockeKi(page);
  await kiEinschalten(page);
  await page.getByRole('button', { name: 'Verbindung testen' }).click();
  await expect(page.getByTestId('ki-test')).toContainText('Verbindung klappt');
  await expect(page.getByTestId('ki-verbrauch')).not.toContainText('0,00 € von');

  // Karten vorschlagen (KI) für Seiten 21–25
  await page.goto('./#/bibliothek');
  await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
  await expect(page.getByText('„beispiel-unterlage.pdf“ importiert.')).toBeVisible();
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByRole('link', { name: 'Karten vorschlagen' }).click();
  await page.getByLabel('Von Seite').fill('21');
  await page.getByLabel('Bis Seite').fill('25');
  const vorher = aufrufe.length;
  await page.getByRole('button', { name: 'Karten vorschlagen (KI)' }).click();
  const bericht = page.getByTestId('ki-bericht');
  await expect(bericht).toContainText('neue Karte');
  await expect(bericht).toContainText('ungültige verworfen');
  const vorschlagAufrufe = aufrufe.slice(vorher);
  expect(vorschlagAufrufe.length).toBeGreaterThan(0);
  for (const a of vorschlagAufrufe) expect((a.inhalt.match(/=== Seite/g) ?? []).length).toBeLessThanOrEqual(5);
  const neu = Number(/(\d+) neue Karte/.exec(await bericht.innerText())![1]);
  expect(neu).toBe(vorschlagAufrufe.length);

  // jede Seite nur einmal: zweiter Klick ohne neuen Aufruf
  const nachErstem = aufrufe.length;
  await page.getByRole('button', { name: 'Karten vorschlagen (KI)' }).click();
  await expect(bericht).toContainText('Alle Seiten waren schon ausgewertet.');
  expect(aufrufe.length).toBe(nachErstem);

  // Die KI-Karten liegen in der Prüf-Warteschlange
  await page.goto('./#/pruefen');
  await expect(page.getByText(/KI-Frage zu Seite 2\d/).first()).toBeVisible();
  await nimmAlleAn(page);

  // Lernen: eigene Antwort eintippen, KI bewertet → Bewertungsvorschlag; „Erklär mir das“
  await page.goto('./#/lernen');
  await page.getByLabel(/Deine Antwort/).fill('Irgendwas mit KI');
  await page.getByRole('button', { name: 'Aufdecken' }).click();
  await page.getByRole('button', { name: 'Antwort bewerten (KI)' }).click();
  await expect(page.getByTestId('ki-bewertung')).toContainText('KI-Vorschlag: teilweise richtig');
  await expect(page.getByRole('button', { name: /^Schwer/ })).toHaveAttribute('data-vorschlag', 'true');
  await page.getByRole('button', { name: 'Erklär mir das' }).click();
  await expect(page.getByTestId('ki-erklaerung')).toContainText('im OP gerade das Instrument');
  await page.getByRole('button', { name: /^Gut/ }).click();

  // Tutor: Antwort mit Seitenangabe als Link zur Folie
  await page.goto('./#/mehr');
  await page.getByRole('link', { name: /Tutor/ }).click();
  await page.getByLabel('Deine Frage').fill('Wie lang ist der Ösophagus?');
  await page.getByRole('button', { name: 'Fragen' }).click();
  const antwort = page.getByTestId('tutor-antwort');
  await expect(antwort).toContainText('Laut Unterlagen steht es hier');
  const tutorAufruf = aufrufe[aufrufe.length - 1]!;
  expect(tutorAufruf.inhalt).toContain('[Q1]');
  expect(tutorAufruf.inhalt).toMatch(/Ösophagus/);
  await antwort.locator('.beleg').first().click();
  await expect(page).toHaveURL(/#\/dokument\/[^?]+\?seite=\d+/);

  // Alle Aufrufe gingen an die Messages-API, mit dem hinterlegten Schlüssel
  for (const a of aufrufe) {
    expect(a.url).toBe('https://api.anthropic.com/v1/messages');
    expect(a.schluessel).toBe(SCHLUESSEL);
  }

  // Der Schlüssel steht nicht im Lernstand-Export
  await page.goto('./#/einstellungen');
  await page.getByRole('button', { name: 'Lernstand exportieren' }).click();
  await expect(page.getByTestId('export-bereit')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Als Datei speichern' }).click()]);
  const pfad = info.outputPath('lernstand.json');
  await download.saveAs(pfad);
  const inhalt = await readFile(pfad, 'utf8');
  expect(inhalt).toContain('ota-lernapp-lernstand');
  expect(inhalt).not.toContain(SCHLUESSEL);
  expect(inhalt).not.toContain('sk-ant');
});

test('KI: Budgetsperre bei erreichtem Monatsdeckel, ohne Netzaufruf', async ({ page }) => {
  const aufrufe = await mockeKi(page);
  await page.goto('./#/tutor');
  await expect(page.getByText('Der Tutor braucht die KI.')).toBeVisible();

  await kiEinschalten(page);
  await page.getByLabel('Monatsdeckel in Euro').fill('0');
  await expect(page.getByTestId('ki-verbrauch').getByRole('alert')).toContainText('Monatsdeckel erreicht – KI gesperrt bis 1.');
  await page.getByRole('button', { name: 'Verbindung testen' }).click();
  await expect(page.getByTestId('ki-test')).toContainText('Monatsdeckel von 0,00 € erreicht. Die KI ist bis zum 1.');
  expect(aufrufe).toHaveLength(0);

  // Deckel wieder hoch → Aufruf geht durch
  await page.getByLabel('Monatsdeckel in Euro').fill('5');
  await expect(page.getByTestId('ki-verbrauch').getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Verbindung testen' }).click();
  await expect(page.getByTestId('ki-test')).toContainText('Verbindung klappt');
  expect(aufrufe).toHaveLength(1);
});

test('KI-Prüfer in der mündlichen Simulation und „Fall vorschlagen (KI)“ (gemockt)', async ({ page }) => {
  const aufrufe = await mockeKi(page);
  await kiEinschalten(page);

  // Fall vorschlagen aus Seiten 21–30 → nur 5 Seiten, unbelegter Punkt verworfen, Fall in der Prüf-Warteschlange
  await page.goto('./#/bibliothek');
  await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
  await expect(page.getByText('„beispiel-unterlage.pdf“ importiert.')).toBeVisible();
  await page.getByRole('link', { name: 'beispiel-unterlage' }).first().click();
  await page.getByRole('link', { name: 'Karten vorschlagen' }).click();
  await page.getByLabel('Von Seite').fill('21');
  await page.getByLabel('Bis Seite').fill('30');
  await expect(page.getByTestId('ki-fall')).toContainText('Seiten 21–25 (höchstens 5 Seiten)');
  await page.getByRole('button', { name: 'Fall vorschlagen (KI)' }).click();
  const bericht = page.getByTestId('ki-fall-bericht');
  await expect(bericht).toContainText('1 neuer Fall in der Prüf-Warteschlange.');
  await expect(bericht).toContainText('1 Erwartungspunkte ohne Beleg im Text entfernt.');
  const fallAufruf = aufrufe.find((a) => a.system.includes('Übungsfälle'))!;
  expect(fallAufruf.inhalt).toContain('=== Seite 25 ===');
  expect(fallAufruf.inhalt).not.toContain('=== Seite 26 ===');
  await nimmAlleAn(page);

  // Simulation mit KI-Prüfer: Rückfrage, danach Vorschlag der genannten Punkte (bestätigen)
  await page.goto('./#/simulation');
  // Fall ohne SP → keine SP wählen
  await expect(page.getByTestId('sim-sp').getByRole('checkbox', { checked: true }).first()).toBeVisible(); // Vorwahl geladen
  for (const cb of await page.getByTestId('sim-sp').getByRole('checkbox').all()) await cb.uncheck();
  await expect(page.getByTestId('sim-verfuegbar')).toContainText('1 passende Fälle');
  await page.getByLabel(/KI-Prüfer/).click();
  await page.getByRole('button', { name: 'Simulation starten' }).click();
  await page.getByRole('textbox', { name: /Deine Antwort/ }).first().fill('Meine Antwort (erfunden)');
  await page.getByRole('button', { name: 'Antwort fertig' }).click();
  await expect(page.getByTestId('ki-rueckfrage')).toContainText('Woran erkennst du das noch?');
  await expect(page.getByTestId('ki-rueckfrage').getByText('Nur fiktive Fälle, keine Patientendaten.')).toBeVisible();
  await page.getByLabel('Deine Antwort auf die Rückfrage').fill('Noch etwas (erfunden)');
  await page.getByRole('button', { name: 'Nächste Frage' }).click();
  await page.getByRole('button', { name: 'Antwort fertig' }).click();
  await expect(page.getByTestId('ki-rueckfrage')).toContainText('Woran');
  await page.getByRole('button', { name: 'Fertig – abhaken' }).click();
  await expect(page.getByTestId('ki-vorschlag').first()).toBeVisible();
  const erste = page.getByTestId('sim-leitfrage').first();
  await expect(erste.getByRole('checkbox')).toHaveCount(1);
  await expect(erste.getByRole('checkbox').first()).toBeChecked();
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByTestId('sim-anteil')).toHaveText('100 %');

  const pruefer = aufrufe.filter((a) => a.system.includes('Prüferin'));
  expect(pruefer).toHaveLength(4); // je Leitfrage Rückfrage + Bewertung
  expect(pruefer[0]!.system).toContain('genau eine Frage');
  for (const a of aufrufe) expect(new URL(a.url).host).toBe('api.anthropic.com');
});
