# OMRWallah V23 — Test & Verification Report (Phases 1–5 + Phase 6 Deep-QA Fix Pass)

**Date:** December 8, 2026  
**Environment:** Google AI Studio Local Workspace (Isolated Local Test/Dev Adapter Active — Zero Production Firebase Writes, Zero Rules/Vercel/GitHub Deployments)  
**Designated Owner Super Admin (Local/Test):** `gig.ritik546@gmail.com` (UID `7R4RBioZdZSWKR1XlBep6LKQQlv2` in `.env.local` `VITE_DEV_ADMIN_UIDS`)  
**Policy:** Only genuinely executed automated checks are marked `PASS`. Interactive visual, touch, and live-browser checks that require a real Chromium session or physical printer are explicitly tagged `NOT VERIFIED` or `BLOCKED`.

---

## 1. Build, TypeScript & Asset Verification (Current — Post-Deep-QA Fix Pass)

| Check | Command / Tool | Status | Observed Result |
|---|---|---|---|
| TypeScript Type Check (`npm run lint`) | `lint_applet` (`tsc --noEmit`) | **PASS** | Completed with 0 errors across `src/` and `scripts/` |
| Production Build (`npm run build`) | `compile_applet` (`prebuild` static PDF/demo generation + validation, `vite build`, `prerender.tsx`, `validateStaticAssets.ts --dir=dist`) | **PASS** | Succeeded with 0 errors; SSR prerendering and static asset checks passed |
| Homepage Prerendered SEO (`dist/index.html`) | `verifyPhase5.ts` (`P5-02`) + `dist/index.html` inspection | **PASS** | Existing `/` `title`, `description`, `canonical` (`https://omrwallah.in/`), Open Graph, Twitter, Organization, WebSite, WebApplication, and BreadcrumbList preserved verbatim; `FAQPage` JSON-LD emitted matching the 7 visible Homepage FAQs |
| Static Assets Preserved in `dist/` | `dist/pdfs/`, `dist/images/omr/`, `dist/og-image.png`, `dist/sitemap.xml` | **PASS** | Exact 8 static OMR PDFs, exact 8 preview PNGs, `og-image.png`, and image sitemap preserved |
| Retired `/scan` Excluded from Prerender & Sitemap | `test ! -d dist/scan` + `dist/index.html` & `sitemap.xml` scan | **PASS** | `dist/scan` absent; zero `/scan` links or sitemap entries |
| Published Paper Data Integrity | LocalStorage schema / keys untouched | **PASS** | No storage keys, paper schemas, or seed migrations altered; existing local published papers (including `"CTET Paper 1 — February 2026 (Set S)"`) remain untouched |

---

## 2. Phase 6 Deep-QA Fix Pass Automated Verification (`npx tsx scripts/verifyPhase6QA.ts`) — 7 / 7 PASSED

