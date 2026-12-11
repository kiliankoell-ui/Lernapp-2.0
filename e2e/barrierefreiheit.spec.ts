import AxeBuilder from '@axe-core/playwright';
import { test, expect, importiereBeispiel, nimmAlleAn } from './helfer';

// Automatische Barrierefreiheits-Prüfung (axe, WCAG 2.1 A/AA) aller Bildschirme in hellem und dunklem Modus.
const SEITEN = ['heute', 'lernpfad', 'pruefen', 'bibliothek', 'mehr', 'einstellungen', 'karten', 'glossar', 'pruefungen',
  'pruefung/neu', 'probeklausur', 'statistik', 'erfolge', 'verwechslungen', 'suche?q=magen', 'tutor', 'karte/neu', 'bildkarte/neu', 'lernen',
  'ausbildung', 'ausbildung/1', 'simulation', 'karte/neu?typ=fall', 'praxis', 'ablaufplan/neu?art=ablaufplan', 'ablaufplan/neu?art=fallvorstellung', 'simulation?art=reflexion', 'hilfe', 'neuigkeiten'];

for (const schema of ['light', 'dark'] as const) {
  test(`Barrierefreiheit (axe, ${schema === 'light' ? 'hell' : 'dunkel'})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme: schema });
    await importiereBeispiel(page);
    await nimmAlleAn(page);
    await page.goto('./#/bibliothek');
    const dokId = /#\/dokument\/([^?]+)/.exec((await page.locator('main a[href*="dokument/"]').first().getAttribute('href')) ?? '')?.[1];
    const seiten = [...SEITEN, `dokument/${dokId}?seite=18`, `vorschlaege/${dokId}`];

    const verstoesse: string[] = [];
    for (const s of seiten) {
      await page.goto(`./#/${s}`);
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await page.waitForTimeout(400);
      const ergebnis = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      for (const v of ergebnis.violations) {
        for (const n of v.nodes.slice(0, 3)) verstoesse.push(`${s}: ${v.id} (${v.impact}) ${n.target.join(' ')} – ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`);
      }
    }
    expect(verstoesse).toEqual([]);
  });
}
