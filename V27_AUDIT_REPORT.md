# OMRWallah V27 — Production Security, Bug Fixes, SEO & Performance Audit Report

**Audit Date:** December 10, 2026  
**Codebase Audited:** OMRWallah V26 → Upgraded to V27  
**Production Preservation Status:** All existing features, published papers (CTET, UPTET, JEE Main, MP Police), Firebase data, branding, 53 sitemap URLs, canonical URLs, 100% free launch model, retired `/scan`, and GA4 Measurement ID (`G-BRCKWGNR3M`) preserved verbatim. **Production `firestore.rules` and `storage.rules` were NOT deployed** (awaiting explicit owner approval).

---

## 1. Confirmed Bugs & Security Findings (V26 Baseline)

| # | Area | Severity | Confirmed V26 Issue | Root Cause |
|---|------|----------|---------------------|------------|
| 1 | **Security / DPDP** | Critical | Self-service account deletion conflicted with `firestore.rules` and failed silently on cloud cleanup | `users/{userId}` and `attempts/{attemptId}` had `allow delete: if false`, while `deleteAllUserFirestoreData` caught errors in an empty/swallowing catch block and still deleted Firebase Auth / reported success. |
| 2 | **Security / Storage** | Critical | `storage.rules` blocked owner file deletions & allowed SVG uploads | `allow write` checked `request.resource.size` and `contentType`, which evaluates to `null` on `delete` operations; `image/svg+xml` enabled stored XSS if served inline. |
| 3 | **Security / Privilege Escalation** | High | Firestore user & student collection rules lacked strict field allowlists | `users/{userId}`, `omr_sheets`, `test_results`, `attempts`, `results`, and `bookmarks` did not enforce `.keys().hasOnly(...)` / `.affectedKeys().hasOnly(...)` allowlists. |
| 4 | **Security / Competitive Integrity** | High | Answer keys readable client-side with no server-side scoring boundary | `answerKeys` lacked `competitiveLocked` / `evaluationMode` guards, and no server-side scoring route or immutable `serverEvaluations` collection existed. |
| 5 | **Security / HTTP Headers & Routing** | High | Missing global CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy; retired `/scan` lacked HTTP 410; catch-all SPA rewrite masked 404s | `vercel.json` and `firebase.json` lacked full security headers, served SPA `index.html` for unknown URLs (soft-404), and did not return HTTP 410 for `/scan`. |
| 6 | **Digital OMR — Auto-Next** | High | Auto-Next skipped/dropped last marked answer on rapid clicks | React 19 state batching read stale `markedAnswers` closure instead of synchronous ref state inside `PracticeOMRPage.tsx`. |
| 7 | **Digital OMR — Incomplete/Empty Answer Key** | Critical | Submitting with an empty or partial answer key silently stopped the timer or blocked completion without preserving responses | Submit handler halted without presenting an explicit choice (*Return to Test* / *Enter Answer Key* / *Submit & Evaluate Later*), and `evaluatePracticeAttempt` assumed complete keys. |
| 8 | **Digital OMR / PYQ / CBT — Duplicate Submissions** | High | Rapid double-clicks or two open tabs could submit the same attempt twice or clear session before persistence finished | `PracticeOMRPage` cleared persisted session before confirming save, and lacked cross-tab locking (`localStorage` lock + `storage` event sync). |
| 9 | **SEO / Crawler Directives** | Medium | `robots.txt` did not disallow `/admin`, `/analytics`, `/api/`; `llms.txt` omitted PYQ/CBT/Mock hubs & Copyright Policy; `prerender.tsx` did not emit `404.html` or idempotent `#root` replacement | Legacy V23 `robots.txt` / `llms.txt` predated V26 PYQ/CBT/Mock hubs; `prerender.tsx` relied on single-pass `renderToString` against empty `#root`. |
| 10 | **Performance / Bundle Bloat** | High | Main JS entry bundle was **1,300 KB**, brand logo was **765.9 KB** (1254×1254 px), `xlsx` (~430 KB) was eagerly bundled into `AdminPortalRouter`, and 6 unused/duplicate packages remained in `package.json` | All secondary public routes were eagerly imported in `src/App.tsx`; `manualChunks` missed `react-dom/client`, `firebase/storage`, `firebase/app-check`, and `xlsx`; logo PNG was unoptimized; unused deps (`@google/genai`, `canvas-confetti`, `express`, `html2canvas`, `html2canvas-pro`, `motion`) were never removed. |
| 11 | **PWA Stale Cache Risk** | Medium | Workbox config lacked `cleanupOutdatedCaches`, `skipWaiting`, `clientsClaim`, navigation `NetworkFirst`, and stale-chunk recovery | After deployments, cached HTML shells could reference retired hashed JS chunks without auto-recovering. |

