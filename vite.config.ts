import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { BASE_URL, getAllPublishedSitemapRoutes } from './src/utils/seo';

/**
 * Custom Vite plugin that automatically generates sitemap.xml inside dist/
 * during every production build containing all public routes (static + published papers).
 */
function omrSitemapPlugin(): Plugin {
  return {
    name: 'omr-sitemap-generator',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const today = new Date().toISOString().split('T')[0];
      const urlEntries = getAllPublishedSitemapRoutes().map((route) => {
        const loc = route.path === '/' ? `${BASE_URL}/` : `${BASE_URL}${route.path}`;
        return [
          '  <url>',
          `    <loc>${loc}</loc>`,
          `    <lastmod>${today}</lastmod>`,
          `    <changefreq>${route.changefreq}</changefreq>`,
          `    <priority>${route.priority}</priority>`,
          '  </url>',
        ].join('\n');
      }).join('\n');

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        urlEntries,
        '</urlset>',
        '',
      ].join('\n');

      if (fs.existsSync(distDir)) {
        fs.writeFileSync(path.join(distDir, 'sitemap.xml'), xml, 'utf-8');
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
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
          theme_color: '#047857',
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
          globPatterns: [
            'index.html',
            'assets/index-*.js',
            'assets/index-*.css',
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
                cacheName: 'omrwallah-pages-v27',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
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
      omrSitemapPlugin(),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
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

