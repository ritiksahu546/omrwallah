# V33 QA Test Report

Updated on 2026-12-19 after V33 stabilization pass. All checks below were genuinely executed in this environment (`npm ci`, `npm run lint`, `npm run build`, headless Chromium via Playwright Core, `scripts/verifyV33.ts`, `scripts/verifyMultiBonus.ts`, and `scripts/validateStaticAssets.ts --dir=dist`).

## 1. Build, Lockfile, Security & Sitemap

| Test Area | Result | Genuine Executed Evidence |
|---|---|---|
| Clean `package-lock.json` cross-platform optional deps | **Passed** | Regenerated lockfile cleanly (546 → 683 packages); **0 missing `optionalDependencies`** across all platforms, including all 12 `@napi-rs/canvas` entries and all `@tailwindcss/oxide` entries (including `wasm32-wasi`) |
| Clean `npm ci --no-audit --no-fund` | **Passed** | Exited `0` (`added 553 packages`) |
| `npm run lint` (`tsc --noEmit`) | **Passed** | Exited `0`, 0 TypeScript errors |
| `npm run build` (prebuild + Vite + PWA SW + SSG + asset check) | **Passed** | Exited `0`; 104 static HTML pages, 62 noindex SPA shells, `404.html`, `_retired-scan.html`, 118 precached SW entries |
| Production `npm audit --omit=dev` | **Passed** | `0` vulnerabilities (`info/low/moderate/high/critical` all `0`) |
| `public/sitemap.xml` & `dist/sitemap.xml` parity | **Passed** | Byte-for-byte identical, **92 unique public URLs** (all 82 previous URLs preserved + all 10 new dedicated game routes), `0` private route leaks |
| Static assets (`validateStaticAssets.ts --dir=dist`) | **Passed** | 8/8 PDFs, 8/8 preview PNGs (`600×848`), 18 sitemap image entries |
| Local WebP game assets in `dist/images/games/` | **Passed** | 26 WebP files verified |

## 2. Child Privacy & Guest Firebase Network Tests (Headless Chromium)

Tested via Playwright Core (`chrome-headless-shell`) serving `dist/` both locally (`127.0.0.1`) and with simulated production host (`https://omrwallah.in`). Outbound GA4 and Firebase requests were counted before aborting external egress.

| Scenario | GA4 Requests | Firebase Requests | Globals / Reload | Result |
|---|---|---|---|---|
| Direct `/kids-games` | `0` | `0` | `hasGtag: false`, `hasDataLayer: false`, `hasGaScript: false` | **Passed** |
| Direct `/kids-games/addition`, `multiplication`, `alphabet-matching`, `memory-matching`, `english-spelling` | `0` each | `0` each | `hasGtag: false`, `hasDataLayer: false`, `hasGaScript: false` | **Passed** |
| Direct `/kids-games?game=number-matching` | `0` | `0` | `hasGtag: false`, `hasDataLayer: false`, `hasGaScript: false` | **Passed** |
| `https://omrwallah.in/` (general-audience baseline) | `1` | `2` (CMS) | `hasGtag: true`, `hasDataLayer: true`, `gaDisabled: false` | **Passed** |
| Nav FROM `https://omrwallah.in/` TO `/kids-games` | **`0`** after nav | **`0`** after reload | `fullReloadOccurred: true`, `hasGtag: false`, `hasDataLayer: false`, `hasGaScript: false` | **Passed** |
| Guest `/brain-games`, `/brain-games/sudoku` | `0` | `0` | Local-only hub skips CMS Firestore fetch | **Passed** |
| Guest `/pdf-tools`, `/image-tools`, `/student-tools`, `/teacher-tools`, `/daily-learning`, `/free-resources` | `0` | `0` | Local-only hub skips CMS Firestore fetch | **Passed** |

Note: Before the stabilization fix, `App.tsx` eagerly called `fetchPublishedCMSFromFirestore()` on mount for all routes including local-only games and utilities. Guarding that `useEffect` reduced guest Firebase requests on all 8 local-only hubs (and dedicated game subroutes) to **0**.

## 3. Legacy Query IDs & Browser Back/Forward Synchronization (Headless Chromium)

| Check | Result | Evidence |
|---|---|---|
| `?game=number-matching` → Number Matching | **Passed** | Heading `Number Matching` + `All Kids Games` exit button rendered |
| `?game=alphabet-matching` → Alphabet Matching | **Passed** | Heading `Alphabet Matching` rendered |
| `?game=shape-recognition` → Shape Recognition | **Passed** | Heading `Shape Recognition` rendered |
| `?game=colour-recognition` → Colour Recognition | **Passed** | Heading `Colour Recognition` rendered |
| `?game=memory-matching` → Memory Matching | **Passed** | Heading `Memory Matching` rendered |
| `?game=number-counting` → Number Counting | **Passed** | Heading `Number Counting` rendered |
| `?game=english-spelling` → English Spelling | **Passed** | Heading `English Spelling` rendered |
| Kids dedicated Back/Forward (`/kids-games` → `/kids-games/addition` → Back → Forward) | **Passed** | Hub restored on Back (`activeGameId` cleared), game reopened on Forward |
| Kids query Back (`/kids-games` → `?game=subtraction` → Back) | **Passed** | Hub restored on Back |
| Brain dedicated Back/Forward (`/brain-games` → `/brain-games/sudoku` → Back → Forward) | **Passed** | Hub restored on Back (`activeGameId` cleared), game reopened on Forward |
| Brain query Back (`/brain-games` → `?game=mental-maths` → Back) | **Passed** | Hub restored on Back |