- **PASS** `Q6-01`: **H1 & H2** — Verified `/results` responsive root layout (`w-full min-w-0 ... box-border`) and 2-column score/accuracy hero grid; verified Homepage search forwards `?q=` to `App.tsx` (`initialSearchQuery`) and `PYQLibraryPage` renders a query-specific empty state (`No Published Papers Matched`) with a `Clear Search Filter` button.
- **PASS** `Q6-02`: **H3** — Verified Answer Key import for **Bulk Text** (`1:A, 2:B...` pairs and compact `ABCDAB` strings), **CSV** (5-column and 6-column with `subject`), and **JSON** (array and `{qNo: opt}` map), confirming `entries` populate, `validatePaperBeforePublish().configuredCount` matches imported count, and `savePYQPaperDraft` persists them; verified `AdminPortalRouter` uses `verifiedUidRef` / `onNavigateRef` so `showToast` re-renders never unmount active admin editors.
- **PASS** `Q6-03`: **M1** — Verified Custom Test Builder `sessionStorage` draft persistence (`saveCustomBuilderDraft`, `loadCustomBuilderDraft`, `clearCustomBuilderDraft`) preserves title, exam, subjects, topics, difficulty mix, question count, and duration across route changes and clears cleanly after generation.
- **PASS** `Q6-04`: **M5 & M6** — Verified real scannable QR matrix generation via `generateQRMatrix` (33×33, 525 dark modules with valid finder pattern) and single-path SVG encoder `buildQrSvgPath` (path length 3,620) with explicit `width`/`height` SVG dimensions in `OMRSheetRenderer.tsx`; verified `SUBJECT:` metadata box no longer forces `nowrap` + `ellipsis` truncation and applies auto-fit sizing in both preview and `pdfGenerator.ts`.
- **PASS** `Q6-05`: **L7** — Verified `claimAdminLoginAuditSlot` / `clearAdminLoginAuditSlot` deduplicates `"Verified Super Admin login"` audit entries to exactly 1 per verified session and resets cleanly on sign-out.
- **PASS** `Q6-06`: **L8** — Verified `sanitizeSlugInput` preserves mid-word and trailing hyphens while typing (`'ctet-paper-1-'` stays `'ctet-paper-1-'`) while `slugifyText` strips trailing hyphens on `onBlur`/save across `AdminPaperEditorPage`, `AdminCategoriesPage`, and `AdminExamsPage`.
- **PASS** `Q6-07`: **M2, M3, M4, M7, L1–L6** — Static source verification confirming preserved `"All Diff."` / `"All Status"` labels with non-clipping min-widths (M2), mobile horizontal scroll cues on Templates comparison table (M3), Dashboard tests table (M4), and Admin tables with `overflow-x-hidden` in `AdminLayout` (M7), wrapping Dashboard tabs (L1), wrapping Creator toolbar (L2), explicit `"1 Free Paper"` spacing (L3), singular/plural `1 Q` vs `N Qs` in CBT tables (L4), single-line `NEET (180 Qs)` preset button (L5), and dynamic bottom padding when the mobile PWA banner is visible (L6).

---

## 3. Phase 5 Automated Verification Suite (`npx tsx scripts/verifyPhase5.ts`) — 10 / 10 PASSED

- **PASS** `P5-01`: Homepage SSR renders Hero, Exam Search, Categories, Popular Exams, PYQ/Mock/CBT/OMR Tools & 7 FAQs (SSR length 55,542 chars).
- **PASS** `P5-02`: Homepage SEO `title`, `description`, `canonical="/"` preserved verbatim + `FAQPage` JSON-LD emitted matching all 7 visible FAQs.
- **PASS** `P5-03`: Real Exam Categories & Configured Exams integrity — 6 categories, 27 exams, 1 seeded PYQ, 1 seeded CBT, 1 seeded Mock (zero fabricated stats).
- **PASS** `P5-04`: Guest Dashboard empty state has zero fake placeholder bars and renders Guest Mode notice, section tabs, and honest empty chart states.
- **PASS** `P5-05`: Unified Dashboard Analytics accurately aggregates OMR + PYQ + CBT + Mock real attempts (4 modes merged, 7 subjects, 7 sections, SVG trend chart rendered).
- **PASS** `P5-06`: Paper Bookmarks (PYQ, CBT, Mock) persist cleanly with strict Guest vs Signed-In UID isolation.
- **PASS** `P5-07`: Real `%PDF-` Result Scorecard export & Dashboard Downloads logging verified across OMR (`4,247 B`) and Unified (`8,838 B`) modes.
- **PASS** `P5-08`: Privacy-safe `homepage_interaction` analytics blocked on `localhost` and whitelisted on `omrwallah.in` with PII stripped.
- **PASS** `P5-09`: Navbar, Sidebar, and `MobileBottomNav` preserve all required links and hide bottom nav on active exam routes.
- **PASS** `P5-10`: Homepage & below-fold component contain zero static imports of PDF, CBT workspace, or XLSX libraries; lazy code-splitting confirmed for `HomeBelowFoldDetails` and `DashboardCharts`.

---

## 4. Phases 1–4 Full Regression Suites — ALL PASSED

