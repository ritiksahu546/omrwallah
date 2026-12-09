# OMRWallah V23 — Release Notes

---

## V23.4.0 — Phase 5: Student Dashboard & Green-and-White Platform Homepage

**Date:** December 7, 2026  
**Scope:** Phase 5 ONLY (Isolated Local Test Environment — Zero Production Deployments, Zero Production Firebase Writes)  
**Status:** Complete — Pending Owner Approval before Phase 6

### Highlights
1. **New Green-and-White Platform Homepage (`/`):**
   - Redesigned in the V23 Green-and-White design system (`#166534` Primary, `#16A34A` Secondary, `#14532D` Dark, clean white/slate-50 canvas) with the OMRWallah tagline *"Practice Today. Perform Better Tomorrow."*
   - **Prominent Real Exam Search:** Searches all 27 configured real exams and 6 published categories across English, Hindi, slugs, and subjects with direct jump links to PYQ, CBT, and Mock Tests.
   - **Real Data Only:** Live Exam Category Cards (with real exam counts), Popular Exams (category-filterable), Previous Year Papers (`/pyq`), Mock Tests (`/mock-tests` + `/mock-tests/custom` + `/mock-tests/daily`), CBT Practice (`/cbt`), and all existing OMR Tools (`/creator`, `/templates`, `/omr-sheet-pdf`, `/practice`, plus all exam guides & blog links). Zero fake statistics, zero fake testimonials, zero `/scan` links, zero paid/upgrade messaging.
   - **Lazy-Loaded Below-the-Fold Details (`HomeBelowFoldDetails.tsx`):** Code-split via `React.lazy` for How It Works, Platform Features, Student Benefits, and interactive A4 OMR Preview — keeping `pdfjs-dist`, `jspdf`, `xlsx`, and CBT workspace libraries completely off the homepage bundle.
   - **Homepage SEO & `FAQPage` Structured Data:** Preserved existing `/` `title`, `description`, `canonicalPath: '/'`, Open Graph, and Twitter tags **unchanged**; added `faqs: HOME_FAQS` to `SEO_CONFIG.home` matching the visible Homepage FAQ accordion verbatim so `FAQPage` JSON-LD emits cleanly in prerendered HTML.
2. **Upgraded Student Dashboard (`/dashboard`):**
   - **Profile Summary & Guest Mode:** Clearly shows Guest Mode (*Saved Locally on This Device*) with optional non-blocking *Sign In for Cloud Sync* / *Create Free Account* buttons for guests, and name/email/target exam + Profile link for signed-in students.
   - **My Tests & Results:** Unified history across Digital OMR Practice, PYQ, CBT, and Mock Tests with mode filters, scorecards, and direct one-click Result PDF downloads.
   - **Lazy Performance Analytics & Charts (`DashboardCharts.tsx`):** Real Total Tests, Questions Attempted, Overall Accuracy, Average Score, Best Score, Practice Time, interactive SVG Score & Accuracy Trend chart (Line & Bar toggle), Subject-Wise performance bars, and Section-Wise analytics computed strictly from real student attempts — removed legacy hardcoded 0% Physics/Chemistry/Biology/Maths placeholders in favor of clean empty states with CTAs.
   - **Recent Activity, Saved Sheets, Saved / Bookmarked Papers & Downloads:** Preserved existing Saved OMR Sheets inside Dashboard; added `BookmarkButton` on PYQ, CBT, and Mock detail pages (scoped per `'guest'` or Firebase `uid`); added Result PDF Downloads tracking with one-click re-download across all 4 modes.
3. **Unified Responsive Navigation (`Navbar.tsx`, `Sidebar.tsx`, `MobileBottomNav.tsx`):**
   - Desktop navigation (`Home`, `PYQ`, `CBT`, `Mock Tests`, `OMR Creator`, `Templates`, `Dashboard`) now stays accessible for both guest and signed-in students across public and workspace routes; full mobile drawer preserves all secondary links.
   - `MobileBottomNav` updated to V23 green (`#166534` / `#16A34A`) and automatically hidden on active exam routes (`practice`, `/practice`, `/attempt`, `pyq/local-practice`) to prevent overlapping exam controls.
4. **Privacy-Safe Homepage Analytics:**
   - Added `homepage_interaction` (`section_name`, `target_route`) strictly gated to `omrwallah.in` with PII stripping.

---

## V23.3.0 — Phase 4: Mock Tests, Daily Practice & Private Custom Test Builder

**Date:** December 7, 2026  
**Scope:** Phase 4 ONLY (Isolated Local Test Environment — Zero Production Deployments, Zero Production Firebase Writes)  
**Status:** Complete & Approved by Owner

