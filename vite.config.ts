import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// NOTE: sitemap.xml is generated ONLY by scripts/prerender.tsx
// (`npm run generate:sitemap`, and the full `npm run build` pipeline).
// Do not add a Vite sitemap plugin here: a second generator produced a
// build-date lastmod sitemap without image entries and silently won
// whenever only `vite build` ran.

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // Auto registerSW.js me .catch nahi hota: sw.js fetch ek pal ke
        // liye fail ho (network/deploy window) to unhandled rejection
        // Sentry me chala jata tha (31 Dec 20:42, /neet-omr-sheet).
        // Registration ab src/lib/serviceWorker.ts se catch ke saath hoti hai.
        injectRegister: false,
        includeAssets: [
          'favicon.ico',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'images/omrwallah-logo.png',
        ],
        manifest: {
          id: '/',
          name: 'OMRWallah — Free OMR Sheet Maker, PYQ & CBT Exam Practice',
          short_name: 'OMRWallah',
          description: 'Create printable A4 OMR sheets, practice NEET/CTET/SSC/JEE PYQs and CBT mock tests online for free.',
          theme_color: '#2563EB',
          background_color: '#ffffff',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/favicon-32x32.png',
              sizes: '32x32',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 1024 * 1024,
          // index.html / index chunk precache NAHI: deploy ke baad purana
          // precached shell purane chunk hash maangta tha (1 Jan 2027,
          // 10 pages dynamic-import error). Shell hamesha network se.
          globPatterns: [
            'assets/vendor-react-*.js',
            'favicon.ico',
            'favicon-32x32.png',
            'apple-touch-icon.png',
            'pwa-192x192.png',
            'images/omrwallah-logo.png',
            'manifest.webmanifest',
          ],
          navigateFallbackDenylist: [
            /^\/sitemap\.xml$/,
            /^\/robots\.txt$/,
            /^\/llms\.txt$/,
            /^\/api\//,
            /^\/pdfs\//,
            /^\/free-kit\//,
            /^\/pyq-pdfs\//,
            /\.pdf$/i,
            /^\/images\//,
            /^\/404\.html$/,
          ],
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) => {
                if (request.mode !== 'navigate') return false;
                const p = url.pathname.toLowerCase();
                if (
                  p.endsWith('.pdf') ||
                  p.startsWith('/free-kit/') ||
                  p.startsWith('/pdfs/') ||
                  p.startsWith('/pyq-pdfs/') ||
                  p.startsWith('/api/')
                ) {
                  return false;
                }
                return true;
              },
              handler: 'NetworkFirst',
              options: {
                cacheName: 'omrwallah-pages-v28',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/assets/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'omrwallah-assets-v1',
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/images/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'omrwallah-images-v1',
                expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('@sentry/')) {
              return 'vendor-sentry';
            }
            if (
              id.includes('/react-dom/') ||
              id.includes('/react/') ||
              id.includes('/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('@firebase/storage') || id.includes('firebase/storage')) {
              return 'vendor-firebase-storage';
            }
            if (id.includes('@firebase/app-check') || id.includes('firebase/app-check')) {
              return 'vendor-firebase-appcheck';
            }
            if (id.includes('@firebase/') || id.includes('/firebase/') || id.includes('/idb/')) {
              return 'vendor-firebase';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('/fflate/') || id.includes('/xlsx/')) {
              return 'vendor-xlsx';
            }
            if (id.includes('/pdf-lib/') || id.includes('/@pdf-lib/')) {
              return 'vendor-pdf-lib';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

