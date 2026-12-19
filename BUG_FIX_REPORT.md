# V33 Bug Fix Report

## Resolved Defects

1. **`package-lock.json` Desync (V32 Critical Build Failure)**
   - **Cause:** `pdf-lib@1.17.1` and transitive dependencies (`@pdf-lib/standard-fonts`, `@pdf-lib/upng`, `pako@1.0.11`, `tslib@1.14.1`) were missing from `package-lock.json`.
   - **Fix:** Ran `npm install --package-lock-only` and verified `npm ci --dry-run` exits 0 cleanly.

2. **GA4 Child-Privacy Leak on `/kids-games` Routes (V32 Critical Privacy Issue)**
   - **Cause:** `index.html` loaded `googletagmanager.com/gtag/js` unconditionally on production hosts regardless of route path.
   - **Fix:** Added child-route early exit in `index.html` (`/kids-games`, `/kids-games/*`), completely stripped the GA4 `<script>` block from all prerendered `/kids-games*` HTML files in `scripts/prerender.tsx`, and added full-document navigation (`window.location.assign` / `reload`) when crossing the `/kids-games` boundary in `src/App.tsx`.
   - **Verification:** Passed — 0 occurrences of `googletagmanager.com`, `gtag(`, or `dataLayer` across all 7 emitted `/kids-games*` HTML files.

3. **Sudoku Multiple-Solution Bug (V32 Critical Game Defect)**
   - **Cause:** V32 used row/column/digit permutations without checking solution uniqueness.
   - **Fix:** Built `src/utils/sudokuEngine.ts` with bitmask MRV backtracking solver, `countSolutions(board, 2)` uniqueness verifier, clue restoration on ambiguity, and pre-verified unique fallbacks per difficulty.
   - **Verification:** Passed — 300/300 generated puzzles (100 Easy, 100 Medium, 100 Hard) verified strictly unique with 0 fallbacks needed.

4. **Scientific Calculator Unary/Exponent Precedence Bug (`src/utils/safeMathParser.ts`)**
   - **Cause:** `parsePower()` called `parseUnary()` on the base, causing `-2^2` to return `4` instead of `-4`. Scientific notation (`1e-3`, `2.5E+4`) was also unsupported.
   - **Fix:** Corrected grammar order to `parseTerm → parseUnary → parsePower → parsePostfix → parsePrimary` with right-associative unary exponents (`2^-2 = 0.25`, `2^3^2 = 512`), plus scientific notation tokenization.
   - **Verification:** Passed — 15/15 precedence/notation cases + 4 error guards.

5. **Local Storage Deletion Gap (`src/utils/privacyStorage.ts` & `DashboardPage.tsx`)**
   - **Cause:** `clearAllStudentLocalData()` omitted all `ow_local_*_v1` expansion keys, and `Reset Local Data` erased immediately without confirmation.
   - **Fix:** Added `LOCAL_EXPANSION_KEY_LIST` and `'ow_local_'` prefix to `clearAllStudentLocalData()`, added corrupted/unavailable storage guards in `localProgressStore.ts`, and added inline Confirm Reset / Cancel buttons in `DashboardPage.tsx`.
   - **Verification:** Passed — automated test confirmed 12 keys removed and unrelated keys preserved.

6. **PDF/Image Upload Validation & Memory Safety (`pdfBrowserOps.ts` & `imageBrowserOps.ts`)**
   - **Fix:** Added magic-byte signature checks (`%PDF-`, JPG, PNG, WebP, GIF, BMP), aggregate limits (`60 MB` PDF merge, `40 MB` images-to-PDF), and `24 MP` decoded image / canvas pixel ceilings.
   - **Verification:** Passed — automated magic-byte checks; browser OOM stress tests on massive real files not executed in CLI.

7. **Strict TypeScript Issues Caught During V33 Verification**
   - Typed `new Set<number>(...)` in `SudokuGame.tsx` and `new Map<string, BrainGameBestScore>(...)` in `BrainGamesHub.tsx`. `tsc --noEmit` exits 0 cleanly.