### Highlights
1. **Six Complete Mock Test Modes (100% FREE for Students):**
   - **Full-Length Mock Tests (`full_length`), Subject-Wise (`subject_wise`), Chapter-Wise (`chapter_wise`), Topic-Wise (`topic_wise`), Daily Practice (`daily_practice`), and Private Custom Tests (`custom`)** — all assembled strictly from published Central Question Bank items and/or published CBT papers.
2. **Admin Mock Tests CMS (`/admin/mock-tests`, `/admin/mock-tests/new`, `/admin/mock-tests/:id/edit`):**
   - 4-tab Mock Builder supporting (a) filter-based auto-fill from published Question Bank, (b) manual published question picker, and (c) reusing an existing published CBT paper.
   - Configurable EN/HI titles, exam, subject/chapter/topic scope, question count, duration, marking scheme, and visibility schedule (`always` or `scheduled` start/end publish window).
   - **Strict Pre-Publish Validation:** Blocks publishing when matching/attached published questions are fewer than configured `questionCount` or when any attached Question Bank item is `draft` or `archived` (never silently included).
   - **Immutable Snapshot Publishing:** Freezes `v1`/`v2` snapshots on publish so working draft edits never alter live mocks or historical student attempts; supports Unpublish, Archive, and Draft Delete with audit logging.
3. **Public Mock Tests Library, Detail Pages & SEO (`/mock-tests`, `/mock-tests/:examSlug`, `/mock-tests/:examSlug/:mockSlug`):**
   - Displays ONLY published and currently in-window mock snapshots with search, Exam/Subject/Mock Type filters, `100% FREE` badges, featured Daily Practice & Private Custom Builder cards, `LearningResource` + `BreadcrumbList` JSON-LD, and automatic `noindex` on empty exam hubs, `/daily`, `/custom`, and `/attempt`.
4. **Daily Practice & Private Custom Test Builder (`/mock-tests/daily`, `/mock-tests/custom`):**
   - **Daily Practice:** Deterministic daily drill titled `"Daily Practice — <today's date>"`, clearly labeled `"Demonstration / Sample"` when sourced from demonstration Question Bank items, rotating automatically each calendar day.
   - **Private Custom Tests:** Students choose Exam, Subject(s), Topic(s), Difficulty Mix, Question Count, and Duration; validates against real published pool counts; stored strictly privately per `'guest'` or signed-in Firebase `uid` and never leaked into the public Mock Library.
5. **Zero-Duplication CBT & Unified Scoring Reuse:**
   - All published, daily, and custom mock attempts launch directly inside the Phase 3 authentic 5-state CBT Exam Workspace (`CBTExamWorkspace`) with wall-clock `deadlineAt` timer/resume, direct post-submission navigation to `PYQResultView`, Phase 2 Unified Scoring Engine (`evaluateCBTAttempt`), Dashboard `TestResult` bridge, and real `%PDF-` scorecard export.
6. **One Clearly Labeled Demonstration Full-Length Mock:**
   - 24 original bilingual SSC Tier-1 pattern questions across 4 sections (`ssc-cgl-demonstration-full-length-mock-24q`), immutable `v1`, prominently labeled `"Demonstration / Sample — Not an Official PYQ"` with official SSC board link (`https://ssc.gov.in/`).
7. **Privacy-Safe Mock Analytics:**
   - Added `mock_viewed`, `mock_started`, `mock_completed`, and `custom_test_created` with whitelisted non-PII params (`mock_type`, `subject_count`, `difficulty_mix`), permanent per-`attempt_id` dedupe on `mock_completed`, and production-host gating (`omrwallah.in` only).

---

## V23.2.0 — Phase 3: CBT Platform, Central Question Bank & Bulk Import

**Date:** December 7, 2026  
**Scope:** Phase 3 ONLY (Isolated Local Test Environment — Zero Production Deployments, Zero Production Firebase Writes)  
**Status:** Complete & Approved by Owner

### Highlights
1. **Central Question Bank (`/admin/questions`):**
   - Full bilingual (English & Hindi) Question Bank CRUD supporting `single_correct`, `multiple_correct`, and `true_false` question types, difficulty (`Easy`, `Medium`, `Hard`), subject, topic, chapter, marks, negative marks, tags, source/reference, and lifecycle status (`draft`, `published`, `archived`).
   - Full-text search, 6 simultaneous filters (Exam, Subject, Topic, Difficulty, Language, Status), pagination, real KPI counters, and audit logs.
   - **Safe-Edit Snapshot Isolation:** Published CBT papers embed detached immutable question snapshots, so editing or deleting a Question Bank item never corrupts published papers or past student attempts.
