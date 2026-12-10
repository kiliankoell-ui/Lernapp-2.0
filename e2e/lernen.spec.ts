import { readFileSync } from 'node:fs';
import { test, expect, importiereBeispiel, nimmAlleAn, BEISPIEL_PAKET, type BeispielKarte } from './helfer';

const paket = JSON.parse(readFileSync(BEISPIEL_PAKET, 'utf8')) as { karten: BeispielKarte[] };
const ohneLuecken = (t: string) => t.replace(/\{\{c\d+::(.*?)\}\}/g, '');
function findeKarte(text: string): BeispielKarte {
  const k = paket.karten.find((k) => text.includes(k.typ === 'cloze' ? ohneLuecken(k.vorne).slice(0, 15) : k.vorne));
  if (!k) throw new Error('Karte nicht gefunden: ' + text);
  return k;
}

test('Lernsitzung mit allen Kartentypen läuft durch; Quelle zeigt die richtige Seite', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await importiereBeispiel(page);
  await nimmAlleAn(page);
  await page.goto('./#/lernen');

  const typen = new Set<string>();
  let runden = 0;
  while (!(await page.getByTestId('sitzung-ende').isVisible())) {
    expect(++runden).toBeLessThan(30);
    const karte = page.getByTestId('lernkarte');
    await expect(karte).toBeVisible();
    const typ = (await karte.getAttribute('data-typ'))!;
    const daten = findeKarte(await karte.innerText());
    typen.add(typ);

    // Abnahmekriterium 4: Quelle zeigt die richtige Seite des PDFs
    await page.getByRole('button', { name: 'Quelle' }).click();
    const seite = page.getByTestId('pdf-seite');
    await expect(seite).toHaveAttribute('data-seite', String(daten.quelle.seiten[0]));
    await expect(seite).toHaveAttribute('data-zustand', 'fertig');

    if (typ === 'basic' || typ === 'cloze') {
      await page.keyboard.press('Space');                       // Tastenkürzel aufdecken
      await expect(page.getByTestId('antwort').first()).toBeVisible();
      if (typ === 'basic') await expect(page.getByTestId('antwort')).toHaveText(daten.hinten!);
    } else if (typ === 'mc') {
      // absichtlich falsch: nur eine falsche Option
      const falsch = daten.optionen!.findIndex((_, i) => !daten.richtig!.includes(i));
      await karte.getByRole('button', { name: daten.optionen![falsch], exact: true }).click();
      await page.getByRole('button', { name: 'Auflösen' }).click();
      await expect(page.getByRole('button', { name: /^Nochmal/ })).toHaveAttribute('data-vorschlag', 'true');
    } else if (typ === 'reihenfolge') {
      for (const e of daten.elemente!) await karte.getByRole('group', { name: 'Noch einzuordnen' }).getByRole('button', { name: e, exact: true }).click();
      await page.keyboard.press('Space');                       // Leertaste löst auch auf
      await expect(page.getByRole('button', { name: /^Gut/ })).toHaveAttribute('data-vorschlag', 'true');
    } else if (typ === 'zuordnung') {
      for (const p of daten.paare!) await karte.getByRole('group', { name: `Gruppe für ${p.element}` }).getByRole('button', { name: p.gruppe }).click();
      await page.getByRole('button', { name: 'Auflösen' }).click();
      await expect(page.getByRole('button', { name: /^Gut/ })).toHaveAttribute('data-vorschlag', 'true');
    }
    // Bewertung per Taste 4 (Leicht) – Karte wandert direkt in die Wiederholung (Tage)
    await expect(page.getByRole('group', { name: 'Bewertung' })).toBeVisible();
    await page.keyboard.press('4');
    // Nächste Karte ist da, sobald die Bewertungsleiste verschwunden ist (neue Karte ist zugedeckt).
    await expect(page.getByRole('group', { name: 'Bewertung' })).toHaveCount(0);
  }
  expect([...typen].sort()).toEqual(['basic', 'cloze', 'mc', 'reihenfolge', 'zuordnung']);
  expect(runden).toBe(13); // 12 Karten, davon ein Lückentext mit zwei Lücken
  await expect(page.getByText('13 Karten bewertet.')).toBeVisible();
});

test('„Stimmt nicht“ nimmt die Karte sofort aus der Abfrage', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  const erste = await page.getByTestId('lernkarte').innerText();
  await page.getByRole('button', { name: 'Stimmt nicht' }).click();
  await expect(page.getByTestId('lernkarte')).not.toHaveText(erste);
  await page.getByRole('link', { name: 'Prüfen', exact: true }).click();
  await expect(page.getByText('1 Karten warten auf Durchsicht.')).toBeVisible();
  await expect(page.getByTestId('pruef-karte')).toContainText('⚑');
});

test('Nur angenommene Karten erscheinen in der Abfrage', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await page.goto('./#/lernen');
  await expect(page.getByText('Gerade nichts zu lernen.')).toBeVisible();
});

test('Bewertungsknöpfe zeigen die nächste Fälligkeit', async ({ page }) => {
  await importiereBeispiel(page, { pdf: false });
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  await page.getByRole('button', { name: /Aufdecken|Auflösen/ }).click();
  const leiste = page.getByRole('group', { name: 'Bewertung' });
  await expect(leiste.getByRole('button')).toHaveText([/Nochmal ?1 Min\./, /Schwer ?\d+ Min\./, /Gut ?10 Min\./, /Leicht ?\d+ Tage?/]);
});

test('Antwort tippen ohne KI: Vergleich mit der Musterantwort, „Gut“ als Vorschlag bei Übereinstimmung', async ({ page }) => {
  test.setTimeout(90_000);
  await importiereBeispiel(page);
  await nimmAlleAn(page);
  await page.goto('./#/lernen');
  const karte = page.getByTestId('lernkarte');
  const bewertung = page.getByRole('group', { name: 'Bewertung' });
  let geprueft = 0;
  for (let runde = 0; geprueft < 2; runde++) {
    expect(runde).toBeLessThan(30);
    await expect(karte).toBeVisible();
    const typ = await karte.getAttribute('data-typ');
    if (typ === 'basic') {
      const daten = findeKarte(await karte.innerText());
      if (geprueft === 0) await page.getByTestId('antwort-tippen').click();
      // Nach dem ersten Einschalten bleibt das Feld in der Sitzung offen
      const feld = page.getByTestId('antwort-tippen-feld');
      await expect(feld).toBeVisible();
      await feld.fill(geprueft === 0 ? daten.hinten!.toUpperCase() : 'völlig daneben');
      await page.getByRole('button', { name: 'Aufdecken' }).click();
      if (geprueft === 0) {
        await expect(page.getByTestId('antwort-vergleich')).toContainText('Stimmt');
        await expect(page.getByRole('button', { name: /^Gut/ })).toHaveAttribute('data-vorschlag', 'true');
      } else {
        await expect(page.getByTestId('antwort-vergleich')).toContainText('vergleiche selbst');
        await expect(bewertung.locator('[data-vorschlag]')).toHaveCount(0);
      }
      geprueft++;
    } else {
      await page.keyboard.press('Space');
      if (!(await bewertung.isVisible())) await page.getByRole('button', { name: 'Auflösen' }).click();
    }
    await expect(bewertung).toBeVisible();
    await page.keyboard.press('4');
    await expect(bewertung).toHaveCount(0);
  }
});
