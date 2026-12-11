# OMRWallah V28.1 — Final Release Report

**Prepared:** December 11, 2026  
**Scope:** Final release blocker fixes only (no redesign, no new features, no branding changes, no indexed URL changes, no production Firebase deployment or GitHub push).  
**Preserved Unchanged:** GA4 tracking (`G-BRCKWGNR3M`), existing SEO URLs, canonical tags, sitemap (`58` published URLs including 5 REET & Feb 2026 CTET papers), free guest practice model, and production Firestore data.

---

## 1. Confirmed Fixes

### Blocker 1 — Atomic Competitive Exam Evaluation Limits (No Concurrent Overshoot)
- **Files:** `api/_lib/firebaseServerAuth.ts`, `api/scoring/evaluate.ts`, `firestore.rules`
- **Fix:** Added Firestore REST read-write transaction primitives (`firestoreBeginTransaction`, `firestoreGetInTransaction`, `firestoreCommitTransaction`, `firestoreRollbackTransaction`) and moved competitive scoring persistence into a **single atomic read-write transaction** that:
  1. Checks idempotency on `serverEvaluations/{serverEvalId}`.
  2. Reads and validates `scoringQuotas/{quotaId}` (deterministic per-user/per-paper SHA-256 key) and rejects with `HTTP 429 EVALUATION_ATTEMPT_LIMIT_REACHED` when `count >= maxAttemptsForPaper`.
  3. Validates `attempts/{attemptId}` inside the transaction.
  4. Atomically commits create-only `serverEvaluations/{serverEvalId}` (`exists: false`), increments `scoringQuotas/{quotaId}` using optimistic `updateTime` / `exists: false` preconditions, and transitions `attempts/{attemptId}` to `status: 'completed'`.
  5. Retries cleanly on `409 ABORTED` contention with randomized jitter backoff so simultaneous submissions serialize and can never exceed the configured attempt cap.
- **Rules Hardening:** Added deny-all server-only rule for `scoringQuotas/{quotaId}` in `firestore.rules`.

### Blocker 2 — Fail-Closed Quota & Transaction Error Handling
- **Files:** `api/scoring/evaluate.ts`, `api/attempts/start.ts`, `api/_lib/firebaseServerAuth.ts`
- **Fix:** Removed fail-open behavior on quota/transaction lookups. Any non-200 HTTP response (`500`, `403`, `503`), malformed payload, corrupted counter value, network exception, or failed `beginTransaction` now rolls back and rejects competitive scoring safely with `HTTP 503` (`QUOTA_CHECK_UNAVAILABLE` or `RATE_LIMIT_UNAVAILABLE`).

### Blocker 3 — Server-Authorized Attempts for Locked Competitive Exams
- **Files:** `api/attempts/start.ts` (new), `api/scoring/evaluate.ts`, `firestore.rules`, `src/services/omrFirebaseService.ts`, `src/pages/cbt/CBTExamWorkspace.tsx`, `src/pages/pyq/PYQPracticeWorkspace.tsx`
- **Fix:**
  - Created `POST /api/attempts/start` enforcing RS256 Firebase ID token verification, revocation check, staged App Check verification, distributed rate limiting, paper publication/organization/demo eligibility checks, fail-closed `scoringQuotas` check, and atomic creation of `attempts/{att_...}` stamped with `serverAuthorized: true`, `createdBy: 'server'`, `startedAt`, and `deadlineAt`.
  - Updated `api/scoring/evaluate.ts` to require an existing, server-authorized (`serverAuthorized === true`), owner-matched, paper-matched, `in_progress`, unexpired attempt for locked competitive exams (rejecting missing, forged, cross-user, paper-mismatched, cancelled, and expired attempts).
  - Hardened `firestore.rules` on `attempts/{attemptId}` so clients can never set `serverAuthorized`/`createdBy` or mutate server-authorized attempts.
  - Wired `requestStartServerAttempt` in `CBTExamWorkspace.tsx` and `PYQPracticeWorkspace.tsx` strictly for locked server-only competitive exams, leaving all free guest and practice flows unchanged.