2. **Multi-Format Bulk Import Engine (`/admin/import`):**
   - Supports importing both **Questions** and **Answer Keys** from **Excel (`.xlsx`)**, **CSV**, **JSON**, and **Structured Plain Text**.
   - Includes downloadable starter templates for every format, interactive column mapping, mandatory preview table, row-by-row error report (`rowNumber` + exact reason), in-file & existing-bank duplicate detection, partial-import control (import valid rows only or cancel all), and one-click rollback/undo of the last committed batch.
   - Imported questions strictly land in `draft` status for review before publishing.
3. **CBT Paper Management (`/admin/papers/cbt`, `/admin/papers/cbt/new`, `/admin/papers/cbt/:id/edit` & unified `/admin/papers`):**
   - 4-tab CBT builder allowing admins to assemble papers from (a) Central Question Bank (detached snapshots), (b) manual bilingual entry, or (c) direct bulk import into the paper.
   - Configurable sections with per-section marking overrides, pre-publish validation, student-view preview, immutable `v1`/`v2` snapshot publishing, Unpublish, and Archive.
   - Unified `/admin/papers` view manages both OMR PYQ and CBT papers with mode filters and quick create buttons.
4. **Public CBT Library & SEO Pages (`/cbt`, `/cbt/:examSlug`, `/cbt/:examSlug/:paperSlug`):**
   - Lists ONLY published immutable CBT papers with search, exam/language filters, pagination, `100% FREE` badges, Demonstration notice banners, `LearningResource` + `BreadcrumbList` JSON-LD, and `noindex` on empty exam hubs & attempt routes.
5. **Authentic Indian SSC/IBPS CBT Exam Interface (`/cbt/:examSlug/:paperSlug/attempt` & `/practice` alias):**
   - Full-screen focused exam shell (hides site Navbar, Sidebar, Footer, MobileBottomNav, and InstallBanner).
   - Mandatory pre-test instructions screen with confirmation checkbox before starting.
   - Authentic 5-state Question Palette (`Not Visited`, `Not Answered`, `Answered`, `Marked for Review`, `Answered & Marked for Review`), section tabs, per-question English/Hindi language toggle, `Previous`, `Save & Next`, `Mark for Review & Next`, `Clear Response`, wall-clock `deadlineAt` timer surviving reload, auto-save + resume prompt, submission summary modal, auto-submit on expiry, and duplicate-submit lock.
6. **Unified Scoring Engine Reuse & Bilingual Results:**
   - Zero duplicate scoring code: `evaluateCBTAttempt()` delegates directly to the Phase 2 Unified Scoring Engine (extended for `multiple_correct`, per-question marking, and bilingual question/explanation review), displays inside `PYQResultView`, exports real A4 `%PDF-` scorecards via `jsPDF`, and syncs cleanly to Dashboard history without fake AIR/rank/percentile.
7. **One Clearly Labeled SSC-Style Demonstration CBT Test:**
   - 24 original bilingual SSC Tier-1 pattern questions (`ssc-cgl-demonstration-sample-cbt-24q`) across 4 sections, prominently labeled `"Demonstration / Sample — Not an Official PYQ"` with official SSC board link (`https://ssc.gov.in/`).
8. **Privacy-Safe CBT Analytics:**
   - Added `cbt_viewed`, `cbt_started`, and `cbt_completed` with whitelisted non-PII params, permanent per-`attempt_id` dedupe (`attempt_id` stripped before GA4), and production-host gating (`omrwallah.in` only).

---

## V23.1.0 — Phase 2: OMR PYQ Platform

**Date:** December 7, 2026  
**Scope:** Phase 2 ONLY (Isolated Local Test Environment — Zero Production Deployments, Zero Production Firebase Writes)  
**Status:** Complete & Approved by Owner

### Highlights
1. **Complete OMR PYQ Admin CMS (`/admin/papers`, `/admin/papers/omr`, `/admin/papers/new`, `/admin/papers/:id/edit`):**
   - Five-tab CMS workflow: Basic Information (English & Hindi titles, exam category/exam, paper type, year, date, shift, paper code, language, mode), Examination Configuration (questions, total marks, duration, marking scheme, 4/5 options, section-specific marking overrides, 3 dropped-question policies, exam instructions), Question Paper PDF Management (hosted path, isolated test PDF upload, authorized external PDF URL, official source attribution, controlled download toggle, on-demand lazy PDF.js preview), Answer Key Management (manual paginated grid, Bulk Text, CSV, and JSON importers with multi-key, dropped, custom bonus marks, explanations, and paper-code mismatch check), and SEO & Publishing.
   - Strict pre-publish validation blocks incomplete answer keys, missing PDFs, overlapping sections, and invalid marking configurations.
   - **Immutable Published Version Snapshots:** Publishing freezes `v1`, `v2`, etc. Working draft edits never mutate live published papers or historical student attempts. Supports Unpublish, Archive, and delete protection for versioned papers.
