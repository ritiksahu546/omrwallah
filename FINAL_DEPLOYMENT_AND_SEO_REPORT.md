# OMRWallah — Final Deployment Verification & Google Sitelinks Optimization Report

**Date:** December 11, 2026  
**Scope:** Final release verification, Firebase deployment-target hardening, Google Sitelinks architecture optimization, real-browser 7-viewport responsive testing, Lighthouse & Core Web Vitals measurement, GA4 verification, and rollback planning.  
**Production Safety Policy Respected:** Zero production Firebase rule deployments, zero production Firestore data writes, and zero GitHub/Vercel pushes were executed. All production actions await explicit owner approval.

---

## 1. Executive Release Readiness Summary

| Verification Area | Status | Evidence / Notes |
|---|---|---|
| Firebase Named-DB & Storage Deployment Targets | **VERIFIED** | `firebase.json` explicitly targets Firestore DB `ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40` and Storage bucket `omrwallah.firebasestorage.app`; `.firebaserc` binds project `omrwallah`. |
| Firestore & Storage Security Rules (Real Emulators) | **PASSED (16/16)** | Executed under OpenJDK 21.0.13.1 LTS (`npm run test:security:emulators`). |
| Server Security, Scoring & Account Deletion API Suite | **PASSED (23/23)** | `npm run test:security:api` (RS256 JWT, revoked token check, App Check monitor/enforce, atomic transaction cap, fail-closed quota, distributed rate limiter, retryable account deletion). |
| V27, V28 (5-Option A–E) & Phase 5 Regression Suites | **PASSED (100%)** | `verifyV27.ts` 30/30, `verifyV28.ts` 100%, `verifyPhase5.ts` 10/10. |
| Frontend Secret Exposure Audit (`src/`, `index.html`, `public/`, `dist/`) | **PASSED (0 LEAKS)** | Zero service-account keys, private keys, or Upstash tokens found in client source or compiled `dist/assets/*.js`. |
| HTTP 200 / 404 / 410 Routing Verification | **LOCAL VERIFIED; PREVIEW PENDING** | All 18 routes verified locally under Vercel routing precedence (`200`, `404`, `410` + `X-Robots-Tag`). Live `https://omrwallah.in` baseline confirmed `200`/`404`/`410`. Vercel Preview branch check awaits owner GitHub push. |
| 7-Viewport Responsive Browser Matrix | **PASSED (63/63)** | Playwright Chromium 160 verified `320px`, `360px`, `390px`, `430px`, `768px`, `1024px`, `1440px` across all 9 priority pages — **0 horizontal overflows**, **0 uncaught page errors**. |
| Core User Flows (PDFs, OMR, PYQ, CBT, Auth UI) | **VERIFIED (OAUTH LIVE-TEST PENDING)** | Static PDF (`%PDF-`, 50.5 KB), Creator PDF export, Digital OMR submit + result, PYQ demo submit + scorecard, CBT demo submit + scorecard, and Admin Google Auth UI button all passed in Chromium. Interactive Google OAuth popup sign-in requires a real user session on Preview/Production. |
| Lighthouse & Core Web Vitals | **MEASURED (REAL CLI)** | Desktop Homepage: **Perf 98 / A11y 100 / BP 100 / SEO 100** (LCP 1.0s, CLS 0). SEO **100/100** across all 5 measured routes. Fixed `/pyq` Mobile CLS from `0.785` → **`0`**. |
| Google Sitelinks Architecture Optimization | **COMPLETE** | All 9 priority pages verified with crawlable `<a href>` homepage & nav links, unique titles/H1s, self-canonicals, valid `Organization`/`WebSite`/`WebPage`/`BreadcrumbList` JSON-LD, consistent `OMRWallah` branding, and 62-URL XML sitemap. |
| GA4 Analytics (`G-BRCKWGNR3M`) & Dev/Preview Exclusion | **PASSED** | `G-BRCKWGNR3M` preserved verbatim; real browser confirmed `window['ga-disable-G-BRCKWGNR3M'] === true` and `0` GA network requests on `127.0.0.1`. |

---

## 2. Firebase Deployment Targets Verification

Previously, `firebase.json` omitted explicit `"database"` and `"bucket"` targets, and `.firebaserc` did not exist — creating a deployment hazard where `firebase deploy --only firestore:rules` could target `(default)` instead of the named production database.

