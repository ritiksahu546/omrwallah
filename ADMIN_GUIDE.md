# OMRWallah V23 — Super Admin Portal Guide

## 1. Admin Portal Routes
All Super Admin routes use `noindex, nofollow` metadata and render inside a dedicated full-screen Green-and-White admin layout isolated from the public student header/footer:

- `/admin/login` — Firebase Authentication sign-in + role verification
- `/admin` — Super Admin Dashboard (real DB counts only + Quick Actions + Recent Audit Logs)
- `/admin/categories` — Dynamic Exam Categories CRUD (6 seeded in isolated test adapter)
- `/admin/exams` — Dynamic Exams CRUD across all 18 fields (27 seeded in isolated test adapter)
- `/admin/papers`, `/admin/papers/omr`, `/admin/papers/cbt`, `/admin/papers/new`, `/admin/papers/:id/edit` — Phase 2/3 Paper Management workspace
- `/admin/questions` — Phase 3 Central Question Bank workspace
- `/admin/mock-tests`, `/admin/mock-tests/new`, `/admin/mock-tests/:id/edit` — Phase 4 Mock Tests Builder workspace
- `/admin/import` — Phase 3 Bulk Import workspace
- `/admin/users` — User & Role Governance overview
- `/admin/settings` (`/admin/settings/seo`, `/admin/settings/website`) — SEO & Website Settings
- `/admin/audit-logs` — Immutable Admin Audit Logs

---

## 2. Designated Owner Account & UID-Only Security Model

- **Designated Owner Super Admin Email:** `gig.ritik546@gmail.com`
- **Authorized Isolated Local/Test UIDs (`.env.local`):** `7R4RBioZdZSWKR1XlBep6LKQQlv2` (`gig.ritik546@gmail.com`) and `UrxvuMnfYFcc20Ib9GE2d5upuCg2` (`priencesahu229@gmail.com`) — configured in gitignored `.env.local` via `VITE_DEV_ADMIN_UIDS` for the isolated dev/preview environment only. Hard-disabled on `omrwallah.in` and `www.omrwallah.in` via `isProductionHost()`; zero production Firestore writes or rules changes.
- **Authorization Is Strictly UID-Based (No Email Allowlist Exists):** Signing in with `gig.ritik546@gmail.com` alone does **not** grant Super Admin access. There is **no email allowlist**, no email-based bypass, and no hardcoded password anywhere in the codebase. Access is granted **only** after the signed-in account's Firebase Auth **UID** is explicitly authorized.

### How Verification Works
1. **Real Firebase Authentication:** Admins sign in via Google Sign-In (**Continue with Google Account**) or Firebase Email/Password at `/admin/login`.
2. **Verified `admins/{uid}` Role Check:** After sign-in, `verifySuperAdminAccess(user)` in `src/services/adminDataService.ts` checks strictly by Firebase Auth **UID**:
   - First checks Firestore document `admins/{uid}` (read-only) for `{ role: "super_admin", active: true }`.
   - On non-production preview/dev hosts ONLY (when `PLATFORM_CONFIG.useIsolatedAdminTestAdapter` is active and `isProductionHost()` is `false`), also checks explicitly authorized UIDs listed in `VITE_DEV_ADMIN_UIDS` or the local isolated admin registry (`omrwallah_v23_isolated_admin_registry`).
3. **Zero Weaknesses:**
   - **No email allowlist or email-based bypass.**
   - **No hardcoded passwords.**
   - **No public admin credentials.**
   - **No self-assigned admin role button in the UI.**
   - **No client-only route bypass.** Unauthenticated or non-authorized Firebase accounts see an explicit **Unauthorized Account** screen displaying their `Email`, `UID`, **Re-check Admin Role**, and **Sign Out** buttons.

---

## 3. Owner Login & Authorization Steps (`gig.ritik546@gmail.com`)

### Step 1 — First Login & Copy Your Firebase UID (Required First)
1. Open `/admin/login`.
2. Click **Continue with Google Account** and sign in with **`gig.ritik546@gmail.com`**.
3. On first login, you will see the **Unauthorized Account** screen. This is expected because authorization is strictly UID-based (there is no email allowlist).
4. Copy the exact **UID** shown on that screen (next to `UID:`). Keep the `/admin/login` tab open.

### Step 2A — Dev / Preview Path (Isolated Local Test Adapter — Zero Production Writes)
Use either option below while testing on a local or non-production preview host:

