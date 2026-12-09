# OMRWallah V23 — Bug Fix Report

This report documents every confirmed functional, scoring, persistence, and UI bug audited and resolved during Phase 1.

---

## 1. Online OMR Practice — Timer Reset / Drift on Page Refresh
- **Symptom:** Reloading during an active timed session restored `secondsLeft` as a static snapshot instead of measuring real elapsed wall-clock time against the examination deadline.
- **Root Cause:** `PersistedPracticeSession` saved `secondsLeft` without an immutable `deadlineAt` wall-clock timestamp.
- **Fix:** Added `deadlineAt` (epoch ms = `Date.now() + durationSeconds * 1000`) in `src/pages/PracticeOMRPage.tsx` and pure helper `computeRemainingSecondsFromDeadline()` in `src/utils/practiceEngine.ts`. While running, the timer ticks directly from `deadlineAt - Date.now()` and recalculates exact remaining seconds on reload. Pausing freezes remaining time and recomputes `deadlineAt` upon resume.

## 2. Online OMR Practice — Completed Attempt Could Resume After Reload
- **Symptom:** Submitting a practice test and navigating back or refreshing could theoretically resurrect stale session state if storage cleanup raced with React effects.
- **Root Cause:** No unique `attemptId`, `status` field, or completed-attempt registry guarded session restoration.
- **Fix:** Added `attemptId` (`createAttemptId()`), `status: 'in_progress' | 'completed'`, and `omrwallah_completed_attempt_ids` registry validated by `isSessionResumable()` in `src/utils/practiceEngine.ts`. Once submitted, the attempt ID is recorded as completed and cannot resume as incomplete.

## 3. Online OMR Practice — Duplicate Submission Race Condition
- **Symptom:** Rapid double-clicks on Submit or a simultaneous timer expiry (`secondsLeft === 0`) and manual click could trigger `onCompleteTest` twice and duplicate entries in `testResults`.
- **Root Cause:** Submit handler had no synchronous ref lock.
- **Fix:** Added `isSubmittingRef` + `sessionSubmittedRef` synchronous guards inside `finalizeSubmission()` in `src/pages/PracticeOMRPage.tsx`.

## 4. Online OMR Practice — Zero-Answer Submission Blocked
- **Symptom:** Clicking Submit with 0 bubbles darkened blocked submission with an error toast, preventing students from intentionally submitting an unattempted or timed-out test.
- **Root Cause:** `if (attemptedCount === 0)` returned early with an error toast.
- **Fix:** Replaced hard block with an accessible inline confirmation modal (`showZeroAnswerConfirm`) allowing the student to choose **Continue Practicing** or **Submit Anyway (0 Answered)**, which evaluates cleanly to `0 / maxScore`.

## 5. Online OMR Practice — Hardcoded Keyboard Auto-Advance & Missing Persisted Toggle
- **Symptom:** Bottom dock option clicks did not auto-advance (intended default), whereas keyboard `A–D` presses hardcoded `setCurrentActiveQ(prev => prev + 1)` unconditionally, creating inconsistent behavior and unexpected skips.
- **Root Cause:** Keyboard handler bypassed user preference; no persisted `autoAdvance` setting existed.
- **Fix:** Added `autoAdvance: false` (default OFF) to `src/utils/appSettings.ts` and `src/pages/SettingsPage.tsx`, plus a live **Auto-Next: OFF/ON** toggle in `PracticeOMRPage.tsx` (both desktop toolbar and mobile menu). Both bottom bar taps and keyboard shortcuts honor the persisted preference consistently, and clicking Next never double-advances.

## 6. Online OMR Practice & Results — Hardcoded `+4 / -1` Scoring & Stale Section Recalculation
- **Symptom:**
  1. `App.tsx` (`handlePracticeComplete`) and `ResultsPage.tsx` (`handleUpdateAnswerKey`) hardcoded `correct * 4 - wrong * 1`, producing wrong scores for CTET (`+1 / 0`), SSC (`+2 / -0.5`), and Railway/Banking (`+1 / -0.25`).
  2. Editing the Answer Key on `ResultsPage` updated the top-level score but shallow-copied `sectionPerformance` without recalculating per-section right/wrong/score/accuracy values.
- **Root Cause:** Scoring math was duplicated inline across components and `sectionPerformance` omitted `startQ`/`endQ` ranges.
- **Fix:** Created single-source pure scoring engine `evaluatePracticeAttempt()` and `inferSectionRanges()` in `src/utils/practiceEngine.ts`. Added marking scheme selection (`+4/-1`, `+2/-0.5`, `+1/-0.25`, `+1/0`) in `PracticeOMRPage.tsx`, persisted `markingCorrect`/`markingWrong` on `TestResult`, and wired both `App.tsx` and `ResultsPage.tsx` to recalculate overall AND per-section performance accurately.