| Suite | Command | Result | Scope Covered |
|---|---|---|---|
| Phase 1 | `npx tsx scripts/verifyPhase1.ts` | **26 / 26 PASS** | 8 A4 vector OMR PDFs (0 clipped bubbles), 6 Online Practice scoring/timer/resume tests, 6 categories / 27 exams catalog, free-launch flags, scanner removal & static asset integrity |
| Phase 2 | `npx tsx scripts/verifyPhase2.ts` | **10 / 10 PASS** | OMR PYQ demo PDF, published-only isolation, pre-publish validation, Bulk Text/CSV/JSON key importers, immutable v1/v2 snapshots, Unified Scoring Engine, PDF scorecard, analytics & SEO |
| Phase 3 | `npx tsx scripts/verifyPhase3.ts` | **10 / 10 PASS** | Central Question Bank CRUD & bulk import (CSV/XLSX/JSON/Text + rollback), CBT immutable versioning, 5-state palette & wall-clock resume, post-submission scorecard navigation, analytics & SEO |
| Phase 4 | `npx tsx scripts/verifyPhase4.ts` | **10 / 10 PASS** | Full-Length/Subject/Chapter/Topic/Daily/Custom mocks, validation guards, scheduled publish windows, Guest/UID custom-test isolation, Unified Scoring & PDF export, analytics & SEO |

---

## 5. Explicitly Untested / Blocked Items (`NOT VERIFIED` / `BLOCKED`)

| Item | Status | Reason |
|---|---|---|
| Live Browser Visual & Responsive Inspection at 320px / 390px / 768px / 1350px / 1440px (H1, M2–M7, L1–L6) | **NOT VERIFIED** | Verified via code structure, CSS layout fixes, SVG/PDF generation, and automated Node suite (`verifyPhase6QA.ts`); requires live browser visual walkthrough in AI Studio preview |
| Live Browser Interactive Answer Key Import in `/admin/papers/:id/edit` (Bulk Text, CSV file upload, JSON file upload — H3) & Slug Typing (L8) | **NOT VERIFIED** | Parsers, draft persistence, and `AdminPortalRouter` remount-prevention verified programmatically (`Q6-02`, `Q6-06`); requires live admin browser walkthrough with owner sign-in (`gig.ritik546@gmail.com`) |
| Live Phone Camera Scanning of Rendered Sheet QR Code (M6) | **NOT VERIFIED** | Real QR matrix (33×33 with finder patterns) and single-path SVG verified in Node (`Q6-04`); physical camera scan requires viewing preview or printing A4 sheet |
| Live Browser Guest vs Signed-In Switching, Firestore Result Sync & Admin Audit Log Session Flow (L7) | **NOT VERIFIED** | Deduplication slot logic verified in Node (`Q6-05`); requires live Google Sign-In/Sign-Out cycle in preview |
| Physical A4 Paper Printing (OMR / Result Scorecard PDFs) | **NOT VERIFIED** | Requires physical printer hardware at 100% A4 scale |
| Live Firebase Emulator Security Rules Execution | **NOT VERIFIED** | Firebase Emulator Suite is not running in this sandbox, and production rules deployment is prohibited |
| Live Production Firebase, Vercel Deployment, GitHub Push & GA4 Verification on `omrwallah.in` | **BLOCKED (V23 Guardrail)** | Strictly prohibited by project guardrails |

---

## 6. Live-Browser Morning Verification & Bug-Fix Pass (December 9, 2026)

**Test Account:** `priencesahu229@gmail.com` (UID `UrxvuMnfYFcc20Ib9GE2d5upuCg2`, configured in `.env.local` `VITE_DEV_ADMIN_UIDS` alongside owner UID `7R4RBioZdZSWKR1XlBep6LKQQlv2`)  
**Environment:** Isolated AI Studio Preview (Zero production Firebase changes, zero rules/Vercel/GitHub deploys; `docs/legal/DATA_BREACH_RESPONSE_DRAFT.md` kept strictly internal and unlinked)

