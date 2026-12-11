import { test, expect, importiereBeispiel, nimmAlleAn, zuKlein } from './helfer';

// Alle Bildschirme in den Größen der Zielgeräte: nichts ragt seitlich heraus, jede Trefffläche ≥ 44 px.
const GERAETE = [
  { name: 'iPhone 14', viewport: { width: 390, height: 664 }, touch: true },
  { name: 'iPad Air hoch', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'iPad Air quer', viewport: { width: 1180, height: 820 }, touch: true },
  { name: 'Surface Pro 7', viewport: { width: 1368, height: 912 }, touch: true },
];

const SEITEN = ['heute', 'lernpfad', 'pruefen', 'bibliothek', 'mehr', 'einstellungen', 'karten', 'glossar', 'pruefungen',
  'pruefung/neu', 'probeklausur', 'statistik', 'erfolge', 'verwechslungen', 'suche?q=magen', 'tutor', 'karte/neu', 'bildkarte/neu', 'lernen',
  'ausbildung', 'ausbildung/1', 'simulation', 'karte/neu?typ=fall', 'praxis', 'ablaufplan/neu?art=ablaufplan', 'ablaufplan/neu?art=fallvorstellung', 'simulation?art=reflexion', 'hilfe', 'neuigkeiten'];

for (const g of GERAETE) {
  test.describe(g.name, () => {
    test.use({ viewport: g.viewport, hasTouch: g.touch });

    test(`${g.name}: kein seitliches Überlaufen, Treffflächen ≥ 44 px`, async ({ page }) => {
      test.setTimeout(120_000);
      await importiereBeispiel(page);
      await nimmAlleAn(page);
      await page.goto('./#/bibliothek');
      const dokLink = await page.locator('main a[href*="dokument/"]').first().getAttribute('href');
      const dokId = /#\/dokument\/([^?]+)/.exec(dokLink ?? '')?.[1];
      const seiten = [...SEITEN, ...(dokId ? [`dokument/${dokId}?seite=18`, `vorschlaege/${dokId}`] : [])];
      expect(dokId, 'Link zur Folienansicht gefunden').toBeTruthy();

      const probleme: string[] = [];
      for (const s of seiten) {
        await page.goto(`./#/${s}`);
        await expect(page.locator('main h1, main h2').first()).toBeVisible();
        await page.waitForTimeout(300);
        const breite = await page.evaluate(() => ({ inhalt: document.documentElement.scrollWidth, fenster: window.innerWidth }));
        if (breite.inhalt > breite.fenster + 1) probleme.push(`${s}: ragt seitlich heraus (${breite.inhalt} > ${breite.fenster} px)`);
        for (const f of await zuKlein(page)) probleme.push(`${s}: ${f}`);
      }
      expect(probleme, `Probleme auf ${g.name}`).toEqual([]);
    });
  });
}