### Applied Fixes
1. **`/firebase.json`**:
   - Explicitly bound `"firestore.database"` to `"ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40"` with `"rules": "firestore.rules"`.
   - Explicitly bound `"storage.bucket"` to `"omrwallah.firebasestorage.app"` with `"rules": "storage.rules"`.
2. **`/.firebaserc`** *(created)*:
   - Explicitly bound `"projects": { "default": "omrwallah" }`.
3. **Rule Verification**:
   - Re-ran `npm run test:security:emulators` against the updated `firebase.json` + `.firebaserc` using OpenJDK 21.0.13.1 LTS: **16/16 PASSED** (covering Firestore named-DB owner isolation, privilege escalation blocks, answer key hiding, recent-auth deletion, and Storage Rules named-DB `firestore.get` admin upload authorization).

### Pre-Deploy Target Double-Check Commands (Owner Only)
```bash
firebase use omrwallah
firebase firestore:databases:list --project omrwallah
# Confirm ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40 is listed
```

---

## 3. Server-Only Vercel Environment Variables & Secret Hygiene

### Frontend Credential Audit
Scanned `src/`, `index.html`, `public/`, and compiled `dist/assets/*.js` for `FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_PRIVATE_KEY`, `BEGIN PRIVATE KEY`, `private_key_id`, and `UPSTASH_REDIS_REST_TOKEN`:
- **`dist/assets/*.js` leaks:** `0`
- **Client source leaks:** `0` (only a non-secret JSDoc/code comment in `src/context/AuthContext.tsx` referencing the server env var name)

### Required Server-Only Vercel Environment Variables (Never prefix with `VITE_`)
Configure these in **Vercel Project Settings → Environment Variables** for **Preview** and **Production** (Sensitive / Encrypted):

