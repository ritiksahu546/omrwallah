/**
 * Offline SEO sanity checks for public/sitemap.xml.
 * No network, no env/secrets: reads only files inside this repo.
 * Run: tsx scripts/verifySeo.ts   (exit 1 on any failure)
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sitemapPath = path.join(rootDir, 'public', 'sitemap.xml');
const publicDir = path.join(rootDir, 'public');

// Private / app-only routes that must never appear in the sitemap.
// Keep in sync with the X-Robots-Tag list in vercel.json.
const PRIVATE_PATHS = [
  '/admin',
  '/dashboard',
  '/saved',
  '/tests',
  '/analytics',
  '/profile',
  '/settings',
  '/results',
  '/login',
  '/signin',
  '/signup',
  '/register',
  '/auth',
  '/account',
  '/forgot-password',
  '/reset-password',
  '/mock-tests/custom',
  '/mock-tests/daily',
  '/pyq/local-practice',
  '/my-purchases',
  '/api',
];

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (ok) {
    console.log(`PASS  ${label}${detail ? ` (${detail})` : ''}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${label}${detail ? ` (${detail})` : ''}`);
  }
}

if (!existsSync(sitemapPath)) {
  console.log(`FAIL  public/sitemap.xml exists (${sitemapPath} missing)`);
  process.exit(1);
}

const xml = readFileSync(sitemapPath, 'utf-8');

// Page URLs are plain <loc>; image URLs are <image:loc> (matched separately).
const pageLocs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
const imageLocs = [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1].trim());

check('sitemap has URLs', pageLocs.length > 0, `${pageLocs.length} urls`);

const seen = new Set<string>();
const duplicates: string[] = [];
for (const loc of pageLocs) {
  if (seen.has(loc)) duplicates.push(loc);
  seen.add(loc);
}
check('duplicate URLs = 0', duplicates.length === 0, duplicates.slice(0, 5).join(', ') || 'none');

const privateHits: string[] = [];
const offHost: string[] = [];
for (const loc of pageLocs) {
  let url: URL;
  try {
    url = new URL(loc);
  } catch {
    offHost.push(loc);
    continue;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'omrwallah.in') {
    offHost.push(loc);
  }
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  if (PRIVATE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    privateHits.push(loc);
  }
}
check('private URLs = 0', privateHits.length === 0, privateHits.slice(0, 5).join(', ') || 'none');
check('all URLs are https://omrwallah.in', offHost.length === 0, offHost.slice(0, 5).join(', ') || 'none');

const missingImages: string[] = [];
for (const imageLoc of imageLocs) {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(imageLoc).pathname);
  } catch {
    missingImages.push(imageLoc);
    continue;
  }
  if (!existsSync(path.join(publicDir, pathname))) {
    missingImages.push(imageLoc);
  }
}
check(
  'image entries point to existing public/ files',
  missingImages.length === 0,
  `${imageLocs.length} image entries, ${new Set(imageLocs).size} unique` +
    (missingImages.length ? `; missing: ${missingImages.slice(0, 5).join(', ')}` : ''),
);


// Manifest ke har published paper + uska exam hub sitemap me hona chahiye.
// (31 Dec 2026 audit: naye CBT papers apply ke baad sitemap refresh na hone se
// 113 paper + unke hub sitemap se bahar reh gaye the.)
const manifestPath = path.join(rootDir, 'src', 'data', 'publishedCmsRoutes.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
    routes?: Array<{ path?: string; examSlug?: string; routeKey?: string }>;
  };
  const locSet = new Set(pageLocs.map((l) => new URL(l).pathname.replace(/\/+$/, '') || '/'));
  const missing: string[] = [];
  for (const r of manifest.routes || []) {
    if (!r.path) continue;
    if (!locSet.has(r.path)) missing.push(r.path);
    const prefix = (r.routeKey || '').split('/')[0];
    if (prefix && r.examSlug && !locSet.has(`/${prefix}/${r.examSlug}`)) {
      missing.push(`/${prefix}/${r.examSlug} (hub)`);
    }
  }
  check(
    'manifest papers + hubs all in sitemap',
    missing.length === 0,
    missing.length ? `${missing.length} missing: ${[...new Set(missing)].slice(0, 5).join(', ')}` : `${(manifest.routes || []).length} papers`,
  );
} else {
  check('manifest papers + hubs all in sitemap', false, 'publishedCmsRoutes.json missing');
}

if (failures > 0) {
  console.log(`\nverifySeo: ${failures} check(s) FAILED`);
  process.exit(1);
}
console.log(`\nverifySeo: ALL CHECKS PASS (${pageLocs.length} urls, ${imageLocs.length} image entries)`);