- **Option 1 — Environment Variable (`VITE_DEV_ADMIN_UIDS`) *(Primary Method — Configured)*:**
  1. The owner's isolated test UIDs (`7R4RBioZdZSWKR1XlBep6LKQQlv2` for `gig.ritik546@gmail.com` and `UrxvuMnfYFcc20Ib9GE2d5upuCg2` for `priencesahu229@gmail.com`) are configured in the gitignored `.env.local` file as `VITE_DEV_ADMIN_UIDS=7R4RBioZdZSWKR1XlBep6LKQQlv2,UrxvuMnfYFcc20Ib9GE2d5upuCg2`.
  2. Vite loads `.env.local` and exposes `import.meta.env.VITE_DEV_ADMIN_UIDS` to `verifySuperAdminAccess()` in `src/services/adminDataService.ts` only while `isIsolatedAdminAdapterActive()` is `true` (non-production hosts).
  3. After restarting the dev server (or rebuilding preview), sign in at `/admin/login` with your authorized owner account (or click **Re-check Admin Role** if already signed in) to enter `/admin`.
- **Option 2 — Local Dev Registration (Single-Browser QA Only):**
  1. Open browser DevTools -> **Application** -> **Local Storage** for the preview origin.
  2. Add key `omrwallah_v23_isolated_admin_registry` with this JSON value (replacing `<YOUR_COPIED_UID>`):
     ```json
     {
       "<YOUR_COPIED_UID>": {
         "uid": "<YOUR_COPIED_UID>",
         "email": "gig.ritik546@gmail.com",
         "displayName": "Site Owner",
         "role": "super_admin",
         "active": true,
         "createdAt": "2026-12-07T00:00:00.000Z"
       }
     }
     ```
  3. Click **Re-check Admin Role** on `/admin/login` to enter `/admin`.
- *Note:* Both dev/preview fallbacks (`VITE_DEV_ADMIN_UIDS` and `omrwallah_v23_isolated_admin_registry`) are **hard-disabled** on `omrwallah.in` and `www.omrwallah.in` via `isProductionHost()`.

### Step 2B — Production Path (Once V23 Rules Are Approved & Deployed)
1. Complete **Step 1** above so `gig.ritik546@gmail.com` has a Firebase Authentication user record and you have copied `<YOUR_COPIED_UID>`.
2. Open **Firebase Console** -> **Firestore Database** -> create (or open) collection `admins`.
3. Create a document with **Document ID** = `<YOUR_COPIED_UID>` and these fields:
   ```json
   {
     "uid": "<YOUR_COPIED_UID>",
     "email": "gig.ritik546@gmail.com",
     "displayName": "Site Owner",
     "role": "super_admin",
     "active": true,
     "createdAt": "2026-12-07T00:00:00.000Z"
   }
   ```
4. Return to `/admin/login` and click **Re-check Admin Role** to open the Super Admin Dashboard (`/admin`).

---

## 4. Isolated Local Test/Dev Adapter vs Production Firestore
In Phases 1–4, all CMS mutations (`categories`, `exams`, `pyqPapers`, `questionBank`, `importBatches`, `cbtPapers`, `mockTests`, `settings`, `auditLogs`) write strictly to local browser storage prefixed with `omrwallah_v23_isolated_admin_*`, `omrwallah_v23_pyq_*`, `omrwallah_v23_cbt_*` / `omrwallah_v23_qb_*`, and `omrwallah_v23_isolated_mock_tests`. A prominent dark-green banner at the top of the Admin Portal confirms when the isolated adapter is active. **Zero writes touch the production Firestore database or Firebase Storage.**

## 5. Managing Categories & Exams
- **Categories (`/admin/categories`):** Create, edit, reorder (`displayOrder`), publish/unpublish (`draft` / `published`), archive (`archived`), or delete categories. Use **Reset Test Seed** to restore the 6 initial categories and 27 exams inside the isolated test adapter.
- **Exams (`/admin/exams`):** Manage all 18 required exam fields — Display Name, Short Name, Full English Name, Hindi Name, URL Slug, Parent Category, Description, Icon, Featured Image, Supported Modes (`omr`, `cbt`, `pyq`, `mock`), Subjects list, Default Duration, Marking Correct (`+`), Wrong Penalty (`-`), Display Order, SEO Title, Meta Description, and Publication Status — with zero code changes required.

---

## 6. Adding, Validating & Publishing an OMR PYQ Paper (`/admin/papers`)

### Step 1 — Open OMR Papers Management
1. Sign in to `/admin` with your authorized Super Admin account (`gig.ritik546@gmail.com`).
2. Click **All Papers** (`/admin/papers`) or **OMR PYQ Papers** (`/admin/papers/omr`) in the left sidebar.
3. Click **Add OMR PYQ Paper** (`/admin/papers/new`) to open the 5-tab editor, or click **Edit** on an existing paper (such as the seeded CTET-style Demonstration paper).