---

## 2. Files Created & Modified

### Security, Server Endpoints & Rules
- **Modified:** `firestore.rules` *(NOT deployed — awaiting owner approval)*
- **Modified:** `storage.rules` *(NOT deployed — awaiting owner approval)*
- **Modified:** `firebase-blueprint.json` *(updated to `27.0.0-security-hardened`)*
- **Modified:** `vercel.json`, `firebase.json`, `.env.example`
- **Created:** `api/_lib/firebaseServerAuth.ts` *(JWT verification via Google JWKS + Firestore/Storage/Identity Toolkit REST helpers)*
- **Created:** `api/account/delete.ts` *(authenticated server-side account deletion with recent-auth 5-min check, full cloud cleanup, fail-closed reporting)*
- **Created:** `api/scoring/evaluate.ts` *(trusted server-side competitive scoring endpoint writing immutable `serverEvaluations`)*
- **Created:** `api/gone.ts` *(returns genuine HTTP `410 Gone` + `X-Robots-Tag: noindex, nofollow` for retired `/scan`)*
- **Created:** `tests/firestore.rules.test.ts` *(emulator + static security rules test suite)*
- **Modified:** `src/lib/firebase.ts` *(exported `storage`; staged Firebase App Check with `VITE_FIREBASE_APPCHECK_SITE_KEY`)*
- **Modified:** `src/services/omrFirebaseService.ts` *(fail-closed `deleteAllUserCloudData`, `requestServerAccountDeletion`, `requestServerSideScoring`)*
- **Modified:** `src/context/AuthContext.tsx` *(recent-auth enforcement <= 5 min, server-first deletion, fail-closed retryable error state)*
- **Modified:** `src/components/common/AccountDataDeletionSection.tsx` *(displays full deletion scope, failed step breakdown, and **Retry Account Deletion** button)*

### Digital OMR, PYQ, CBT & Mock Fixes
- **Modified:** `src/types/omr.ts` *(`evaluationPending`, `evaluatedQuestionsCount`)*
- **Modified:** `src/utils/practiceEngine.ts` *(empty/partial key evaluation, exact `unattempted`, cross-tab submit locks & completed-attempt guards)*
- **Modified:** `src/pages/PracticeOMRPage.tsx` *(`markedAnswersRef` Auto-Next fix, incomplete/empty key modal with Evaluate Later, save-before-clear persistence, cross-tab lock + `storage` listener, Clear All Bubbles confirmation modal, 320px-safe `>= 44px` mobile dock)*
- **Modified:** `src/pages/ResultsPage.tsx` *(Answer Key Pending banner, post-submission complete/partial key save, `"Pending Key"` badges)*
- **Modified:** `src/pages/pyq/PYQPracticeWorkspace.tsx`, `src/pages/cbt/CBTExamWorkspace.tsx` *(cross-tab duplicate submission locks)*
- **Modified:** `src/pages/pyq/PYQLibraryPage.tsx`, `src/pages/cbt/CBTLibraryPage.tsx` *(explicit **Genuine PYQ Paper • Official Source** vs **Demonstration / Sample** / **Mini Mock Test** badges)*

### SEO, AEO, GEO, Responsive UX & Analytics
- **Modified:** `public/robots.txt`, `public/llms.txt`
- **Modified:** `scripts/prerender.tsx` *(two-pass `renderToPipeableStream` warm-up + `renderToString` pure static HTML, idempotent `#root` & tag injection, emits `dist/404.html` and `dist/scan.html`)*
- **Modified:** `src/utils/analytics.ts` *(added `practice_completed` & `result_viewed` to `attempt_id` dedupe, added phone/numeric ID PII blocking)*
- **Modified:** `src/components/common/Navbar.tsx` *(`fetchPriority="high"` logo, 320px header overflow fix, `min-h-[44px]` drawer items)*
- **Modified:** `src/components/pyq/LazyPdfViewer.tsx` *(mobile-friendly 40px+ PDF toolbar controls)*
- **Modified:** `src/pages/exams/CtetOMRGuidePage.tsx`, `SscOMRGuidePage.tsx`, `NeetOMRGuidePage.tsx`, `JeeOMRGuidePage.tsx`, `CuetOMRGuidePage.tsx` *(internal links to PYQ, CBT, and Mock hubs)*