2. **Public OMR PYQ Library & SEO Routes (`/pyq`, `/pyq/:examSlug`, `/pyq/:examSlug/:paperSlug`):**
   - Strictly renders ONLY published papers resolved to their immutable published snapshots (zero draft leakage).
   - Search, Exam/Year/Language filters, pagination, prominent `100% FREE` badges, Demonstration notice banners, breadcrumbs, unique titles/descriptions, `LearningResource` + `BreadcrumbList` JSON-LD, and automatic `noindex` on empty exam hubs (preventing thin pages).
3. **Full-Screen Split-View OMR PYQ Practice Workspace (`/pyq/:examSlug/:paperSlug/practice`):**
   - Distraction-free exam shell (hides site Navbar, Sidebar, Footer, MobileBottomNav, and InstallBanner).
   - **Desktop Split-View:** Independently scrollable Lazy PDF.js Question Paper Viewer on the left + Digital OMR Sheet with section tabs on the right.
   - **Mobile Two-Tab View:** Instant switch between `Question Paper` and `OMR Sheet` while keeping both mounted so current PDF page, zoom level, marked bubbles, and countdown timer are never reset.
   - Wall-clock `deadlineAt` timer persistence, auto-save, resume prompt on reload, auto-submit on expiry, duplicate-submit lock, and inline confirmation modals for partial/zero-answer submission and Clear All.
4. **Student-Owned Local PDF Practice (`/pyq/local-practice`):**
   - Allows students to practice with any `.pdf` file on their own device in split-view / 2-tab mode.
   - **Zero Upload Privacy Guarantee:** Files are read strictly into browser memory (`ArrayBuffer`) and never uploaded to any server or cloud storage.
5. **Unified Scoring Engine, Scorecard View & Real Result PDF Export:**
   - Supports section-specific marking, multiple accepted answers, and 3 explicit dropped-question policies (`bonus_all`, `bonus_attempted`, `exclude_from_max`) with division-by-zero safe accuracy and percentage calculations.
   - Real downloadable Result Scorecard PDF generated via `jsPDF` (zero fabricated AIR, rank, or percentile).
6. **One Clearly Labeled Demonstration Sample Paper:**
   - 30 original CTET-style sample questions compiled into a 5-page PDF (`public/pyq-pdfs/demo-ctet-sample-paper.pdf`), explicitly marked `"Demonstration / Sample — Not an Official PYQ"` on every PDF page, library card, detail page, practice workspace, and scorecard, linking to `https://ctet.nic.in/`.
7. **Privacy-Safe PYQ Analytics:**
   - Added `pyq_viewed`, `pyq_started`, and `pyq_completed` with strictly whitelisted non-PII parameters, permanent per-`attempt_id` deduplication (`attempt_id` stripped before GA4), and production-host gating (`omrwallah.in` only).

---

## V23.0.0 — Phase 1: Foundation, Scanner Retirement & Super Admin CMS

**Date:** December 7, 2026  
**Rollback Checkpoint:** `_archive/v22_checkpoint/`

### Highlights
1. **Physical OMR Scanner Retired & Archived:** Removed `/scan` active workspace, camera permissions, and `scanner_used` analytics while preserving source code in `_archive/scanner_v22/`. Visiting `/scan` now serves a clean `410 Gone` retired feature notice directing users to Online OMR Practice, OMR Creator, and Templates.
2. **Online Practice & Scorecard Reliability Hardened:** Wall-clock `deadlineAt` timer persistence, completed-attempt resume guard, `isSubmittingRef` duplicate-submit protection, inline zero-answer confirmation modal, configurable marking schemes (`+4/-1`, `+2/-0.5`, `+1/-0.25`, `+1/0`), section-level answer key recalculation, persisted Auto-Advance toggle (OFF by default), and removal of native `window.confirm` dialogs.
3. **100% Free Student Platform Launch Mode:** Disabled all student premium locks, upgrade popups, and paid tier cards; updated `/pricing` to the Green-and-White V23 Free Platform page while preserving SEO indexing.
4. **Secure Super Admin CMS Foundation (`/admin/*`):** Firebase Authentication + UID-only `admins/{uid}` (`super_admin`) guard; isolated local test/dev adapter; Dynamic Categories (6) & Exams (27) CRUD; collapsible sidebar + mobile drawer; immutable audit logs; Guest Dashboard & Admin Sign Out bug fixes verified.
5. **Scalable V23 Database Blueprint & Security Rules (Local Only):** Updated `firebase-blueprint.json`, `firestore.rules`, `storage.rules`, and added `firestore.indexes.json` (NOT deployed to production).
6. **Preserved Assets & SEO:** All 8 static PDFs (`public/pdfs/`), 8 preview PNGs (`public/images/omr/`), `public/og-image.png`, and 10-entry image `public/sitemap.xml` remain intact.