| Variable | Scope | Required | Purpose |
|---|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT_JSON` *(or `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`)* | Server-only (`api/*`) | **Required** | Firebase Admin REST/JWT auth for `/api/account/delete`, `/api/attempts/start`, `/api/scoring/evaluate`, and distributed Firestore rate limiting. |
| `FIREBASE_DATABASE_ID` | Server-only | **Required** | Must equal `ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40`. |
| `FIREBASE_STORAGE_BUCKET` | Server-only | **Required** | Must equal `omrwallah.firebasestorage.app`. |
| `FIREBASE_WEB_API_KEY` | Server-only | **Required** | Used by `api/_lib/firebaseServerAuth.ts` for token revocation / disabled-user lookups (`accounts:lookup`). |
| `APP_CHECK_ENFORCEMENT` | Server-only | **Required** | Set to `monitor` during initial staged rollout; promote to `enforce` only after verifying live App Check token delivery. |
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | Server-only | Optional | Optional low-latency distributed rate-limit store (if omitted, APIs safely fall back to transactional Firestore rate limiting on the named DB). |

### Safe Public Frontend Variables (`VITE_*`)
- `VITE_ENABLE_APP_CHECK=true` and `VITE_RECAPTCHA_V3_SITE_KEY=<public-site-key>` (only enable once reCAPTCHA v3 site key is registered in Firebase App Check for `omrwallah.in` and Vercel preview domains).

---

## 4. HTTP 200, 404 & 410 Status Verification

### A. Verified Locally Against Built `dist/` (Vercel Precedence & Rewrites)
| Route | Expected | Actual | `X-Robots-Tag` |
|---|---|---|---|
| `/` | `200` | **`200`** | — |
| `/omr-sheet-pdf` | `200` | **`200`** | — |
| `/online-omr-sheet` | `200` | **`200`** | — |
| `/creator` | `200` | **`200`** | — |
| `/ctet-omr-sheet` | `200` | **`200`** | — |
| `/templates` | `200` | **`200`** | — |
| `/pyq` | `200` | **`200`** | — |
| `/cbt` | `200` | **`200`** | — |
| `/mock-tests` | `200` | **`200`** | — |
| `/pyq/ctet/ctet-paper-1-february-2026-set-s` | `200` | **`200`** | — |
| `/cbt/mp-police/mp-police-constable-01-feb-2022-shift-1` | `200` | **`200`** | — |
| `/admin` | `200` | **`200`** | `noindex, nofollow` |
| `/scan` | `410` | **`410`** | `noindex, nofollow` |
| `/scan/legacy-route` | `410` | **`410`** | `noindex, nofollow` |
| `/nonexistent-page-check` | `404` | **`404`** | — (`<meta name="robots" content="noindex, nofollow">`) |
| `/blog/does-not-exist-404` | `404` | **`404`** | — |
| `/pyq/ctet/nonexistent-paper-404` | `404` | **`404`** | — |
| `/cbt/ssc-cgl/nonexistent-cbt-404` | `404` | **`404`** | — |

### B. Live Production Baseline (`https://omrwallah.in`, Pre-Deploy)
- `https://omrwallah.in/` → **`HTTP 200`**
- `https://omrwallah.in/omr-sheet-pdf` → **`HTTP 200`**
- `https://omrwallah.in/scan` → **`HTTP 410`**
- `https://omrwallah.in/nonexistent-404-probe-v281` → **`HTTP 404`**

### C. Pending Vercel Preview Branch Check (Owner Action Required)
Because GitHub pushes and Vercel deployments are held pending owner approval, run this exact probe against your Preview URL once pushed:
```bash
PREVIEW="https://<your-preview-branch>.vercel.app"
for p in "/" "/omr-sheet-pdf" "/online-omr-sheet" "/creator" "/ctet-omr-sheet" "/templates" "/pyq" "/cbt" "/mock-tests" "/admin" "/scan" "/scan/old" "/nonexistent-404" "/pyq/ctet/fake-404"; do
  printf "%-28s -> " "$p"
  curl -sI "$PREVIEW$p" | awk 'NR==1{code=$2} tolower($1)=="x-robots-tag:"{rob=$0} END{print code, rob}'
done
```

---

## 5. Responsive Browser Matrix (All 7 Widths) & Core Flow Testing

Tested in real headless **Chromium 160 (Playwright)** against the compiled production `dist/` across all **9 priority pages** (`/` , `/omr-sheet-pdf`, `/online-omr-sheet`, `/creator`, `/ctet-omr-sheet`, `/templates`, `/pyq`, `/cbt`, `/mock-tests`):

| Viewport | Pages Tested | Passed | Horizontal Overflows (`scrollWidth > innerWidth + 2`) | Uncaught Page Errors | GA4 Requests on Dev Host |
|---|---|---|---|---|---|
| **320px** (`320×568`) | 9 | **9 / 9** | **0** | **0** | **0** |
| **360px** (`360×800`) | 9 | **9 / 9** | **0** | **0** | **0** |
| **390px** (`390×844`) | 9 | **9 / 9** | **0** | **0** | **0** |
| **430px** (`430×932`) | 9 | **9 / 9** | **0** | **0** | **0** |
| **768px** (`768×1024`) | 9 | **9 / 9** | **0** | **0** | **0** |
| **1024px** (`1024×768`) | 9 | **9 / 9** | **0** | **0** | **0** |
| **1440px** (`1440×900`) | 9 | **9 / 9** | **0** | **0** | **0** |

### Core Application Flow Verification
| Flow | Verification Method | Result |
|---|---|---|
| **Static OMR Sheet PDF Download** | HTTP GET `/pdfs/omr-sheet-100-questions.pdf` in Chromium | **PASSED** (`HTTP 200`, `50,540` bytes, `%PDF-` header). |
| **OMR Creator PDF Export** | Navigated to `/creator` → clicked `Download PDF` in Chromium | **PASSED** (`OMRWallah Demo Institute-50Q.pdf`, valid `%PDF-` binary). |
| **Digital OMR Practice Submission & Result** | `/practice` → filled bubbles → submitted → verified redirect & result view | **PASSED** (`/results?attempt=...`, scorecard rendered, 0 errors). |
| **PYQ Split-View Demo Submission & Result** | `/pyq/ctet/ctet-paper-1-demonstration-sample-30q/practice` → filled bubble → submitted | **PASSED** (scorecard rendered, 0 errors). |
| **CBT Demo Attempt Submission & Result** | `/cbt/ssc-cgl/ssc-cgl-demonstration-sample-cbt-24q/attempt` → declaration checkbox → answered → Save & Next → Submit Test | **PASSED** (`/results?attempt=cbt_...`, scorecard rendered, 0 errors). |
| **Server-Side Competitive Scoring** | `scripts/verifyV271Security.ts` (real RS256, `/api/attempts/start` + `/api/scoring/evaluate`, atomic cap, idempotency, 5-option scoring, fail-closed quota) | **PASSED** (100% of API assertions; live Firestore production credentials test pending Preview deploy). |
| **Account Deletion Workflow** | `verifyV271Security.ts` + `testRulesEmulators.ts` (recent auth required, revoked token blocked, partial cleanup preserves login & is retryable, Firestore/Storage owner cleanup) | **PASSED** (API + Emulator verified; live Preview end-to-end test with disposable test account recommended before Production). |
| **Google Authentication** | Verified `GoogleAuthProvider` + `signInWithPopup` + `reauthenticateWithPopup` in `AuthContext.tsx` and verified `"Continue with Google Account"` button renders cleanly on `/admin` in Chromium. *(Note: Student `AuthModal.tsx` uses Email/Password + Guardian Consent; Admin portal uses Google Sign-In.)* | **UI/CODE VERIFIED; LIVE POPUP PENDING** — Interactive Google OAuth requires a live browser user session + Preview/Production domain authorized in Firebase Auth → Settings → Authorized domains. |

---

## 6. Actual Lighthouse & Core Web Vitals Measurements

Measured via **Lighthouse CLI** + **Chromium 160** against the gzipped production `dist/` build served over local HTTP:

| Route & Preset | Perf | A11y | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
|---|---|---|---|---|---|---|---|---|---|
| **`/` (Desktop)** | **98** | **100** | **100** | **100** | 0.5 s | **1.0 s** | **70 ms** | **0** | 0.7 s |
| **`/` (Mobile)** | 56 | **100** | **100** | **100** | 1.5 s | 4.4 s | 2,220 ms | **0.001** | 1.8 s |
| **`/omr-sheet-pdf` (Mobile)** | 51 | **100** | **100** | **100** | 1.4 s | 8.0 s | 1,240 ms | **0.001** | 2.5 s |
| **`/creator` (Mobile)** | 51 | 79 | **100** | **100** | 1.5 s | 5.9 s | 1,880 ms | **0.011** | 1.6 s |
| **`/pyq` (Mobile — Before Fix)** | 29 | **100** | **100** | **100** | 1.4 s | 6.2 s | 1,310 ms | 0.785 | 1.5 s |
| **`/pyq` (Mobile — After CLS Fix)** | **51** | **100** | **100** | **100** | 1.4 s | 6.4 s | 1,580 ms | **0** | 1.7 s |

### Performance Fix Applied During Audit
- **Eliminated `/pyq` Mobile CLS (`0.785` → `0`):** Added `min-h-screen` to the main route `<Suspense>` fallback container in `src/App.tsx` so `<footer>` never jumps into the viewport while lazy route chunks hydrate.

### Honest Performance & Accessibility Follow-Up Notes (Non-Blocking)
1. **Mobile TBT / LCP under 4× CPU throttling:** Desktop Performance is **98/100** (LCP 1.0s, TBT 70ms), while simulated low-end Mobile TBT (1.2–2.2s) is driven by eager `vendor-react` + `vendor-firebase` hydration on landing pages (`AuthProvider` initializes Firebase on initial mount). Re-test real mobile PageSpeed Insights on Vercel's global edge CDN (HTTP/2 + Brotli), and consider deferring Firebase SDK hydration on static landing pages in a future optimization cycle.
2. **`/creator` Mobile Accessibility (79/100):** Lighthouse flagged unlabeled icon-only buttons and control inputs inside the OMR Creator editor toolbar (`button-name`, `label`, `select-name`, `heading-order`). All other measured routes scored **100/100 Accessibility**.

---

## 7. Google Sitelinks Optimization Audit & Improvements

> **Important Note:** Google generates Sitelinks automatically using its own ranking, query-intent, site-structure, and user-engagement algorithms. Structured data and internal-linking improvements strengthen site clarity and eligibility, but **no markup or code change can guarantee Google Sitelinks**.

### Applied Structural Improvements (Preserving All Indexed URLs & Ranking Content)
1. **Crawlable HTML `<a href>` Navigation & Homepage Architecture**:
   - Converted Homepage Hero CTAs, Hero 4-mode cards, Popular Exam action controls, and PYQ/Mock/CBT section cards (`src/pages/HomePage.tsx`) from `<button onClick>` to real crawlable `<a href="/...">` anchors (preserving SPA client-side transitions on normal clicks and native middle-click/crawler support).
   - Converted Workspace Sidebar items (`src/components/common/Sidebar.tsx`) from `<button>` to crawlable `<a href="/...">`.
   - Added direct crawlable Homepage links to **`/online-omr-sheet`** and promoted **`/ctet-omr-sheet`** so **all 8 interior priority pages** are directly linked via `<a href>` from the Homepage DOM:
     - `/omr-sheet-pdf` (2 links), `/online-omr-sheet` (2 links), `/creator` (5 links), `/ctet-omr-sheet` (2 links), `/templates` (3 links), `/pyq` (5 links), `/cbt` (5 links), `/mock-tests` (4 links).
2. **Consistent Brand & Clean Footer Hierarchy**:
   - Standardized brand spelling to **`OMRWallah`** (removed all remaining spaced `"OMR Wallah"` occurrences in `Navbar.tsx`, `Footer.tsx`, and `AuthModal.tsx`).
   - Updated `Navbar.tsx` and `Footer.tsx` to clean root-relative `<a href="/...">` paths, removed arrow/parenthetical suffixes (`(Free) →`) from footer anchors, removed footer links to non-canonical duplicate routes (`/omr-sheet-generator`, `/omr-practice`), and removed duplicated legal links in Footer Column 5.
3. **Structured Data (`src/utils/seo.ts`)**:
   - Emits valid, interconnected `@graph` JSON-LD with `Organization`, `WebSite` (with `inLanguage: "en-IN"`), `WebPage` (linked to `#website`, `#organization`, and `#breadcrumb`), and `BreadcrumbList` strictly on interior pages (`breadcrumbs.length >= 2`, omitted on Homepage to avoid redundant 1-item trails).
   - Zero `AggregateRating`, zero fake reviews, zero misleading schema, zero keyword stuffing.
4. **Priority 9-Page Metadata, Canonicals, H1s & Sitemap Audit**:
   - Verified in prerendered `dist/*/index.html` and `dist/sitemap.xml` (**62 indexed URLs** — all 9 priority pages + all published CTET Feb 2026, REET, and MP Police CMS papers preserved):

| Priority Page | `<title>` | Exact Self-Canonical | Single `<h1>` | JSON-LD Nodes |
|---|---|---|---|---|
| `/` | `OMRWallah — Free Online OMR Sheet Creator, Templates & Practice Portal` | `https://omrwallah.in/` | `Practice Today. Perform Better Tomorrow.` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `FAQPage` |
| `/omr-sheet-pdf` | `OMR Sheet PDF Download (25 to 200 Questions) \| OMRWallah` | `https://omrwallah.in/omr-sheet-pdf` | `Free OMR Sheet PDF Download – 25, 50, 100, 150, 180 & 200 Questions` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList`, `FAQPage` |
| `/online-omr-sheet` | `Online OMR Sheet Practice & Simulator \| OMRWallah` | `https://omrwallah.in/online-omr-sheet` | `Online OMR Sheet – Practice & Evaluate Digitally` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList`, `FAQPage` |
| `/creator` | `OMR Sheet Creator – Design Printable A4 Sheets \| OMRWallah` | `https://omrwallah.in/creator` | `OMR Sheet Creator` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList` |
| `/ctet-omr-sheet` | `CTET OMR Sheet 150 Questions PDF & Practice \| OMRWallah` | `https://omrwallah.in/ctet-omr-sheet` | `CTET OMR Sheet 150 Questions PDF – Free Practice for Paper 1 & 2` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList`, `FAQPage` |
| `/templates` | `Printable OMR Sheet Templates PDF (A4) \| OMRWallah` | `https://omrwallah.in/templates` | `Free Printable OMR Sheet Templates Library` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList` |
| `/pyq` | `Free OMR PYQ Library & Split-View PDF Practice \| OMRWallah` | `https://omrwallah.in/pyq` | `OMR PYQ Library & Split-View Exam Practice` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList` |
| `/cbt` | `Online CBT Exam Practice & Test Simulator \| OMRWallah` | `https://omrwallah.in/cbt` | `Free Online CBT Practice & Exam Simulator` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList` |
| `/mock-tests` | `Free Online Mock Tests & Daily Exam Practice \| OMRWallah` | `https://omrwallah.in/mock-tests` | `Free Online Mock Tests & Custom Practice Builder` | `Organization`, `WebSite`, `WebPage`, `WebApplication`, `BreadcrumbList` |