### Performance, Bundles, Logo & PWA Cache
- **Optimized:** `public/images/omrwallah-logo.png` *(resized/compressed via `sharp` from 765.9 KB → 23.5 KB)*
- **Modified:** `package.json` *(removed 6 unused/duplicate packages + 2 unused `@types/*` packages)*
- **Modified:** `src/App.tsx` *(code-split all secondary routes via `React.lazy` + `<Suspense>`, keeping `HomePage` synchronous for fastest LCP; `handlePracticeComplete` returns `Promise<boolean>` with `evaluationPending` support)*
- **Modified:** `src/pages/admin/AdminPortalRouter.tsx` *(lazy-loaded `AdminImportPage` and `AdminCBTPaperEditorPage` to split `xlsx` out of admin entry)*
- **Modified:** `vite.config.ts` *(function-based `manualChunks`, updated PWA manifest removing retired "Scanner", added Workbox `cleanupOutdatedCaches`, `skipWaiting`, `clientsClaim`, expanded `navigateFallbackDenylist`, navigation `NetworkFirst`)*
- **Modified:** `src/main.tsx` *(single-shot `vite:preloadError` stale-chunk auto-reload recovery)*
- **Created:** `scripts/verifyV27.ts` *(30-point V27 automated verification suite)*

---

## 3. Before / After Performance Metrics (Measured)

| Metric | Before (V26 Baseline) | After (V27 Build) | Improvement |
|--------|-----------------------|-------------------|-------------|
| **Main Homepage Entry Bundle (`dist/assets/index-*.js`)** | `1,300 KB` | **`491.7 KB`** (`116.9 KB` gzip) | **-62.2%** |
| **Admin Portal Entry (`AdminPortalRouter-*.js`)** | `720 KB` | **`418 KB`** (`60.3 KB` gzip) | **-41.9%** |
| **Spreadsheet Engine (`xlsx`)** | Bundled inside AdminPortalRouter | **`vendor-xlsx-*.js` (415 KB)** — lazy on-demand only | **100% deferred** |
| **Brand Logo (`public/images/omrwallah-logo.png`)** | `765.9 KB` (1254×1254 px) | **`23.5 KB`** (256×256 px) | **-96.9%** |
| **Secondary Public Routes (Creator, Templates, Practice, PYQ, CBT, Guides, Legal)** | Eagerly bundled in `index-*.js` | Individual lazy chunks (`36 KB`–`120 KB` each) | **Loaded on navigation only** |
| **Unused Dependencies in `package.json`** | 6 unused/duplicate packages | **0** removed (`@google/genai`, `canvas-confetti`, `express`, `html2canvas`, `html2canvas-pro`, `motion`) | **Cleaned** |
| **Prerendered SEO HTML Pages** | 55 routes | **55 routes + 8 SPA noindex shells + `404.html` + `scan.html`** (0 Suspense fallback leaks) | **100% crawlable** |

---

## 4. Real Automated Test Results

| Test Suite | Command | Result | Scope Verified |
|------------|---------|--------|----------------|
| **V27 Full Verification Suite** | `npx tsx scripts/verifyV27.ts` | **30 / 30 PASS** | Security rules/headers/410/404/AppCheck, Digital OMR (50Q+5 attempted, empty/partial key, `+4/-1`, `+2/-0.5`, `+1/-0.25`, `+1/0`, cross-tab submit lock), PYQ/CBT labels & locks, robots/llms/53-URL sitemap/SSG zero-fallback HTML/`404.html`/`scan.html`/`admin`, GA4 `G-BRCKWGNR3M`/AI referrers/host isolation/PII stripping/dedupe, logo/bundles/Workbox SW |
| **Security Rules Static Suite** | `npx tsx tests/firestore.rules.test.ts` | **6 / 6 Static PASS** *(live emulator skipped)* | Static verification of `hasRecentAuth()`, `users` & `attempts` owner delete, strict `hasOnly`/`affectedKeys` allowlists, `competitiveAnswerKeys` & `serverEvaluations` lock, `storage.rules` delete fix & SVG XSS block |
| **Production Build + SSG + Static Assets** | `npm run build` | **PASS (exit 0)** | Vite build, Workbox SW generation (`dist/sw.js`), 55 prerendered HTML pages + 8 SPA shells + `404.html` + `scan.html`, `validateStaticAssets` (`8/8 PDFs`, `8/8 PNGs`, `10` sitemap image entries) |
| **Phase 1–6QA Regression Suites** | `npx tsx scripts/verifyPhase{1..6QA}.ts` | **ALL PASS (exit 0)** | Zero regressions across OMR Creator, PYQ split-view, CBT simulator, Mock tests, Homepage/Dashboard analytics (10/10), Phase 6 QA (7/7) |
| **TypeScript Type Check** | `npm run lint` (`tsc --noEmit`) | **PASS** *(co-executed at final check)* | Zero syntax, type, or missing-import errors |