### Step 2 — Tab 1: Basic Information
- Fill in **Paper Title** (required), optional **English Title** and **Hindi Title**, **Exam Category**, **Exam Name**, **Paper Type** (`PYQ`, `Demonstration / Sample`, `Practice`, or `Mock`), **Exam Mode** (`OMR`), **Examination Year**, **Examination Date**, **Shift / Session**, **Paper Code / Booklet Series**, and **Language** (`Bilingual`, `English`, or `Hindi`).
- If the paper is a sample or practice demonstration (not an official board paper), check **Label prominently as "Demonstration / Sample — Not an Official PYQ"**. Never upload fabricated official PYQs.

### Step 3 — Tab 2: Examination Configuration & Marking Rules
- Configure **Total Questions** (1–300), **Total Marks**, **Duration (min)**, **Marks / Correct**, **Negative Deduction** (stored internally as a non-positive value `<= 0`, e.g., `0.25` deduction -> `-0.25`), and **Options** (`4 Options A–D` or `5 Options A–E`).
- Choose the **Dropped / Cancelled Question Policy**:
  - `Award Bonus Marks to All Candidates` (`bonus_all`)
  - `Award Bonus Marks to Attempted Candidates Only` (`bonus_attempted`)
  - `Exclude Dropped Questions from Maximum Marks` (`exclude_from_max`)
- Define non-overlapping **Sections** covering `Q1` through `Total Questions`. Each section can optionally override `+Marks` and `-Neg` for section-specific marking.
- Enter **Exam Instructions** (one bullet per line).

### Step 4 — Tab 3: Question Paper PDF & Source Attribution
- Choose one of the three PDF input modes:
  1. **Hosted Public Path** (e.g., `/pyq-pdfs/demo-ctet-sample-paper.pdf`),
  2. **Upload Authorized PDF (Isolated Test Adapter)** (max 4 MB in local browser adapter; zero production Storage upload), or
  3. **Authorized External PDF URL (HTTPS)** (official board link; falls back gracefully to an authorized "Open PDF in New Tab" button if the remote host blocks CORS/iframe embedding).
- Always enter the **Official Source URL** and **Source Attribution & Copyright Note**.
- Toggle **Allow students to download this PDF** **ONLY** when redistribution/download is legally authorized.
- Click **Load PDF Preview** to verify page rendering via the lazy-loaded PDF.js viewer (auto-detects page count).

### Step 5 — Tab 4: Answer Key Management
- Enter the **Answer Key Paper Code** (must match the booklet Paper Code; mismatches trigger a warning) and **Official Answer Key Source URL**.
- Enter answers using any of four modes:
  - **Manual Grid:** Click one or more option bubbles per question (supports **Multi-key** such as `B` & `C`), mark **Dropped** questions, set custom **Bonus Marks**, and add optional short **Explanations**.
  - **Bulk Text:** Paste pairs such as `1:A, 2:B|C, 3:DROPPED, 4:D`.
  - **CSV Import:** Upload or paste `.csv` with columns `questionNo,acceptedAnswers,isDropped,bonusMarks,subject,explanation`.
  - **JSON Import:** Upload or paste a JSON array or question-to-answer map.

### Step 6 — Tab 5: SEO, Validation & Immutable Snapshot Publishing
- Review the **URL Slug** (`/pyq/<examSlug>/<slug>`), **SEO Title**, **Meta Description**, **Canonical Path**, **Tags**, and optional **Featured Image**.
- Click **Save Draft** at any time — drafts remain completely hidden from the public PYQ Library.
- Review the **Pre-Publish Validation** card. Publishing is strictly blocked if any question lacks an accepted answer (unless marked Dropped), if sections overlap, if scoring numbers are invalid, or if the PDF source is missing.
- Click **Preview** to inspect the student-facing summary before going live.
- Click **Validate & Publish** (or **Publish Immutable Snapshot**). Every publish freezes an immutable snapshot (`v1`, `v2`, ...). Subsequent draft edits will **not** alter the live published paper or corrupt historical student results until you explicitly publish the next version.
- Use **Unpublish** to return a live paper to draft, or **Archive** to remove it from the public catalog while preserving its version history and past student attempts. Versioned papers cannot be hard-deleted.

---

## 7. Managing the Central Question Bank (`/admin/questions`)

The Central Question Bank is your reusable bilingual repository for CBT papers (and future Phase 4 Mock Tests).