---

## 8. GA4 Analytics (`G-BRCKWGNR3M`) Verification

- **Measurement ID Preserved:** `G-BRCKWGNR3M` intact in `index.html` and `src/utils/analytics.ts`.
- **Production Host Allowlist:** Strictly permits `omrwallah.in` and `www.omrwallah.in`.
- **Preview & Dev Exclusion:** Verified in real Chromium on `127.0.0.1` (`window['ga-disable-G-BRCKWGNR3M'] === true`, `0` requests to `googletagmanager.com` / `google-analytics.com`) and verified via automated tests for `localhost` and `*.vercel.app` preview hosts.
- **Privacy & Accuracy:** PII stripping (emails, phone numbers, attempt IDs) and attempt-ID deduplication verified via `verifyV27.ts` and `verifyPhase5.ts`.

---

## 9. Remaining Blockers Before Production Go-Live

1. **Owner GitHub Push to Preview Branch:** Push current changes to a non-`main` branch (e.g., `release/v28-1-sitelinks`) so Vercel creates a Preview deployment. Ensure `.env.local` is never committed.
2. **Configure Server-Only Vercel Env Vars (Preview & Production):** Set `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_DATABASE_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_WEB_API_KEY`, and `APP_CHECK_ENFORCEMENT=monitor` in Vercel Project Settings.
3. **Preview Smoke Verification:**
   - Run the Section 4C `curl` script on the Vercel Preview URL to confirm live edge `200`, `404`, and `410` responses and security headers.
   - Add the Preview domain temporarily to Firebase Auth → Settings → Authorized domains and manually test live Google Sign-In (`/admin`), Email Sign-Up/Sign-In, Account Deletion with a disposable test account, and a competitive `/api/attempts/start` → `/api/scoring/evaluate` round-trip.
   - Run PageSpeed Insights on the Preview/Production URL to capture live Vercel Edge (HTTP/2 + Brotli) Mobile & Desktop Lighthouse scores.