## 4. All 22 Games — Desktop (1280×800) & Mobile (320×640)

| Check | Result | Evidence |
|---|---|---|
| Kids hub thumbnails & horizontal overflow | **Passed** | 14/14 images loaded (`broken: []`), overflow `0px` at 1280px & 320px |
| Brain hub thumbnails & horizontal overflow | **Passed** | 11/11 images loaded (`broken: []`), overflow `0px` at 1280px & 320px |
| 12 Kids games — Desktop (1280×800) | **Passed (12/12)** | Headings, overflow ≤1px, Pause modal → Restart, Exit to hub; 0 page errors |
| 12 Kids games — Mobile (320×640) | **Passed (12/12)** | Headings, overflow ≤1px, Pause modal → Restart, Exit to hub; 0 page errors |
| 10 Brain games — Desktop (1280×800) | **Passed (10/10)** | Headings, overflow ≤1px, Pause modal → Restart, Exit to hub; 0 page errors |
| 10 Brain games — Mobile (320×640) | **Passed (10/10)** | Headings, overflow ≤1px, Pause modal → Restart, Exit to hub; 0 page errors |
| Deep gameplay interactions | **Passed** | Kids Addition (Medium + Hint + option click + feedback), Kids Memory (8 cards, flip 2), Brain Sudoku (editable cells + Notes + Hint), Brain Sliding Puzzle (8 tiles, move counter incremented), Brain Word Scramble (Hint active) |

## 5. Core Engine, Security & Regression Checks

| Test Area | Result | Evidence |
|---|---|---|
| Sudoku uniqueness (`verifyV33.ts`) | **Passed** | Easy `100/100`, Medium `100/100`, Hard `100/100`, 0 fallbacks |
| Scientific Calculator (engine + live UI) | **Passed** | 15 engine cases + 4 error guards; live UI verified `-2^2 = -4`, `(-2)^2 = 4`, `2^-2 = 0.25`, `2.5e-2 = 0.025` |
| Sliding Puzzle solvability (`verifyV33.ts`) | **Passed** | 50× 3×3 + 50× 4×4 boards 100% solvable |
| Kids/Brain datasets & division generator | **Passed** | 180 generated math/division checks passed |
| Local data erasure (`clearAllStudentLocalData`) | **Passed** | Removed 12 keys, preserved unrelated keys |
| PDF/Image magic-byte header validation | **Passed** | Rejects spoofed headers, accepts valid headers |
| Multi-correct + bonus & PYQ/CBT scoring (`verifyMultiBonus.ts`) | **Passed (45/45)** | TXT/CSV/JSON bulk import, `+1/0` & `+1/-0.25` scoring, EN/HI review views, CTET 30Q PYQ (`20/30`), SSC CGL 24Q CBT (`28/48`) |
| Page smoke checks (`/creator`, `/templates`, `/practice`, `/pyq`, `/cbt`, `/mock-tests`, `/admin/login`, `/omr-sheet-pdf`, `/blank-omr-sheet-pdf`, `/ctet-omr-sheet`, `/hindi/ctet-omr-sheet`) | **Passed (11/11)** | Key headings loaded, `0` page errors |
| `/mock-tests` type filter | **Passed** | `Mini Mock` option present; `Full-Length Mock` excludes 24Q Mini Mock |
| Private route `noindex, nofollow` (raw HTML + live DOM) | **Passed (with minor note)** | `/results`, `/profile`, `/saved`, `/dashboard`, `/admin/login` all emit `noindex, nofollow` in raw HTML and live DOM (see minor blocker/note below) |

## 6. Remaining Blockers & Unexecuted Checks

- **Minor live-DOM duplicate `<meta name="robots">` tag (low priority):** On private routes (`/results`, `/profile`, `/saved`, `/dashboard`, `/admin/login`), `index.html`'s inline early noindex script inserts a `<meta name="robots" content="noindex, nofollow">` before the HTML parser reaches the prerendered `<meta name="robots" content="noindex, nofollow" />` tag, leaving two tags in the live DOM (raw static HTML has only one). Both report `noindex, nofollow` in steady state; deduplicating inside `updatePageSEO()` is a clean future polish.
- **Not executed — live authenticated Firestore E2E writes / Admin CRUD:** Production data mutations are forbidden in this Studio stabilization pass; live admin/student cloud writes require a staging or emulator run.
- **Not executed — physical mobile touch hardware & real screen readers (NVDA/VoiceOver):** Tested in headless Chromium at 1280×800 and 320×640 viewports only.
- **Not executed — live production Lighthouse / field Core Web Vitals:** Must be measured after publishing to production hosting (`https://omrwallah.in`).
- **Environment warning (non-blocking):** `npm ci` logs `EBADENGINE` warnings for Firebase subpackages declaring `node >=24.12.0` while running on Node `v22.24.0` (matches the AI Studio runtime).