## 7. Native `window.confirm` Dialogs in Iframe/PWA Environment
- **Symptom:** Deleting saved test history in `ResultsPage.tsx` and `MyTestsPage.tsx` invoked `window.confirm()`, which is blocked or inconsistent inside embedded iframes and some mobile PWAs.
- **Root Cause:** Reliance on browser blocking dialogs.
- **Fix:** Replaced all `window.confirm` calls in `ResultsPage.tsx` and `MyTestsPage.tsx` with inline two-step `Confirm Delete / Cancel` buttons.

## 8. Development/Preview Analytics Leaking into Production GA4
- **Symptom:** `index.html` loaded `gtag/js?id=G-BRCKWGNR3M` unconditionally on all hosts including localhost and preview URLs.
- **Root Cause:** No hostname allowlist gate on GA4 script loading or `trackOMREvent`.
- **Fix:** Added `isProductionHost()` in `src/config/platformConfig.ts` (strictly `omrwallah.in` / `www.omrwallah.in`), gated dynamic GA4 script injection in `index.html` (setting `window['ga-disable-G-BRCKWGNR3M'] = true` on non-production hosts), and gated `hasAnalyticsConsent()` in `src/utils/analytics.ts`.

## 9. OMR Creator & PDF Regression Check
- **Verification:** Verified `computeOMRLayout` and `generateOMRVectorPdf` across 25, 50, 100, 150, 180, 200 questions plus CTET Paper 1 (150 Qs) and CTET Paper 2 (150 Qs) for A4 dimensions (`210mm × 297mm`), visible options, zero bubble clipping, and clean multi-page pagination. See `TEST_REPORT.md` for exact automated results. Physical paper printing remains `NOT VERIFIED` until tested on a physical laser/inkjet printer.

## 10. Guest Dashboard Silently Rendered Homepage (Independent QA Bug 1)
- **Symptom:** Clicking **Dashboard** in the app sidebar while signed out (Guest Mode) silently rendered the marketing homepage (`HomePage`) instead of a dashboard, with no error, login prompt, or empty state.
- **Root Cause:** A `useEffect` guard in `src/App.tsx` forced `setCurrentRoute('home')` whenever `!loading && !user` on `['dashboard', 'settings', 'tests']`, overriding navigation to `/dashboard` (and blocking the dashboard's "View All" link to `/tests`).
- **Fix:**
  - Updated `src/App.tsx` to stop redirecting signed-out guests away from `dashboard` and `tests` (only account-only `settings` remains gated) and passed `onOpenAuth` to `DashboardPage`.
  - Updated `src/pages/DashboardPage.tsx` to render a dedicated **Guest Mode** dashboard experience when `!user`: displays a `Guest Mode • Local Device` badge, a non-blocking Guest Mode banner explaining local browser storage with optional **Sign In for Cloud Sync** / **Create Free Account** buttons, and real locally saved practice history/stats (with proper empty states when no local tests exist). Signed-in student dashboard behavior remains unchanged.

## 11. Admin Portal Sign Out Threw `TypeError: logout is not a function` (Independent QA Bug 2)
- **Symptom:** Clicking **Sign Out** on the `/admin` **Unauthorized Account** screen (or **Logout** inside the admin sidebar/drawer) threw `Uncaught TypeError: logout is not a function` and left the user signed in.
- **Root Cause:** `AuthContext` (`src/context/AuthContext.tsx`) exports camelCase `logOut` (used by `Navbar.tsx`), whereas `src/pages/admin/AdminLoginPage.tsx` and `src/pages/admin/AdminPortalRouter.tsx` destructured lowercase `logout` (undefined). Because `useAuth()` lacked an explicit `: AuthContextType` return annotation, `tsc --noEmit` did not flag the mismatch.
- **Fix:**
  - Added explicit `: AuthContextType` return type to `useAuth()` in `src/context/AuthContext.tsx` so TypeScript enforces exact auth method names across all consumers.
  - Updated `src/pages/admin/AdminPortalRouter.tsx` to destructure `logOut` from `useAuth()`, hoisted `handleLogout` so it clears `adminRecord` and `denyReason`, invokes `await logOut()` (Firebase `signOut(auth)` + local cache cleanup), shows a sign-out toast, and navigates to `/admin/login` — and wired `onLogout={handleLogout}` to **both** `AdminLoginPage` (Unauthorized screen) and `AdminLayout` (desktop sidebar + mobile drawer).
  - Updated `src/pages/admin/AdminLoginPage.tsx` to use `logOut` / `onLogout` inside an async `handleSignOut` handler with disabled loading state and clean error handling. Audited all admin portal components to confirm zero remaining broken sign-out buttons or `logout` references.
