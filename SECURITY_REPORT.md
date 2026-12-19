# V33 Security & Privacy Report

- **Child Privacy (Strict Isolation):**
  - `/kids-games` and `/kids-games/*` emit **zero** `googletagmanager.com`, `gtag(`, or `dataLayer` loader code in prerendered HTML (verified across all 7 emitted HTML files).
  - `index.html` contains an early `isChildRoute` guard setting `window['ga-disable-G-BRCKWGNR3M'] = true` before initializing `dataLayer`/`gtag`.
  - Crossing between `/kids-games*` and non-kids routes in `src/App.tsx` performs full document navigation (`window.location.assign` / `reload`) so scripts never linger across routes.
  - Kids Games never collect names, emails, photos, chat, public leaderboards, or behavioural analytics; only non-identifying local preferences (`soundEnabled`, `volume`, `reducedMotion`, `language`, and recent `gameId`/`difficulty`) are stored locally.
- **No Dynamic Code Execution:** `safeMathParser.ts` uses pure recursive-descent tokenization/parsing (zero `eval()` or `new Function()`). Verified `alert(1)` throws safely.
- **File Upload Hardening:**
  - `pdfBrowserOps.ts` checks `%PDF-` magic bytes, JPG/PNG/WebP magic bytes, per-file size limits (`25 MB` PDF, `15 MB` image), aggregate limits (`60 MB` merge, `40 MB` images-to-PDF), `200`-page limit, and `24 MP` canvas ceiling.
  - `imageBrowserOps.ts` checks JPG/PNG/WebP/GIF/BMP magic bytes, `15 MB` file limit, and `24 MP` decoded/canvas pixel ceiling.
  - All user files remain strictly in browser memory; zero server uploads.
- **Complete Local Data Erasure:** `clearAllStudentLocalData()` now wipes all `LOCAL_EXPANSION_KEY_LIST` keys and any `ow_local_` prefixed keys. `DashboardPage.tsx` requires explicit confirmation before wiping local data.
- **Dependency Audit:** `npm audit --omit=dev` returned **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`).
- **Firestore & Storage Rules:** Unchanged; zero new cloud collections or read/write paths added.