### 6.1 F1–F4 Live-Browser Verification Status
- **F1 (Student Sign-Up Profile Write):** Resolved — graceful local profile fallback when isolated test Firestore denies profile writes (`omrwallah.student.test@gmail.com` preserved untouched).
- **F2 (Isolated Test Admin Access):** Configured via `.env.local` `VITE_DEV_ADMIN_UIDS` (not hardcoded in `src/`); `/admin` intentionally unlinked from student UI and reachable directly at `/admin` or `/admin/login`.
- **F3 (Per-UID Isolation, Attempt Deduplication & Labels):** Verified — Guest and signed-in UID scopes isolated cleanly across PYQ, CBT, Mock, Bookmarks, Downloads, and `TestResult` records.
- **F4 (Stale Expired CBT/PYQ Session Toast):** Verified — expired prior-visit sessions are cleared silently on mount without false timeout toasts.

### 6.2 Live-Browser Bugs Found & Fixed (December 9, 2026)

| Bug | Symptom Observed in Live Browser | Root Cause | Fix Implemented | Automated Check |
|---|---|---|---|---|
| **Bug 1** | Phantom `0/30` CTET PYQ session started at 11:05 reappeared as `INCOMPLETE SESSION DETECTED` on every workspace load even after submitting another attempt or clicking **Start Fresh** | `PYQPracticeWorkspace` initialized before `authCtx.loading` resolved (race across `'guest'` → UID), eagerly persisted empty `0`-answer sessions on start, and did not tombstone discarded sessions or clear legacy `'guest'` checkpoints | Guarded init/auto-save with `authCtx?.loading`; stopped persisting `0`-answer checkpoints; auto-discarded & tombstoned any existing `0`-answer or expired checkpoint on load; tombstoned & cleared both UID and `'guest'` checkpoints on **Start Fresh** and **Submit** (`PYQPracticeWorkspace.tsx`) | **PASS** (Runtime check + Phase 2 `10/10`) |
| **Bug 2** | After **Confirm Final Submit** on SSC CGL Demo Mock, preview blanked on Vite dev-server reconnect (11:11:15) and returned to the mock instructions screen (result was saved in Dashboard) | `CBTExamWorkspace` held `finalResult` only in volatile React state while keeping the URL on `/mock-tests/.../attempt`, so any reload/reconnect reset `stage` to `'instructions'` | Persisted submitted `attemptId` in `omrwallah_last_active_result_<uid>` + short-lived `sessionStorage` recovery marker (`omrwallah_just_submitted_<uid>_<paperId>`), navigated directly to `/results?attempt=<id>` on submit in both `CBTExamWorkspace` and `PYQPracticeWorkspace`, and updated `App.tsx` to resolve `?attempt=` / last active result across both `testResults` and unified local attempts on mount/reload | **PASS** (Runtime check + Phase 3/4 `20/20`) |
| **Bug 3** | `/results` `'Evaluated Test History'` dropdown showed only 5 attempts and omitted the SSC CGL Mock, while Dashboard showed 6 | `ResultsPage.tsx` listed only raw `testResults` prop instead of merging unified local PYQ/CBT/Mock results like `DashboardPage.tsx` | Updated `ResultsPage.tsx` to compute `allHistoryResults` via `buildStudentDashboardAnalytics(testResults, undefined, undefined, ownerScope)` (deduplicated by `attemptId`/`id`), syncing URL `?attempt=` on switch | **PASS** (SSR verified `Evaluated Test History (6 Attempts):` including SSC CGL Mock) |

### 6.3 Fresh Re-Run Summary (December 9, 2026)
- `tsc --noEmit` (`npm run lint`): **PASS** (0 errors)
- `npm run build` (`prebuild` + `vite build` + `prerender` + `validateStaticAssets`): **PASS** (0 errors)
- Phase 1 (`verifyPhase1.ts`): **26 / 26 PASS**
- Phase 2 (`verifyPhase2.ts`): **10 / 10 PASS**
- Phase 3 (`verifyPhase3.ts`): **10 / 10 PASS**
- Phase 4 (`verifyPhase4.ts`): **10 / 10 PASS**
- Phase 5 (`verifyPhase5.ts`): **10 / 10 PASS**
- Phase 6 QA (`verifyPhase6QA.ts`): **7 / 7 PASS**
- Targeted Bugs 1–3 Runtime & SSR Verification: **PASS**
- Paperwork Deliverables Added: `SEO_URLS.md` (complete public SEO URL list) and `PHASE5_REPORT.md` (standalone Phase 5 report).

