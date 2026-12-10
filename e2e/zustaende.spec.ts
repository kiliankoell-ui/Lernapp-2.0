import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, nimmAlleAn, zuKlein } from './helfer';

// M22: Neue Bildschirme der Phase 3 auch in ihren Ablauf-Zuständen (laufende Simulation, Abhaken, Auswertung, 90-Minuten-Übung,
// Vortragen, Teilen-Dialog) – am iPhone 14: axe (WCAG 2.1 A/AA), kein seitliches Überlaufen, Treffflächen ≥ 44 px; hell und dunkel.

async function pruefe(page: Page, name: string, probleme: string[]) {
  await page.waitForTimeout(300);
  const breite = await page.evaluate(() => ({ inhalt: document.documentElement.scrollWidth, fenster: window.innerWidth }));
  if (breite.inhalt > breite.fenster + 1) probleme.push(`${name}: ragt seitlich heraus (${breite.inhalt} > ${breite.fenster} px)`);
  for (const f of await zuKlein(page)) probleme.push(`${name}: ${f}`);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  for (const v of axe.violations) for (const n of v.nodes.slice(0, 3)) probleme.push(`${name}: ${v.id} ${n.target.join(' ')}`);
}

const MUSTER = {
  id: 'muster-e2e', titel: 'Muster (erfunden)', eingriff: 'Erfundener Eingriff', muster: true, art: 'ablaufplan', geaendertAm: '2026-12-01T10:00:00.000Z',
  abschnitte: ['praeop', 'intraop', 'postop', 'hygiene', 'risiken'].map((id, i) => ({
    id, titel: ['Präoperativ', 'Intraoperativ', 'Postoperativ', 'Hygiene', 'Risiken und Gegenmaßnahmen'][i],
    zeilen: [{ id: 'z1', text: `Schritt A ${i}` }, { id: 'z2', text: `Schritt B ${i}` }],
  })),
};
const VORTRAG = { ...MUSTER, id: 'vortrag-e2e', titel: 'Fallvorstellung (erfunden)', muster: false, art: 'fallvorstellung',
  abschnitte: [{ id: 'patient', titel: 'Patient (fiktiv)', zeilen: [{ id: 'z1', text: 'Erfundene Person' }] }] };

for (const schema of ['light', 'dark'] as const) {
  test.describe(schema === 'light' ? 'hell' : 'dunkel', () => {
    test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, colorScheme: schema });

    test(`Ablauf-Zustände der Phase-3-Bildschirme am iPhone 14 (${schema === 'light' ? 'hell' : 'dunkel'})`, async ({ page }) => {
      test.setTimeout(150_000);
      const probleme: string[] = [];
      await page.goto('./#/bibliothek');
      await page.getByLabel('Kartenpaket-Datei wählen').setInputFiles('testdaten/faelle.kartenpaket.json');
      await expect(page.getByText('„Übungsfälle mündliche Prüfung (erfunden)“ importiert.')).toBeVisible();
      await nimmAlleAn(page);
      await page.evaluate(async (plaene) => {
        const db = await new Promise<IDBDatabase>((ok, f) => { const r = indexedDB.open('ota-lernapp'); r.onsuccess = () => ok(r.result); r.onerror = () => f(r.error); });
        await new Promise<void>((ok, f) => {
          const tx = db.transaction('ablaufplaene', 'readwrite');
          for (const p of plaene) tx.objectStore('ablaufplaene').put(p);
          tx.oncomplete = () => ok(); tx.onerror = () => f(tx.error);
        });
        db.close();
      }, [MUSTER, VORTRAG]);

      // Mündliche Simulation: laufend, Abhaken, Auswertung
      await page.goto('./#/simulation');
      await page.getByRole('button', { name: 'Simulation starten' }).click();
      await expect(page.getByTestId('sim-restzeit')).toBeVisible();
      await page.getByRole('textbox', { name: /Deine Antwort/ }).fill('Antwort (erfunden)');
      await pruefe(page, 'Simulation läuft', probleme);
      for (let i = 0; i < 12 && await page.getByRole('button', { name: /^(Nächste Frage|Fertig – abhaken)$/ }).count(); i++) {
        await page.getByRole('button', { name: /^(Nächste Frage|Fertig – abhaken)$/ }).click();
      }
      await expect(page.getByRole('button', { name: 'Auswerten' })).toBeVisible();
      await pruefe(page, 'Simulation abhaken', probleme);
      await page.getByRole('button', { name: 'Auswerten' }).click();
      await expect(page.getByRole('heading', { name: /^Auswertung/ })).toBeVisible();
      await pruefe(page, 'Simulation Auswertung', probleme);

      // 90-Minuten-Übung und Vergleich
      await page.goto('./#/ablaufplan/muster-e2e/ueben');
      await expect(page.getByTestId('uebung-restzeit')).toBeVisible();
      await page.getByLabel(/^Präoperativ/).fill('Schritt A 0');
      await pruefe(page, 'Ablaufplan üben', probleme);
      await page.getByRole('button', { name: 'Abgeben und vergleichen' }).click();
      await expect(page.getByTestId('sim-anteil')).toBeVisible();
      await pruefe(page, 'Ablaufplan Vergleich', probleme);

      // Fallvorstellung vortragen
      await page.goto('./#/ablaufplan/vortrag-e2e/vortragen');
      await expect(page.getByTestId('vortrag-restzeit')).toBeVisible();
      await pruefe(page, 'Vortragen', probleme);

      // Teilen-Dialog im Kartenbrowser
      await page.goto('./#/karten');
      await page.getByRole('button', { name: /^Alle \d+ auswählen$/ }).click();
      await page.getByTestId('sammelaktionen').getByRole('button', { name: 'Als Kartenpaket teilen' }).click();
      await page.getByTestId('teilen-bereich').getByRole('button', { name: 'Paket erzeugen' }).click();
      await expect(page.getByTestId('teilen-bereit')).toBeVisible();
      await pruefe(page, 'Teilen', probleme);

      // Rundgang: Hinweisfeld über der Navigation, mit Markierung auf der Seite
      await page.goto('./#/hilfe');
      await page.getByRole('button', { name: 'Rundgang durch die App starten' }).click();
      const rundgang = page.getByTestId('rundgang');
      for (let i = 1; i <= 9; i++) {
        if (i === 1 || i === 2 || i === 9) await pruefe(page, `Rundgang ${i}`, probleme);
        await rundgang.getByRole('button', { name: 'Weiter' }).click();
      }
      await rundgang.getByRole('button', { name: 'Beenden' }).click();

      expect(probleme).toEqual([]);
    });
  });
}
