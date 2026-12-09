# OMRWallah V23 — Existing Code Audit (Baseline V22)

**Audit Scope:** Full inspection of the existing OMRWallah codebase (`omrwallah.in`) prior to V23 Phase 1 changes. Every item below is verified directly against source files on disk.
**Checkpoint Backup Created:** `_archive/v22_checkpoint/` (contains pre-V23 copies of `App.tsx`, `ScanOMRPage.tsx`, `omrImageProcessor.ts`, `firestore.rules`, `storage.rules`, `firebase-blueprint.json`, `vercel.json`, `package.json`, `metadata.json`, `index.html`).

---

## 1. Tech Stack & Build Pipeline (Verified)
- **Framework:** React 19 (`react@^19.0.0`, `react-dom@^19.0.0`), TypeScript 5.8, Vite 6.2, Tailwind CSS 4.1 (`@tailwindcss/vite`).
- **Routing:** Custom SPA History API router in `src/App.tsx` with build-time SSG prerendering (`scripts/prerender.tsx`) into `dist/<route>/index.html` and `dist/<route>.html`.
- **PDF & Sheet Generation:** `jspdf@^4.2.1` true vector A4 generator (`src/utils/pdfGenerator.ts`), shared deterministic layout engine (`src/utils/omrLayoutEngine.ts`), Code 128 barcode & QR encoder (`src/utils/barcodeGenerator.ts`, `qrcode@^1.5.4`), and React preview renderer (`src/components/omr/OMRSheetRenderer.tsx`).
- **Backend / Auth / Storage (Production Config — Preserved Untouched):**
  - `firebase-applet-config.json`: Firebase project `omrwallah`, Firestore database `ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40`.
  - `src/context/AuthContext.tsx`: Email/password + Google Sign-In, auto-provisioning `users/{uid}` profile doc.
  - `src/services/omrFirebaseService.ts`: Saves/loads/deletes `omr_sheets` and `test_results` in Firestore with `localStorage` fallback for guest users.
- **PWA:** `vite-plugin-pwa@^1.2.0` (`manifest.webmanifest`, `sw.js`, `PWAInstallButton.tsx`).
- **Build & Static Asset Pipeline (`package.json`):**
  - `prebuild`: `npm run generate:static-assets && npm run validate:static-assets`
  - `build`: `vite build && tsx scripts/prerender.tsx`
  - `lint`: `tsc --noEmit`
- **Verified Static Assets on Disk:**
  - `public/pdfs/`: 8 PDFs (`omr-sheet-{25,50,100,150,180,200}-questions.pdf`, `ctet-paper-{1,2}-omr-sheet.pdf`).
  - `public/images/omr/`: 8 PNG preview images matching all 8 static PDFs.
  - `public/og-image.png`: 1200×630 PNG (688,279 bytes).
  - `public/sitemap.xml`: Generated automatically by `scripts/prerender.tsx` with 10 `<image:image>` entries (8 on `/omr-sheet-pdf` + 2 on `/ctet-omr-sheet`) and 24 public `<loc>` URLs.

---

## 2. Existing Routes Inventory (Pre-V23)
- **Public / Prerendered Routes:** `/`, `/creator`, `/templates`, `/practice`, `/pricing`, `/blog`, `/blog/<10 slugs>`, `/faq`, `/omr-sheet-generator`, `/omr-sheet-maker`, `/omr-sheet-pdf`, `/online-omr-sheet`, `/omr-sheet-for-coaching`, `/omr-sheet-for-schools`, `/omr-practice`, `/omr-exams`, `/neet-omr-sheet`, `/jee-omr-sheet`, `/ssc-omr-sheet`, `/cuet-omr-sheet`, `/ctet-omr-sheet`, `/about`, `/contact`, `/privacy-policy`, `/terms`, `/terms-and-conditions`.
- **Interactive / App Workspace Routes (noindex):** `/dashboard`, `/saved`, `/tests`, `/results`, `/analytics`, `/profile`, `/settings`, and **`/scan`** (to be removed in Phase 1).
- **Admin Routes:** None existed in V22 (new `/admin/*` portal to be built in Phase 1).

