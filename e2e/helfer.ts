import { test as basis, expect, type Page } from '@playwright/test';

// Abnahmekriterium 8: keine Netzwerkaufrufe außer zum eigenen Hosting.
// Alle Anfragen des Kontexts (Seiten und Service Worker) werden mitgeschnitten; jede an einen
// fremden Host lässt den Test scheitern. Bewusst ohne context.route(): Routing umgeht den Service Worker.
export const test = basis.extend<{ fremdeAnfragen: string[]; erlaubteHosts: string[]; mitWissen: boolean; ohneWissen: void }>({
  // Eingebaute Wissenspakete laden sonst beim Start automatisch – die meisten Tests rechnen mit festen Kartenzahlen.
  mitWissen: [false, { option: true }],
  ohneWissen: [async ({ context, mitWissen }, use) => {
    if (!mitWissen) await context.addInitScript(() => localStorage.setItem('ota-ohne-wissen', '1'));
    await use();
  }, { auto: true }],
  // Einzige Ausnahme (Phase 2): mit eingeschalteter KI darf api.anthropic.com angesprochen werden (in Tests gemockt).
  erlaubteHosts: [[], { option: true }],
  fremdeAnfragen: [async ({ context, baseURL, erlaubteHosts }, use) => {
    const eigen = new URL(baseURL!).host;
    const fremde: string[] = [];
    context.on('request', (req) => {
      const url = new URL(req.url());
      if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) && url.host !== eigen && !erlaubteHosts.includes(url.host)) fremde.push(url.href);
    });
    await use(fremde);
    expect(fremde, 'Fremde Netzwerkaufrufe').toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function warteAufServiceWorker(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.active?.state === 'activated' && !!navigator.serviceWorker.controller;
  }, undefined, { timeout: 20_000 });
}

export const BEISPIEL_PAKET = 'testdaten/beispiel.kartenpaket.json';
export const BEISPIEL_PDF = 'testdaten/beispiel-unterlage.pdf';

export async function importiereBeispiel(page: Page, { pdf = true } = {}): Promise<void> {
  await page.goto('./#/bibliothek');
  await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles(BEISPIEL_PAKET);
  await expect(page.getByText('„Beispielpaket Verdauung (erfunden)“ importiert.')).toBeVisible();
  if (pdf) {
    await page.getByLabel('PDF-Datei wählen').setInputFiles(BEISPIEL_PDF);
    await expect(page.getByText('„beispiel-unterlage.pdf“ importiert.')).toBeVisible();
  }
}

/** Nimmt alle Karten über die Prüf-Seite an (Durchsicht jeder Karte, dann Sammelaktion je Station). */
export async function nimmAlleAn(page: Page): Promise<void> {
  await page.goto('./#/pruefen');
  const leer = page.getByText('Keine Karten zu prüfen.');
  for (let runde = 0; runde < 50; runde++) {
    await expect(page.getByText(/Karten warten auf Durchsicht|Keine Karten zu prüfen/)).toBeVisible();
    if (await leer.isVisible()) return;
    const station = page.getByTestId('pruef-station').first();
    const titel = await station.getByRole('heading').innerText();
    const karten = station.getByTestId('pruef-karte');
    const n = await karten.count();
    for (let i = 0; i < n; i++) await karten.nth(i).getByRole('button').first().click();
    await station.getByRole('button', { name: 'Station komplett annehmen' }).click();
    await expect(page.getByRole('heading', { name: titel, exact: true })).toHaveCount(0);
  }
  throw new Error('Prüf-Warteschlange wurde nicht leer');
}

export interface BeispielKarte {
  id: string; typ: string; vorne: string; hinten?: string; quelle: { seiten: number[] };
  optionen?: string[]; richtig?: number[]; elemente?: string[]; paare?: { element: string; gruppe: string }[];
}

/** Sichtbare Bedienelemente, die kleiner als 44 × 44 px sind (Links im Fließtext ausgenommen). */
export async function zuKlein(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const auswahl = 'button, [role="button"], [role="tab"], [role="radio"], a.knopf, nav a, select, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, summary';
    const fehler: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(auswahl))) {
      const r = el.getBoundingClientRect();
      const stil = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || stil.visibility === 'hidden' || Number(stil.opacity) === 0) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      if (r.height < 43.5 || r.width < 43.5) {
        const name = (el.getAttribute('aria-label') ?? el.textContent ?? el.getAttribute('name') ?? el.tagName).trim().slice(0, 40);
        fehler.push(`${el.tagName.toLowerCase()} „${name}“ ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    }
    return fehler;
  });
}

/**
 * Wartet, bis die App ihre Datenbank (Dexie, aktuelles Schema) geöffnet hat. „Heute“ zeigt die Überschrift schon vorher –
 * ein Test, der dann direkt in die IndexedDB schreibt, legte sonst unter Last eine leere Datenbank ohne Tabellen an.
 */
export async function warteAufDatenbank(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(async () => {
    const dbs = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    return dbs.some((d) => d.name === 'ota-lernapp' && (d.version ?? 0) > 1);
  }), { timeout: 10_000 }).toBe(true);
}