4. **Owner Approval to Deploy Firebase Rules:** After Preview passes, deploy Firestore & Storage rules to the verified named database and bucket:
   ```bash
   firebase use omrwallah
   firebase deploy --only firestore:rules,storage --project omrwallah
   ```
5. **Post-Deploy Search Console Check:** After merging to `main`, submit/refresh `https://omrwallah.in/sitemap.xml` in Google Search Console and inspect `/` and the 8 priority interior URLs via URL Inspection.

---

## 10. Rollback Plan

### 1. Instant Frontend & API Rollback (Vercel — < 30 seconds)
- Open **Vercel Dashboard → OMRWallah → Deployments**.
- Locate the previous known-good Production deployment (pre-V28.1) → click **⋮ → Instant Rollback**.
- Or via Git:
  ```bash
  git revert --no-commit <bad-commit-sha>..HEAD
  git commit -m "Rollback to previous stable release"
  git push origin main
  ```

### 2. Firebase Firestore & Storage Rules Rollback (< 1 minute)
- Before deploying new rules, tag the current repository commit:
  ```bash
  git tag pre-v281-rules-backup
  ```
- To roll back immediately via Firebase Console:
  - **Firestore Database** → select `ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40` → **Rules** → select previous release version in left-hand version history → **Publish**.
  - **Storage** → select `omrwallah.firebasestorage.app` → **Rules** → select previous release version → **Publish**.
- Or via CLI from the backup tag:
  ```bash
  git checkout pre-v281-rules-backup -- firestore.rules storage.rules
  firebase deploy --only firestore:rules,storage --project omrwallah
  ```

### 3. Firebase App Check Enforcement Rollback (Zero-Downtime Mitigation)
- If valid users experience `401 APP_CHECK_REQUIRED` errors on custom APIs after enabling enforcement:
  1. Immediately set Vercel environment variable `APP_CHECK_ENFORCEMENT=monitor` and redeploy (or disable enforcement in Firebase Console → App Check).
  2. This preserves full API availability while logging missing/invalid tokens for diagnosis.