---

## 3. Existing Firestore Collections & Rules (Pre-V23)
Verified from `firebase-blueprint.json` and `firestore.rules`:
1. `users/{userId}` — owner read/write, prevents role self-escalation (`role` locked to `'student'` or `'teacher'` unless admin).
2. `omr_sheets/{sheetId}` — owner read/write or public read if `isPublic == true`.
3. `test_results/{resultId}` — owner read/write.
- `storage.rules`: `users/{userId}/**` (max 5MB image), `omr_exports/{userId}/**` (max 15MB PDF).
- **Gap for V23:** Missing `admins`, `categories`, `exams`, `papers`, `paperVersions`, `paperQuestions`, `questions`, `questionVersions`, `answerKeys`, `attempts`, `results`, `bookmarks`, `auditLogs`, `settings`, and future organization/monetization architecture. Also `isAdmin()` previously checked `users/{uid}.data.role == 'admin'` instead of a dedicated `admins/{uid}` authorization collection.

---

## 4. Physical OMR Scanner Footprint Audit (Items to Remove & Archive)
- **Active Source Files to Archive & Delete from `src/`:**
  - `src/pages/ScanOMRPage.tsx` (60,290 bytes)
  - `src/utils/omrImageProcessor.ts` (24,276 bytes)
- **Routing & Hosting Config:**
  - `src/App.tsx`: `ScanOMRPage` import, `'scan'` in `VALID_PUBLIC_ROUTES` / `isAppWorkspaceRoute` / render switch, `'scan_result'` analytics source tag.
  - `scripts/prerender.tsx`: `'scan'` in `SPA_APP_ROUTES`.
  - `vercel.json`: `/scan` and `/scan/:path*` explicit rewrite entries.
- **Permissions & Analytics:**
  - `metadata.json`: `"requestFramePermissions": ["camera"]` and `"Scan"` in description.
  - `src/utils/analytics.ts`: `'scanner_used'` event type.
- **Navigation, Settings & Marketing Copy:**
  - `Navbar.tsx` (`/scan` link, old tagline), `Sidebar.tsx` (`Scan OMR` item), `HomePage.tsx` (Scanner feature card, Step 05, Student/Teacher scanner mentions, Mobile App PWA Scanner button & mockup, footer hub cards), `DashboardPage.tsx` (`Scan OMR` button & CTA card), `ResultsPage.tsx` (`Scan New Sheet` button & empty state), `MyTestsPage.tsx` (`Scan OMR` button & headings), `AnalyticsPage.tsx` (`Scan OMR Sheet` CTA), `SettingsPage.tsx` (`scannerSensitivity`, `autoStraighten`), `appSettings.ts`, `OMRCreatorPage.tsx`, `OMREditorDesignTab.tsx`, `OMREditorAdvancedTab.tsx`, `PWAInstallButton.tsx`, `FAQPage.tsx`, `PricingPage.tsx`, `AboutPage.tsx`, `PrivacyPolicyPage.tsx`, `TermsPage.tsx`, `OMRCoachingLanding.tsx`, `OMRSchoolsLanding.tsx`, `OMRSheetGeneratorLanding.tsx`, `mockData.ts`, `seoConfig.ts`, `seo.ts`, `index.html`, `public/llms.txt`.
- **Dependencies Check (`package.json`):** No scanner-only npm packages exist (`qrcode` is used for OMR QR codes, `jspdf` for PDFs, `sharp` for static PNG previews). Zero packages need removal.

---

## 5. Confirmed Bugs Audited in V22 Code
1. **Zero-Answer Practice Submission Blocked (`src/pages/PracticeOMRPage.tsx:777`):**
   - `handleSubmitTest` rejects submission if `attemptedCount === 0` with an error toast, preventing students from submitting a blank/0-answer sheet even after explicit confirmation.
