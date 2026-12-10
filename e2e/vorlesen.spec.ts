import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// Vorlesen (2026-12-11): nur mit lokaler deutscher Stimme. Die Sprachausgabe wird im Test ersetzt (Testbrowser haben keine Stimmen).

async function stimmen(page: import('@playwright/test').Page, liste: { name: string; lang: string; localService: boolean }[]) {
  await page.addInitScript((l) => {
    const gesprochen: string[] = [];
    (window as unknown as { gesprochen: string[] }).gesprochen = gesprochen;
    const s = {
      getVoices: () => l.map((v) => ({ ...v, default: false, voiceURI: v.name })),
      speak: (u: SpeechSynthesisUtterance) => { gesprochen.push(`${u.voice?.name}|${u.text}`); },
      cancel: () => {},
      addEventListener: () => {}, removeEventListener: () => {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: s, configurable: true });
    // Echte Utterances nehmen nur echte Stimmen an – im Test eine einfache Nachbildung
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class { text: string; voice = null; lang = ''; rate = 1; onend = null; onerror = null; constructor(t: string) { this.text = t; } };
  }, liste);
}

test('Karte vorlesen mit lokaler Stimme: erst Frage, nach dem Aufdecken mit Antwort', async ({ page }) => {
  await stimmen(page, [{ name: 'Netz', lang: 'de-DE', localService: false }, { name: 'Anna', lang: 'de-DE', localService: true }]);
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  await page.getByTestId('vorlesen').click();
  const gesprochen = () => page.evaluate(() => (window as unknown as { gesprochen: string[] }).gesprochen);
  await expect.poll(async () => (await gesprochen()).length).toBe(1);
  const [frage] = await gesprochen();
  expect(frage).toMatch(/^Anna\|/);
  await page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ }).click();
  await expect(page.getByTestId('vorlesen')).toHaveText(/Vorlesen/); // Wechsel beendet das Vorlesen
  await page.getByTestId('vorlesen').click();
  await expect.poll(async () => (await gesprochen()).length).toBe(2);
  const zweite = (await gesprochen())[1]!;
  expect(zweite.length).toBeGreaterThan(frage!.length);
});

test('ohne lokale deutsche Stimme kein Vorlesen-Knopf (Netzstimmen tabu)', async ({ page }) => {
  await stimmen(page, [{ name: 'Google Deutsch', lang: 'de-DE', localService: false }, { name: 'Samantha', lang: 'en-US', localService: true }]);
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  await expect(page.getByRole('button', { name: /^(Aufdecken|Auflösen)$/ })).toBeVisible();
  await expect(page.getByTestId('vorlesen')).toHaveCount(0);
});