### Adding or Editing a Question Manually
1. Open **Question Bank** (`/admin/questions`) from the left admin sidebar and click **Add Question**.
2. Fill in classification metadata: **Exam Category**, **Exam**, **Subject**, **Topic**, **Chapter**, **Difficulty** (`Easy`, `Medium`, `Hard`), **Tags**, and **Source / Reference**.
3. Choose the **Question Type**:
   - `Single Correct` — exactly one option (`A`–`D` or `A`–`E`) is correct.
   - `Multiple Correct` — one or more options are correct (exact-set evaluation during scoring).
   - `True / False` — 2 options (`A: True`, `B: False`).
4. Enter the **Question Text**, **Options**, and **Explanation** in **English** and **Hindi** (bilingual support lets students toggle EN/HI per question inside the CBT exam).
5. Select the **Correct Answer(s)**, configure default **Marks** and **Negative Marks** (`<= 0`), choose **Status** (`Draft`, `Published`, or `Archived`), and click **Save Question**.

### Search, Filters & Safe Editing Guarantee
- Filter questions by search keyword, **Exam**, **Subject**, **Topic**, **Difficulty**, **Language** (`Bilingual`, `English`, `Hindi`), or **Status**, with pagination across large banks.
- **Safe Editing:** Whenever a question is added to a CBT paper, OMRWallah copies a detached snapshot (`CBTPaperQuestionSnapshot`) into the paper, and publishing freezes an immutable version (`v1`, `v2`). Editing or deleting a question later in `/admin/questions` **never corrupts or alters** any published CBT paper or historical student attempt.

---

## 8. Bulk Importing Questions & Answer Keys (`/admin/import`)

Use **Bulk Import** (`/admin/import`) to import large question sets into the Central Question Bank or validate/parse Answer Keys across **four formats**:

| Format | Supported Extensions / Input | Notes |
|---|---|---|
| **Excel (`.xlsx`)** | `.xlsx` / `.xls` file upload | Parsed client-side via `xlsx`; first sheet headers auto-mapped |
| **CSV** | `.csv` upload or pasted CSV text | RFC-style quoted CSV support (commas inside text preserved) |
| **JSON** | `.json` upload or pasted JSON array/object | Supports structured bilingual objects or flat key-value fields |
| **Structured Plain Text** | `.txt` upload or pasted text | Questions use labeled blocks (`Q:`, `HI:`, `A:`, `B:`, `C:`, `D:`, `ANS:`, `EXP:`, `SUBJECT:`, `TOPIC:`, `DIFFICULTY:` separated by `---`); Answer Keys use `1:A, 2:B|C, 3:DROPPED` |

### Exact Bulk Import Workflow (Mandatory Preview + Safe Rollback)
1. Open **Bulk Import** (`/admin/import`), choose **Target** (**Questions → Central Question Bank** or **Answer Keys**) and **Format** (`Excel (.xlsx)`, `CSV`, `JSON`, or `Structured Plain Text`).
2. Click **Download Template** to download a ready-to-fill sample file for your chosen target and format.
3. Upload your file (or paste text for CSV/JSON/Plain Text). For tabular files (`.xlsx` / `.csv`), review or adjust the **Column Mapping** dropdowns if your spreadsheet uses custom headers.
4. Click **Validate & Preview**. The mandatory preview screen displays:
   - Total rows parsed, **Valid Rows**, **Duplicate Rows** (both within the uploaded file and against existing Question Bank records), and **Error Rows**.
   - A **Row-by-Row Error Report** listing the exact `rowNumber` and failure reason (e.g., missing stem, missing options, invalid correct option).
5. Choose how to proceed:
   - **Import Valid Rows Only** (partial-import control — skips invalid/duplicate rows safely), or
   - **Cancel All** if you want to fix your file and re-upload cleanly.
6. **Draft-Only Landing:** All bulk-imported questions strictly land in **`draft`** status — they never go live automatically.
7. **Rollback / Undo Last Batch:** Every committed import is recorded as a batch with an ID, timestamp, and item count. Click **Rollback Last Batch** at any time to undo the most recent import cleanly (logged in Admin Audit Logs).

---

## 9. Building, Validating & Publishing a CBT Paper (`/admin/papers/cbt`)

