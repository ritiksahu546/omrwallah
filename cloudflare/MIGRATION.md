# OMRWallah: Vercel → Cloudflare Pages migration (preparation)

Status on 2027-01-01: **prepared, NOT cut over.** Live omrwallah.in still
runs on Vercel. Nothing in this change alters live behaviour: `functions/`,
`wrangler.toml`, `public/_headers` and `public/_redirects` are all inert
on Vercel.

Why: Vercel Hobby CDN requests at ~82.9% of the rolling 30-day 1M limit
(829K used, ~27.6K/day average). Cloudflare Pages static requests and
bandwidth are unlimited on the free plan; Pages Functions get
100,000 requests/day free.

## What was prepared in the repo

| Piece | File(s) | Notes |
|---|---|---|
| Pages config | `wrangler.toml` | `nodejs_compat` flag is mandatory (Buffer, node:crypto, node:stream, process.env) |
| API routes | `functions/api/**` (17 routes) | Existing `/api` handlers reused unchanged via adapter |
| API adapter | `functions/_adapter.ts` | Fetch Request → Vercel-style req/res; streaming, raw webhook body, security headers |
| Rewrite aliases | `functions/api/health.ts`, `auth/bridge.ts`, `test-pass/*.ts` | Same query flags as vercel.json rewrites |
| Retired scanner | `functions/scan.ts`, `functions/scan/[[path]].ts` | 410 Gone, same as `/api/gone` |
| Headers | `public/_headers` | 1:1 conversion of vercel.json headers (CSP, cache, noindex) |
| Redirects | `public/_redirects` | `/admin/*` shell, custom mock-test attempt shell |

Capacity check (dist on 2027-01-01): 2,840 files (Pages limit 20,000),
121.6 MB total, largest file 1.21 MB (Pages per-file limit 25 MiB). OK.

## Cutover checklist (do in order, none of this is done yet)

1. **Cloudflare account + Pages project**
   - Create Cloudflare account (Ritik), Workers & Pages → Create → Pages →
     Connect to Git → repo `ritiksahu546/omrwallah`, production branch `main`.
   - Build command: `npm run build` · Output directory: `dist` · Root: `/`
   - Add build env var `NODE_VERSION=22`.
   - First deploy lands on `omrwallah.pages.dev` — live site untouched.
2. **Environment variables** (Pages project → Settings → Variables and
   secrets; set for Production **and** Preview). Copy values from Vercel
   project settings — Ritik pastes secrets himself, never via chat.
   - Build-time (VITE_*): `VITE_BACKEND`, `VITE_SUPABASE_URL`,
     `VITE_SUPABASE_ANON_KEY`, `VITE_SENTRY_DSN`,
     `VITE_FIREBASE_APPCHECK_SITE_KEY`, `VITE_DEV_ADMIN_UIDS`
     (skip `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN` in production).
   - Runtime secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
     `SUPABASE_ANON_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
     `RAZORPAY_WEBHOOK_SECRET`, `BLOB_READ_WRITE_TOKEN`,
     `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_PROJECT_ID`,
     `FIREBASE_PROJECT_NUMBER`, `FIREBASE_CLIENT_EMAIL`,
     `FIREBASE_PRIVATE_KEY`, `FIREBASE_FIRESTORE_DATABASE_ID`,
     `FIREBASE_STORAGE_BUCKET`, `APPCHECK_ENFORCEMENT_MODE`,
     `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`,
     `MAX_SERVER_EVALS_PER_PAPER`, `MAX_SERVER_EVALS_PER_COMPETITIVE_PAPER`,
     `APP_URL` (= https://omrwallah.in).
   - `VERCEL_GIT_COMMIT_SHA` is Vercel-only; code must tolerate its absence
     (verify on preview).
3. **Preview test on `*.pages.dev`** (signed-out + signed-in, mobile):
   homepage/slider, `/omr-sheet-pdf` download, OMR practice, CBT practice,
   PYQ paper open, `/notes` sample, login (Google), Test Pass checkout
   (Razorpay test mode or ₹1 live check by Ritik), planner download,
   `/api/health`, `/api/public/catalog`, `/ads.txt` 200 text/plain,
   `/sw.js` no-cache, `/.well-known/assetlinks.json` 200, `/scan` 410,
   unknown URL 404, www redirect rule (step 5) once domain attached.
4. **Auth allowlists**
   - Firebase Console → Authentication → Authorized domains: add
     `omrwallah.pages.dev` (preview testing); `omrwallah.in` already there.
   - Supabase → Authentication → URL configuration: site URL stays
     https://omrwallah.in; add pages.dev only if preview login is tested.
5. **Domain + DNS (the actual cutover — Ritik's explicit go-ahead)**
   - Add `omrwallah.in` zone to Cloudflare, copy existing DNS records
     (check MX/TXT/SPF/DKIM, kids.omrwallah.in, support mail records),
     then change nameservers at the registrar. TTL: lower 24h before.
   - Pages project → Custom domains: add `omrwallah.in` and
     `www.omrwallah.in`.
   - Zone → Rules → Redirect Rules: hostname equals `www.omrwallah.in` →
     301 to `https://omrwallah.in` + path (replaces vercel.json host rule).
   - SSL/TLS mode: Full (strict). Always Use HTTPS on.
   - Keep the Vercel project running for at least 7 days as rollback.
6. **After cutover verify**: homepage, catalog API, login, one real
   checkout + webhook delivery in Razorpay dashboard (webhook URL is
   unchanged — same domain), notes PDF delivery, GA4 realtime, AdSense
   ads.txt status, Search Console (no change expected), TWA app opens
   without URL bar (assetlinks is same-domain, unchanged).
7. **Rollback**: point DNS back to Vercel (nameservers or A/CNAME records
   recorded before cutover). No code change needed either way.

## Known risks to verify on the preview deployment

- **`@vercel/blob` SDK inside Workers runtime** (used by
  `api/_lib/plannerDelivery.ts`, `publicCatalogSnapshot.ts`,
  `testPassPaperPdf.ts`): token-based REST should work from anywhere, but
  must be proven on pages.dev (planner download + paid paper PDF + notes).
  If it fails: replace those three call sites with direct Blob REST calls,
  or move private PDFs to Cloudflare R2 (later, separate task). Do not
  cut over until paid delivery works on preview.
- **`node:fs` fallback** in `api/_lib/firebaseServerAuth.ts` reads
  `firebase-applet-config.json` if present; on Pages the file is absent
  and env vars are used. Confirm login + auth bridge on preview.
- **Functions CPU limits**: free plan CPU time per request is small;
  catalog + scoring handlers are the heaviest. Watch preview logs; if CPU
  errors appear, Workers Paid ($5/mo) raises limits — still far cheaper
  than Vercel Pro for this traffic.
- **Build time**: `npm run build` runs PDF generation + prerender
  (prebuild). Pages free build limit is 20 min/build, 500 builds/month.
  Time the first preview build.
- **Service worker**: same domain + same `/sw.js` path, so existing
  installs update normally. `_headers` keeps `no-cache` on `/sw.js`.
- **CSP**: copied verbatim. Cloudflare Web Analytics beacon is NOT added;
  if enabled later, CSP must allow `static.cloudflareinsights.com`.

## Explicitly unchanged by migration

Supabase database, Firebase login, Razorpay (same webhook URL), GA4
property, AdSense publisher, sitemap/SEO URLs, Play Store TWA
(package `in.omrwallah.app`, assetlinks on same domain), Telegram/Quora/
Pinterest promotion. Kids store (kids.omrwallah.in) is a separate project
and is NOT part of this migration.
