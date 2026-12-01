// Vite (construction) + PWA (manifest, service worker personnalisé src/sw.js).
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './', // chemins relatifs : fonctionne à n'importe quelle adresse HTTPS
  plugins: [
    VitePWA({
      strategies: 'injectManifest', // service worker écrit à la main (rappels, notifications)
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectRegister: false, // enregistré dans src/main.js
      includeAssets: ['icons/*.png'],
      injectManifest: {
        rollupFormat: 'iife',
        globPatterns: ['**/*.{js,mjs,css,html,png,svg,woff2,webmanifest}'],
        globIgnores: ['budget/**'], // Mon Budget a son propre service worker
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
      manifest: {
        id: './',
        name: 'MedStudy de Iss Boly',
        short_name: 'MedStudy',
        description: 'Application d’étude médicale – Licence 3, Semestre 5',
        lang: 'fr',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#fbf7f9',
        theme_color: '#8e3b63',
        categories: ['education', 'medical'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Importer un cours', short_name: 'Importer', url: './#/importer', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Objectifs du jour', short_name: 'Objectifs', url: './#/objectifs', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    alias: { mammoth: 'mammoth/mammoth.browser.js' },
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
});
