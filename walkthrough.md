# Security Summary

OMRWallah V27 hardens authentication, authorization, account deletion, competitive exam integrity, and HTTP transport security without modifying any production database data or deploying security rules without owner approval.

### Key Security Improvements
1. **Fail-Closed Authenticated Server-Side Account Deletion (`api/account/delete.ts`, `src/context/AuthContext.tsx`, `src/services/omrFirebaseService.ts`)**:
   - Verifies Firebase ID token signature via Google's public JWKS (`api/_lib/firebaseServerAuth.ts`) and enforces recent authentication (`auth_time` within 5 minutes, rejecting stale sessions with HTTP `403 REAUTH_REQUIRED`).
   - Deletes all owned records across `omr_sheets`, `test_results`, `attempts`, `results`, `bookmarks`, recursive private Firebase Storage `users/{uid}/**`, `users/{uid}` profile, and finally Firebase Auth user record.
   - Fails closed: never deletes the Firebase Auth login or reports success when any required cleanup step fails; returns structured `failedSteps` with `retryable: true` so the user can safely retry from `AccountDataDeletionSection.tsx`.
2. **Firestore & Storage Security Rules Hardening (`firestore.rules`, `storage.rules` — NOT deployed yet)**:
   - Resolved V26 DPDP deletion conflict by allowing owner deletion on `users/{userId}` and `attempts/{attemptId}` strictly when `hasRecentAuth()` (`request.time.toMillis() - request.auth.token.auth_time * 1000 <= 300000`) is satisfied.
   - Added strict `.keys().hasOnly([...])` and `.affectedKeys().hasOnly([...])` field allowlists across `users`, `omr_sheets`, `test_results`, `attempts`, `results`, and `bookmarks` to block mass-assignment and privilege escalation (`role`, `plan`, `isAdmin`, etc.).
   - Fixed `storage.rules` delete bug (`request.resource == null` on delete) by splitting `allow create, update` from `allow delete: if (isOwner(userId) && hasRecentAuth()) || isSuperAdmin();`, and removed `image/svg+xml` from allowed upload MIME types to prevent stored XSS.
3. **Competitive Exam Answer Key Protection & Trusted Server-Side Scoring (`api/scoring/evaluate.ts`, `firestore.rules`)**:
   - Protected `answerKeys/{keyId}` with `competitiveLocked == false && evaluationMode != 'server_only'`, created server/admin-only `competitiveAnswerKeys/{keyId}`, and locked `serverEvaluations/{evaluationId}` to `allow create, update: if false;` so clients can never forge ranked/paid exam scores.
4. **Firebase App Check Staged Rollout (`src/lib/firebase.ts`, `.env.example`)**:
   - Implemented opt-in `initializeAppCheck` with `ReCaptchaV3Provider` gated by `VITE_FIREBASE_APPCHECK_SITE_KEY` (and localhost debug token support) so App Check can be rolled out in monitoring mode before enforcing in Firebase Console.
5. **Defense-in-Depth HTTP Security Headers & Routing (`vercel.json`, `firebase.json`, `api/gone.ts`)**:
   - Added global `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
   - Added `X-Robots-Tag: noindex, nofollow` on `/admin/*`, `/dashboard`, `/results`, `/profile`, `/settings`, `/saved`, `/tests`, `/analytics`, `/scan`, and `/api/*`.
   - Configured `/scan` → `/api/gone` (`HTTP 410 Gone`) and removed catch-all SPA rewrites so unknown routes serve genuine HTTP `404` via `dist/404.html`.

---

## PoC Verification

### 1. Security Rules & Headers Automated Verification
- **Command Executed:**
  ```bash
  npx tsx tests/firestore.rules.test.ts
  npx tsx scripts/verifyV27.ts
  ```
- **Observed Results:**
  - `tests/firestore.rules.test.ts`: **6/6 static assertions PASSED** (`hasRecentAuth()`, `users/{userId}` owner recent-auth delete, `attempts/{attemptId}` owner recent-auth delete, strict `hasOnly`/`affectedKeys` allowlists, `competitiveAnswerKeys` & `serverEvaluations` lock, `storage.rules` delete fix + SVG XSS block).
  - `scripts/verifyV27.ts`: **30/30 PASSED**, confirming all 6 global security headers in both `vercel.json` and `firebase.json`, `/scan` → `/api/gone`, absence of catch-all SPA rewrite masking 404s, App Check staged rollout hooks, and server-side API route presence.
- **Emulator Execution Limitation:**
  - Live Firebase Emulator execution (`firebase emulators:exec --only firestore,storage "npx tsx tests/firestore.rules.test.ts"`) could not run in this container because **Java (JDK 17+)** and `@firebase/rules-unit-testing` are not installed. The full emulator test cases (including stale-auth rejection, privilege escalation denial, cross-user isolation, and `serverEvaluations` forgery denial) are implemented in `tests/firestore.rules.test.ts` and ready to run in CI or locally before owner-approved rule deployment.

### 2. Digital OMR Scoring, Cross-Tab Lock & Analytics PII Verification
- **Command Executed:** `npx tsx scripts/verifyV27.ts`
- **Observed Results:**
  - 50Q OMR with complete answer key & 5 attempted (`3` correct, `2` wrong, `+4/-1`): `attempted=5, unattempted=45, score=10/200, accuracy=60%, evaluationPending=false` (**PASS**).
  - Empty answer key submission: responses preserved (`attempted=5, unattempted=45, unkeyedAttempted=5, evaluationPending=true`) (**PASS**).
  - Cross-tab lock (`acquireAttemptSubmitLock` / `releaseAttemptSubmitLock`): Tab 2 blocked while Tab 1 holds lock, and all tabs blocked once attempt ID is recorded as completed (**PASS**).
  - GA4 PII stripping & deduplication: emails (`student@example.com`) and phone numbers (`+91 98765-43210`) stripped before `gtag`, `attempt_id` withheld from GA4 payloads, duplicate `practice_completed` and `result_viewed` calls suppressed (**PASS**).