2. **Duplicate Submission Race (`src/pages/PracticeOMRPage.tsx:669, 776`):**
   - No synchronous submission guard (`isSubmittingRef`); double-clicking Submit or simultaneous timer auto-submit can invoke `onCompleteTest` multiple times and save duplicate results.
3. **Timer Does Not Preserve Original Examination Deadline Across Refresh (`src/pages/PracticeOMRPage.tsx:189–262, 372–429`):**
   - Persists `secondsLeft` snapshot rather than an absolute `deadlineAt` wall-clock timestamp. Reloading after closing/refreshing the tab freezes elapsed time instead of honoring the original exam deadline.
4. **Completed Attempt Resume Risk (`src/pages/PracticeOMRPage.tsx`):**
   - Session persistence lacks an `attemptId` and `status: 'in_progress' | 'completed'` guard to guarantee a completed attempt can never reopen as incomplete.
5. **Auto-Advance Inconsistency (`src/pages/PracticeOMRPage.tsx:752–756`):**
   - Keyboard shortcuts (A/B/C/D) unconditionally auto-advance while bottom-bar taps do not, with no persisted user toggle (should be OFF by default, optional toggle persisted in settings/localStorage).
6. **Hardcoded `+4 / -1` Marking Scheme (`src/App.tsx:680–701` & `src/pages/ResultsPage.tsx:106, 383, 413, 425`):**
   - Evaluation ignores configured marking schemes (`+4/-1`, `+2/-0.5`, `+1/-0.25`, `+1/0`, or exam preset defaults such as CTET `+1/0`).
7. **Stale Section Performance on Answer Key Recalculation (`src/pages/ResultsPage.tsx:108–110`):**
   - Updating an answer key on the Results page recalculates total score but shallow-copies stale `sectionPerformance` arrays without recomputing section scores/accuracy.
8. **Native `window.confirm` Dialogs (`ResultsPage.tsx:241`, `MyTestsPage.tsx:217`):**
   - Uses blocking `window.confirm` dialogs instead of accessible inline confirmation modals.
9. **Production GA4 Fires from Local/Dev Environments (`index.html` & `src/utils/analytics.ts`):**
   - `G-BRCKWGNR3M` executes unconditionally regardless of `window.location.hostname`, meaning local/dev/test traffic would pollute production GA4.

---

## 6. Student Premium Restrictions Audited (To Disable in Phase 1)
- `src/components/common/Sidebar.tsx` (lines 122–151): `"Upgrade to Pro"` / `"Get Pro Now"` card.
- `src/components/common/ProUpgradeModal.tsx`: Modal displaying paid Pro/Institute tiers (₹299/mo, ₹1,499/mo) and waitlist popup.
- `src/App.tsx`: Renders `<ProUpgradeModal>` and passes `onOpenProModal`.
- `src/pages/PricingPage.tsx`: Displays paid Pro/Institute tiers and upgrade triggers (while route `/pricing` is indexed and must remain live, rewritten for 100% Free student launch).
- `src/components/common/Navbar.tsx`: `"Free Tier"` pill implying paid tiers.
- `src/data/mockData.ts`: FAQ answers referencing Pro plan and paid features.

---

## 7. Reusable Core Assets & Services to Preserve
- `src/utils/omrLayoutEngine.ts` (shared deterministic A4 layout engine — untouched)
- `src/utils/pdfGenerator.ts` (true vector A4 PDF export — preserved)
- `src/utils/barcodeGenerator.ts` (Code 128 + QR vector generator — preserved)
- `src/components/omr/OMRSheetRenderer.tsx` (live interactive & print preview — preserved)
- `src/data/staticPdfs.ts` & `scripts/generateStaticAssets.ts` & `scripts/validateStaticAssets.ts` (8 PDFs + 8 PNGs pipeline — preserved)
- All 10 live blog articles (`src/data/blogArticles.ts`), all exam guides (`/neet-omr-sheet`, `/jee-omr-sheet`, `/ssc-omr-sheet`, `/cuet-omr-sheet`, `/ctet-omr-sheet`), and all canonicals/SEO routes.
