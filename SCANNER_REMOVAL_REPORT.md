# OMRWallah V23 — Physical OMR Scanner Removal Report

**Decision:** Complete removal of the Physical/Camera OMR Scanner feature from the active application while archiving source code outside `src/` and preserving all other OMR features (OMR Sheet Creator, Vector PDF Export, Printable Templates, Barcode/QR markers, Online Digital OMR Practice, Answer Keys, Digital Scorecards).

---

## 1. Archived Files (Outside `src/`)
- `_archive/scanner_v22/ScanOMRPage.tsx` (original active page preserved intact)
- `_archive/scanner_v22/omrImageProcessor.ts` (original browser image processor preserved intact)
- `_archive/scanner_v22/README.md` (archival metadata & restoration notes)
- `tsconfig.json` updated with `"exclude": ["node_modules", "dist", "_archive"]` so archived code is never compiled or bundled.

## 2. Deleted Active Source Files
- `src/pages/ScanOMRPage.tsx` — **DELETED**
- `src/utils/omrImageProcessor.ts` — **DELETED**

## 3. Routing, Permissions, Analytics & Config Cleaned
- **`src/App.tsx`**: Removed `ScanOMRPage` import and active `'scan'` workspace route. Requests to `/scan` or `/scan/*` now render a clean **410 Gone — Physical OMR Scanner Retired** notice (does NOT redirect to homepage) with links to Online OMR Practice, OMR Sheet Creator, and Templates. Changed `result_viewed` GA4 `source_page` from `'scan_result'` to `'practice_result'`.
- **`metadata.json`**: Cleared `requestFramePermissions` to `[]` (removed `"camera"` permission) and removed `"Scan"` from app description.
- **`vercel.json`**: Removed `/scan` and `/scan/:path*` rewrites; added `/admin` and `/admin/:path*` SPA rewrites while keeping `/results`, `/dashboard`, `/blog/:slug`, and all other active rewrites intact.
- **`scripts/prerender.tsx`**: Removed `'scan'` from `SPA_APP_ROUTES` so `dist/scan/` is no longer prerendered.
- **`src/utils/analytics.ts`**: Removed `'scanner_used'` from `OMRAnalyticsEvent`.
- **`src/utils/appSettings.ts`**: Removed `scannerSensitivity` and `autoStraighten`.
- **`src/utils/seo.ts` & `src/utils/seoConfig.ts`**: Removed scanner claims from Schema.org feature list and page metadata; marked `'scan'` and `'scan-retired'` as `noindex, nofollow`.
- **`index.html` & `public/llms.txt`**: Removed scanner references from `<title>`, OG/Twitter tags, and LLM documentation while keeping all 8 static PDFs, 8 preview PNGs, and `public/og-image.png` untouched.

## 4. UI Components & Pages Cleaned
- `src/components/common/Navbar.tsx` (removed Scan nav link)
- `src/components/common/Sidebar.tsx` (removed Scan sidebar item)
- `src/components/common/PWAInstallButton.tsx` (removed scanner claim)
- `src/components/omr/OMREditorDesignTab.tsx` (renamed optical alignment helper copy from scanner to print alignment)
- `src/components/omr/OMREditorAdvancedTab.tsx` (removed scanner compatibility claim)
- `src/pages/OMRCreatorPage.tsx` (removed `"compatible with our optical camera scanner"`)
- `src/pages/ResultsPage.tsx` (removed `"Scan OMR Sheet"` CTA and scanner empty-state copy)
- `src/pages/SettingsPage.tsx` (removed OMR Scanner Optical Engine section)
- `src/pages/DashboardPage.tsx`, `src/pages/MyTestsPage.tsx`, `src/pages/AnalyticsPage.tsx` (removed Scan cards/CTAs)
- `src/pages/HomePage.tsx`, `src/pages/FAQPage.tsx`, `src/pages/PricingPage.tsx`, `src/data/mockData.ts`
- `src/pages/legal/AboutPage.tsx`, `src/pages/legal/PrivacyPolicyPage.tsx`, `src/pages/legal/TermsPage.tsx` (removed camera/scanner claims and disclaimers)
- `src/pages/seo/OMRCoachingLanding.tsx`, `src/pages/seo/OMRSchoolsLanding.tsx`, `src/pages/seo/OMRSheetGeneratorLanding.tsx`

## 5. Package Dependencies Audit
- No scanner-only npm packages were present in `package.json`. Existing packages (`jspdf`, `qrcode`, `sharp`, `html2canvas-pro`) are actively required by the OMR Sheet Creator, PDF generator, and static asset pipeline and were preserved.

## 6. Preserved OMR Functionality
- Custom OMR Sheet Creator (5–200 questions, 2–5 options, sections, roll numbers, booklet codes, custom branding, live date picker)
- Vector A4 PDF export (`src/utils/omrVectorPdf.ts` & `src/utils/omrLayoutEngine.ts`)
- 8 pre-generated static PDFs (`public/pdfs/`) & 8 preview PNGs (`public/images/omr/`) + 10-entry image `sitemap.xml`
- Interactive Online OMR Practice Simulator, Answer Keys, Digital Scorecards, and PDF Scorecard Reports
