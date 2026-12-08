// Erzeugt die PNG-Icons der PWA aus public/favicon.svg (einmalig; Ergebnis wird committet).
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const ziele = [
  ['icon-192.png', 192, false], ['icon-512.png', 512, false],
  ['icon-512-maskable.png', 512, true], ['apple-touch-icon.png', 180, true],
];
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [datei, groesse, vollflaechig] of ziele) {
  await page.setViewportSize({ width: groesse, height: groesse });
  const innen = vollflaechig ? svg.replace('rx="96"', 'rx="0"') : svg;
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${groesse}px;height:${groesse}px;display:block}</style>${innen}`);
  await page.screenshot({ path: new URL(`../public/${datei}`, import.meta.url).pathname, omitBackground: !vollflaechig });
}
await browser.close();
console.log('Icons erzeugt.');
