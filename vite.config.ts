/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { cpSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

// Versionsangabe für die Einstellungen: kurzer Commit + Baudatum (zeigt, ob ein Update angekommen ist).
function appVersion(): string {
  let sha = process.env.GITHUB_SHA ?? '';
  if (!sha) { try { sha = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { sha = ''; } }
  const datum = new Date().toISOString().slice(0, 10);
  return sha ? `${datum} (${sha.slice(0, 7)})` : datum;
}

// pdf.js braucht Standardschriften und WASM-Decoder. Wir liefern sie selbst aus (public/pdfjs, nicht
// im Repository), damit zur Laufzeit nie ein CDN angefragt wird und alles im Precache liegt.
function pdfjsDateien() {
  return {
    name: 'pdfjs-dateien',
    buildStart() {
      const ziel = 'public/pdfjs';
      mkdirSync(ziel, { recursive: true });
      cpSync('node_modules/pdfjs-dist/standard_fonts', `${ziel}/standard_fonts`, { recursive: true });
      mkdirSync(`${ziel}/wasm`, { recursive: true });
      for (const f of ['openjpeg.wasm', 'qcms_bg.wasm', 'jbig2.wasm', 'openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js']) {
        cpSync(`node_modules/pdfjs-dist/wasm/${f}`, `${ziel}/wasm/${f}`);
      }
    },
  };
}

// base './' : funktioniert unter jedem Pfad (GitHub Pages /Lernapp-2.0/, Netlify, lokal).
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  plugins: [
    pdfjsDateien(),
    react(),
    VitePWA({
      // Kein automatisches Neuladen: neue Versionen warten auf „Neu laden“ (siehe src/ui/update.ts).
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'OTA-Lern-App',
        short_name: 'OTA lernen',
        description: 'Karteikarten für die OTA-Ausbildung – offline, ohne Konto.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f7f9',
        theme_color: '#1f6f78',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,ico,webmanifest,pfb,ttf,wasm,json,pdf}'],
        // pdf.js-Worker ist groß; trotzdem vorab cachen, sonst keine Folien offline.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    pool: 'vmThreads',
  },
});