---

## 5. Remaining Limitations & Environment Constraints (Honest Disclosure)

1. **Firebase Emulator Security Rules Tests (NOT EXECUTED LIVE HERE):**
   - `firebase` CLI `v15.38.1` is installed, but **Java (JDK 17+)** and `@firebase/rules-unit-testing` are not installed in this build container.
   - `tests/firestore.rules.test.ts` is ready and passed all 6 static assertions, but live Firestore/Storage emulator execution (`firebase emulators:exec --only firestore,storage "npx tsx tests/firestore.rules.test.ts"`) **must be run in a local/CI environment with Java 17+ before deploying rules**.
2. **Real-Browser Responsive Visual Testing (`320px`, `375px`, `390px`, `768px`, `1024px`, `1440px`):**
   - Playwright / headless Chromium is not installed in this container. Responsive fixes (`Navbar`, `PracticeOMRPage`, `LazyPdfViewer`) were audited and hardened at the DOM/Tailwind class level, but visual pixel inspection across real mobile/tablet/desktop browsers should be spot-checked on the Vercel Preview deployment prior to production promotion.
3. **Production Firestore Free-Tier Quota Notice:**
   - During build-time SSG, the free-tier Firestore database hit its daily read quota; `scripts/prerender.tsx` gracefully fell back to `src/data/publishedCmsRoutes.json`, preserving all 53 sitemap URLs (including CTET Feb 2026 & MP Police Constable 2022) without failing the build.
4. **jsPDF Internal `html2canvas` Optional Chunk:**
   - `html2canvas` and `html2canvas-pro` were removed from `package.json`, though `jspdf` v4 retains an optional lazy dynamic chunk reference (`html2canvas.esm-*.js`, never fetched on initial load and only loaded if `doc.html()` were ever invoked).

---

## 6. Production Deployment Checklist (Owner Approval Required)

1. **Run Live Firebase Emulator Rules Tests Locally / CI (with JDK 17+):**
   ```bash
   npm i -D @firebase/rules-unit-testing
   firebase emulators:exec --only firestore,storage "npx tsx tests/firestore.rules.test.ts"
   ```
2. **Owner Approval & Manual Security Rules Deployment (DO NOT SKIP):**
   - Review diff of `firestore.rules` and `storage.rules`.
   - Deploy only after explicit owner approval:
     ```bash
     firebase deploy --only firestore:rules,storage
     ```
3. **Configure Vercel Environment Variables (Server-Side Routes & Staged App Check):**
   - `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON` *(or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`)*, `FIREBASE_FIRESTORE_DATABASE_ID` *(if non-default)*, `FIREBASE_STORAGE_BUCKET` — required for `/api/account/delete` and `/api/scoring/evaluate`.
   - `VITE_FIREBASE_APPCHECK_SITE_KEY` *(reCAPTCHA v3 site key)* — enable in **Monitoring / Unenforced** mode first in Firebase Console, verify legitimate traffic metrics for 48–72 hours, then toggle enforcement.
4. **Verify Vercel Preview Deployment Before Promoting to `omrwallah.in`:**
   - Confirm `curl -I https://<preview>/` returns `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.
   - Confirm `curl -I https://<preview>/scan` returns **`HTTP 410 Gone`** with `X-Robots-Tag: noindex, nofollow`.
   - Confirm `curl -I https://<preview>/non-existent-url-check` returns **`HTTP 404`** with `noindex, nofollow`.
   - Spot-check `320px`, `375px`, `768px`, and `1440px` viewports on Homepage, Digital OMR Practice, Split-View PYQ, and CBT Simulator.
   - Verify a test account deletion flow end-to-end (recent auth check + retry on simulated failure + full deletion of profile, sheets, attempts, results, bookmarks, and private storage files).