### Blocker 4 — Storage Rules Admin Authorization on Named Firestore Database
- **Files:** `storage.rules`, `scripts/testRulesEmulators.ts`
- **Fix:** Fixed `isSuperAdmin()` in `storage.rules` to check the production named Firestore database:
  `firestore.get(/databases/ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40/documents/admins/$(request.auth.uid))`
  instead of `(default)`. Verified live against the real Firebase Storage + Firestore Emulators (authorized Super Admin allowed; regular user, anonymous, inactive admin, `(default)`-only admin, and SVG XSS blocked with HTTP 403).

### Blocker 5 — Reliable Distributed Rate Limiting (Zero-Extra-Cost Default + Optional Redis)
- **Files:** `api/_lib/firebaseServerAuth.ts`, `api/scoring/evaluate.ts`, `api/attempts/start.ts`, `api/account/delete.ts`, `firestore.rules`, `.env.example`
- **Fix:** Implemented `checkDistributedRateLimit`:
  - **L1:** Fast in-memory burst filter per instance.
  - **Distributed Default (No Paid Services Activated):** Atomic Firestore transactional fixed-window counters in server-only `rateLimits/{bucketId}` (with deny-all client rules in `firestore.rules` and up to 10 jittered retries on contention).
  - **Optional Upgrade:** Automatic Upstash Redis REST pipeline (`INCR` + `PEXPIRE`) if the owner later sets `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
  - Applied fail-closed across `/api/scoring/evaluate`, `/api/attempts/start`, and `/api/account/delete`.

### Blocker 6 — Retained `package-lock.json` & Production Dependency Security Audit
- **Files:** `package.json`, `package-lock.json` (176 KB retained), `src/utils/xlsxCodec.ts` (new), `src/utils/bulkImportEngine.ts`, `vite.config.ts`
- **Fix:**
  - Replaced unpatched `xlsx@0.18.5` (Prototype Pollution & ReDoS) with a zero-vulnerability synchronous OOXML `.xlsx` codec (`src/utils/xlsxCodec.ts`) powered by `fflate@0.8.4` with ZIP magic-byte and 20 MB / 25 MB size guards.
  - Upgraded `firebase` `12.19.0` → `13.5.0` and `vite` `6.2.3` → `6.4.6`; moved build-only tools (`@tailwindcss/vite`, `@types/qrcode`, `@vitejs/plugin-react`, `vite`) to `devDependencies`; added `overrides` (`dompurify`, `re2js`, `websocket-driver`).
  - Generated and retained `package-lock.json`.
  - **`npm audit --omit=dev` result:** **`found 0 vulnerabilities`**.

### Bonus Pre-Release Catch — Bare `/scan` Static Shadowing Fix (Blocker 9)
- **Files:** `scripts/prerender.tsx`, `scripts/verifyV27.ts`, `scripts/verifyV271Security.ts`
- **Catch & Fix:** Local Vercel-precedence HTTP testing revealed that emitting `dist/scan.html` caused Vercel's `cleanUrls: true` static router to serve bare `/scan` as `HTTP 200` before reaching the `/scan -> /api/gone` rewrite (`HTTP 410`). Changed `scripts/prerender.tsx` to emit `dist/_retired-scan.html` instead of `dist/scan.html`, so both `/scan` and `/scan/*` hit `/api/gone` and return genuine `HTTP 410 Gone` with `X-Robots-Tag: noindex, nofollow`.

---

## 2. Executed Tests & Truthful Results

| Test Suite | Environment / Tool | Result | Key Evidence |
|---|---|---|---|
| **API & SEO Security Suite** (`npm run test:security:api`) | Node 22 / `tsx` | **23 / 23 PASSED** | 6 simultaneous submissions with cap=2 → **2×200 + 4×429** (`quotaCount=2`); all 6 quota/tx failure modes → **503 fail-closed**; `/api/attempts/start` + forged/expired/cancelled rejection; 3 cold-start serverless instances enforce distributed rate limit; RS256 Auth + App Check + account deletion verified. |
| **Firebase Firestore & Storage Emulators** (`npm run test:security:emulators`) | OpenJDK **21.0.13.1 LTS** + Firebase CLI v15.38.1 + Firestore Emulator v1.22.0 + Storage Rules v1.1.3 | **16 / 16 PASSED** | Real named DB (`ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40`) rules tested live: `scoringQuotas`/`rateLimits` deny-all, `attempts` anti-forgery, `competitiveAnswerKeys` deny-all, `serverEvaluations` immutable, owner account deletion, and Storage cross-service named-DB admin upload allow/deny (`200` vs `403`). |
| **Production Dependency Audit** (`npm audit --omit=dev`) | npm lockfile (`package-lock.json`) | **PASSED (0 vulns)** | `found 0 vulnerabilities` in production dependencies. *(Dev-only audit note below.)* |
| **OOXML `.xlsx` Codec Roundtrip** (`xlsxCodec.ts`) | Node 22 / `tsx` | **PASSED** | `generateTemplateContent('questions', 'xlsx')` (2,409 bytes) → `readXlsxFirstSheetMatrix` cleanly decoded 3 rows & headers. |
| **Real Browser Responsive & E2E Matrix** | Headless **Chromium 160.0.8195.19** (Playwright in `/tmp/pw`) | **9 / 9 PASSED** | Mobile (`390×844`), Tablet (`768×1024`), Desktop (`1440×900`) across 7 core pages (`/`, `/creator`, `/templates`, `/practice`, `/pyq`, `/cbt`, `/mock-tests`): **0px horizontal overflow, 0 page errors, `<h1>` present**. End-to-end verified: OMR Creator 5-option toggle + real `%PDF-` download (37,431 B), Templates `%PDF-` download (67,074 B), Digital OMR `/practice` + `Clear All Bubbles` + submit, 4-option PYQ marking + `Clear All` + reload Resume + submit + Scorecard + Review Answers, 5-option (`A–E`) local PDF OMR (`1:E, 2:A|E, 3:B, 4:DELETED`) + Bubble `E` + Scorecard + Review Answers, CBT start + marking + reload Resume + submit + Scorecard + Review Answers (`All/Correct/Incorrect/Skipped`). |
| **Local Vercel-Precedence HTTP Check** (`vercel.json` + `dist/` + `api/gone.ts`) | Real local TCP HTTP server | **13 / 13 PASSED** | Valid prerendered pages (`200`), `/admin` & `/admin/papers` (`200` + `X-Robots-Tag: noindex, nofollow`), unknown nested `/blog/*`, `/pyq/*`, `/cbt/*` (`404`), `/scan` & `/scan/anything` (`410` + `X-Robots-Tag: noindex, nofollow`), CSP active. |
| **V27 Regression Suite** (`scripts/verifyV27.ts`) | Node 22 / `tsx` | **30 / 30 PASSED** | Security headers, GA4 `G-BRCKWGNR3M`, PII stripping, sitemap (`58` URLs), SSG, bundle split (`431.8 KB`), Workbox SW. |
| **V28 Regression Suite** (`scripts/verifyV28.ts`) | Node 22 / `tsx` | **ALL PASSED** | 5-option OMR & CBT bulk import/scoring/review, 4-option backward compatibility, silent `auditLogs` handling, 5 REET + Feb 2026 CTET sitemap URLs (`58` total). |
| **TypeScript & Production Build** (`npm run build` + `npm run lint`) | Vite 6.4.6 + `tsc --noEmit` | **PASSED** | Clean build, prerender, static asset validation, and zero TypeScript errors. |
| **Live `https://omrwallah.in` Baseline Probe** | `curl` | **INFO (Pre-V28.1 Live)** | Currently deployed production (`omrwallah.in`) still serves the pre-V27/V28 build (53 sitemap URLs; soft-404 `HTTP 200` on unknown URLs and `/scan`) because V28.1 has not yet been pushed or deployed per owner instructions. |

---

## 3. Remaining Blockers / Owner-Action Items Before Production Cutover

1. **Vercel Preview Live HTTP 200 / 404 / 410 Verification (NOT YET EXECUTED ON VERCEL):**
   - Because GitHub push and Vercel deployment are held pending owner approval, V28.1 has been verified locally against an exact `vercel.json` HTTP server (`13/13 PASSED`), **not yet against a live Vercel Preview deployment**.
   - **Action Required:** Push V28.1 to a preview branch and run the `curl` verification commands in Section 5 against the generated `https://<preview>.vercel.app` URL before merging to `main`.
2. **Production Firebase Rules Deployment (HELD FOR OWNER APPROVAL):**
   - Updated `firestore.rules` and `storage.rules` passed 16/16 live emulator tests, but have **not** been deployed to the production Firebase project (`omrwallah`).
   - **Action Required:** Deploy rules after owner sign-off (see Section 5).
3. **Dev-Only Build Tooling Advisories (`npm audit` including `devDependencies`):**
   - Production runtime dependencies (`npm audit --omit=dev`) have **0 vulnerabilities**.
   - Full `npm audit` (dev/build tools only — never shipped in browser bundles or Vercel serverless runtime) reports 10 transitive advisories inside `vite-plugin-pwa`/`workbox-build` (`cross-spawn`, `glob`, `minimatch`, `terser`, `serialize-javascript`, `fast-uri`, `source-map-js`) and `sharp` (used only in one-time offline build scripts). Addressing these requires major upstream releases of `vite-plugin-pwa` / `sharp`.

---

## 4. Required Environment Variables

### Vercel Server-Only Environment Variables (Required for Production APIs)
Set in **Vercel Project → Settings → Environment Variables** (never prefix with `VITE_`):
- `FIREBASE_SERVICE_ACCOUNT_JSON` *(or both `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`)* — Service account with Firestore & Firebase Auth/Storage Admin access for `/api/attempts/start`, `/api/scoring/evaluate`, and `/api/account/delete`.
- `FIREBASE_PROJECT_ID` = `omrwallah`
- `FIREBASE_PROJECT_NUMBER` = `442690858936`
- `FIREBASE_FIRESTORE_DATABASE_ID` = `ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40`
- `FIREBASE_STORAGE_BUCKET` = `omrwallah.firebasestorage.app`
- `FIREBASE_APP_CHECK_ENFORCEMENT` = `monitor` *(staged rollout; switch to `enforce` only after confirming client App Check tokens succeed in monitor logs)*

### Optional Distributed Rate-Limit Upgrade (Not Required — Zero-Cost Firestore Store Active by Default)
- `UPSTASH_REDIS_REST_URL` *(optional)*
- `UPSTASH_REDIS_REST_TOKEN` *(optional)*

### Client Environment Variables (Optional — For Staged App Check Rollout)
- `VITE_ENABLE_FIREBASE_APP_CHECK` = `true` *(when ready to enable App Check)*
- `VITE_FIREBASE_APP_CHECK_SITE_KEY` = `<reCAPTCHA v3 site key>`

---

## 5. Deployment Instructions (Owner Approval Workflow)

1. **Create a Preview Branch & Push (Never commit `.env.local`):**
   ```bash
   git status # confirm .env.local is NOT tracked and package-lock.json IS included
   git checkout -b release/v28.1-security
   git add -A
   git commit -m "OMRWallah V28.1: atomic scoring quotas, fail-closed checks, authorized attempts, Storage rules & lockfile"
   git push -u origin release/v28.1-security
   ```
2. **Verify Real HTTP 200, 404, and 410 on Vercel Preview:**
   Replace `PREVIEW_URL` with the Vercel Preview deployment URL:
   ```bash
   for p in "/" "/pyq" "/pyq/ctet/ctet-paper-1-february-2026-set-s" "/cbt/mp-police/mp-police-constable-01-feb-2022-shift-1" "/copyright-policy" "/sitemap.xml"; do
     echo "$p -> $(curl -s -o /dev/null -w '%{http_code}' "$PREVIEW_URL$p")"
   done # expect 200 on all
   for p in "/blog/non-existent-check" "/pyq/fake/fake" "/cbt/fake/fake"; do
     echo "$p -> $(curl -s -o /dev/null -w '%{http_code}' "$PREVIEW_URL$p")"
   done # expect 404 on all
   for p in "/scan" "/scan/legacy"; do
     echo "$p -> $(curl -s -o /dev/null -w '%{http_code}' "$PREVIEW_URL$p")"
   done # expect 410 on both
   curl -sI "$PREVIEW_URL/scan" | grep -i "x-robots-tag" # expect noindex, nofollow
   curl -sI "$PREVIEW_URL/admin" | grep -i "x-robots-tag" # expect noindex, nofollow
   ```
3. **Deploy Firestore & Storage Security Rules (After Owner Review):**
   ```bash
   firebase deploy --only firestore:rules,storage --project omrwallah
   ```
4. **Merge to `main` & Staged App Check Rollout:**
   - Merge `release/v28.1-security` into `main` after Preview checks pass.
   - Start with `FIREBASE_APP_CHECK_ENFORCEMENT=monitor` in Vercel, confirm valid App Check tokens from live browsers, then switch `FIREBASE_APP_CHECK_ENFORCEMENT=enforce`.
