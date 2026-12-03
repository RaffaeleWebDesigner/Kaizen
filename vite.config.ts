import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE: "/" per Netlify o sviluppo locale, "/Kaizen/" per GitHub Pages (impostato dal workflow).
const base = process.env.BASE ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Metodo Kaizen',
        short_name: 'Kaizen',
        description: 'Registra le sedute in palestra e guarda crescere la continuità.',
        lang: 'it',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0a0a0a',
        theme_color: '#0a0a0a',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: 'index.html',
        // foto degli esercizi: scaricate solo quando servono, poi restano offline
        runtimeCaching: [{
          urlPattern: /\/esercizi\/.*\.webp$/,
          handler: 'CacheFirst',
          options: { cacheName: 'esercizi-foto', expiration: { maxEntries: 200 } },
        }],
      },
    }),
  ],
  build: {
    rollupOptions: { output: { manualChunks: { charts: ['recharts'], vendor: ['react', 'react-dom', 'react-router-dom', 'dexie', 'dexie-react-hooks'] } } },
  },
  test: { environment: 'node' },
} as any);