1. Open **All Papers** (`/admin/papers`) or **CBT Papers** (`/admin/papers/cbt`) and click **Add CBT Paper** (`/admin/papers/cbt/new`).
2. **Tab 1 — Basic Info & Exam Config:** Set Paper Title (English & Hindi), Exam Category, Exam, Paper Type (`PYQ`, `Demonstration`, `Mock`, `Practice`), Year, Language, Duration, Default Positive/Negative Marks, Dropped Policy, and Exam Instructions. If it is a sample test, enable the **"Demonstration / Sample — Not an Official PYQ"** flag and link the official board website.
3. **Tab 2 — Sections & Marking Rules:** Define non-overlapping sections (e.g., Q1–Q6 Reasoning, Q7–Q12 Quant, Q13–Q18 English, Q19–Q24 GA) with optional per-section `+Marks` / `-Negative` overrides.
4. **Tab 3 — Paper Questions (3 Ways to Add):**
   - **Pick from Central Question Bank:** Filter and attach existing questions (stored as detached snapshots inside the paper).
   - **Add Manual Question:** Author a bilingual question directly inside the paper.
   - **Bulk Import Directly into Paper:** Paste or upload CSV / JSON / Plain Text / `.xlsx` questions straight into the current paper's question list.
   - Reorder, edit per-question overrides, or mark individual questions as Dropped.
5. **Tab 4 — SEO, Validation & Immutable Publishing:**
   - Review URL Slug (`/cbt/<examSlug>/<slug>`), SEO Title, Meta Description, and Pre-Publish Validation checklist.
   - Click **Save Draft** (hidden from students), **Preview**, or **Validate & Publish** to freeze an immutable `v1` snapshot.
   - Later edits remain in working draft until you publish `v2`; use **Unpublish** or **Archive** anytime while preserving historical student attempts.

---

## 10. Creating, Validating, Scheduling & Publishing Mock Tests (`/admin/mock-tests`)

Use **Mock Tests** (`/admin/mock-tests`) to create and publish five curated mock test types for students (**Full-Length**, **Subject-Wise**, **Chapter-Wise**, **Topic-Wise**, and **Daily Practice**). *(Student-generated **Custom Tests** are strictly private to each student and never appear in the admin or public mock catalog.)*

### Step 1 — Start a New Mock Test
1. Open **Mock Tests** (`/admin/mock-tests`) from the left admin sidebar and click **Create Mock Test** (`/admin/mock-tests/new`).
2. **Tab 1 — Basic Info, Scope & Schedule:**
   - Choose **Mock Type**: `Full-Length`, `Subject-Wise`, `Chapter-Wise`, `Topic-Wise`, or `Daily Practice`.
   - Enter **Title (English)**, optional **Title (Hindi)**, **Exam Category**, **Exam**, and scope (**Subjects**, **Chapter**, **Topic**) as appropriate for the mock type.
   - Configure **Target Question Count**, **Duration (minutes)**, **Marks / Correct**, **Negative Marks** (`<= 0`), **Language**, and **Exam Instructions**.
   - If the mock uses sample/demonstration questions, keep **"Demonstration / Sample — Not an Official PYQ"** checked and set the official board reference URL.
   - Choose **Schedule / Visibility**:
     - `Always Available` (`always`) — visible immediately after publish.
     - `Scheduled Publish Window` (`scheduled`) — specify `Start` and/or `End` timestamps; the public library automatically hides the mock before `Start` (`Upcoming`) and after `End` (`Expired`).

### Step 2 — Tab 2: Assemble Questions (3 Published-Only Sources)
All mock questions must come from **Published** sources:
1. **Auto-Fill from Published Question Bank:** Filter by Exam, Subject, Chapter, Topic, and Difficulty to attach matching `published` questions as detached snapshots.
2. **Reuse an Existing Published CBT Paper:** Clone questions and sections from any published CBT paper in one click.
3. **Manual Picker:** Search and select individual `published` Question Bank items.
- **Draft & Archived Questions Are Strictly Blocked:** Questions in `draft` or `archived` status are never silently included. If a previously attached question is later moved to `draft` or `archived` in the Question Bank, pre-publish validation flags and blocks publishing until it is replaced or re-published.

### Step 3 — Tab 3 & Tab 4: Student Preview, Strict Validation & Immutable Publishing
- **Tab 3 — Student Preview:** Inspect the exact bilingual questions, options, sections, and markings students will see.
- **Tab 4 — SEO, Validation & Publish:**
  - Review the URL slug (`/mock-tests/<examSlug>/<slug>`), SEO Title, and Meta Description.
  - Review the **Pre-Publish Validation** checklist. Publishing is strictly blocked if:
    - Attached/available published questions are fewer than your configured **Target Question Count**,
    - Any attached Question Bank source item is `draft` or `archived`,
    - The scheduled publish window has an invalid `Start >= End` range, or
    - Marking/duration configuration is invalid.
  - Click **Save Draft** (hidden from public library) or **Validate & Publish** to freeze an immutable `v1` snapshot. Subsequent edits stay in working draft until you publish `v2`.
  - Use **Unpublish** to pull a live mock back to draft, **Archive** to retire it while preserving historical student results, or **Delete** on unversioned drafts only.
