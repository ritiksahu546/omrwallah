# OMRWallah V33 Release Report

**Version:** V32 → V33  
**Production domain:** `https://omrwallah.in` (Studio-only build — NOT pushed or deployed)  
**Release date:** 2026-12-19

## Executive Summary
V33 delivers a full architectural redesign of the Kids Learning Games (12 games) and Brain Games (10 puzzles) hubs using a shared accessible gaming design system and 26 optimized local WebP illustrations, resolves every critical V32 build/privacy/logic defect, adds 10 dedicated crawlable game routes to the sitemap (82 → 92 URLs), and hardens client-side PDF/Image tools.

## Key Outcomes
- **All 64 educational features preserved** alongside OMR Creator, Online OMR Practice, PYQ, CBT, Mock Tests, Admin Panel, Dashboard, PWA, static PDFs, SEO metadata, `robots.txt`, `llms.txt`, and GA4 (`G-BRCKWGNR3M`).
- **Build & Lockfile:** Synchronized `package-lock.json` (`pdf-lib@1.17.1` + transitive dependencies); `npm ci --dry-run` exited 0; `tsc --noEmit` exited 0; full production build succeeded.
- **Child Privacy:** GA4 loader strictly bypassed on `/kids-games` and `/kids-games/*` in `index.html`, completely stripped from all 7 prerendered `/kids-games*` HTML files in `scripts/prerender.tsx`, and isolated via full document navigation across route boundaries in `src/App.tsx`.
- **Sudoku Uniqueness Fix:** Bitmask MRV backtracking solver + `countSolutions(board, 2)` verified **300/300 generated puzzles (100 Easy, 100 Medium, 100 Hard)** have strictly 1 unique solution (0 fallbacks triggered).
- **Scientific Calculator Fix:** Corrected unary/exponent precedence (`-2^2 = -4`, `(-2)^2 = 4`, `2^-2 = 0.25`, `2^3^2 = 512`) and added scientific notation support (`1e-3`, `2.5E+4`).
- **Privacy Storage Erasure:** All `ow_local_*_v1` keys and `ow_local_` prefix integrated into `clearAllStudentLocalData()`, plus explicit inline confirmation before resetting in `DashboardPage.tsx`.
- **Production Dependencies Audit:** `npm audit --omit=dev` reported **0 vulnerabilities**.
- **Scope Preserved:** Zero Vercel/GitHub deployment, zero Firestore/Storage rules changes, zero additional Firebase reads/writes for games/utilities, scanner stays retired (`/scan`), all features free.

## Status Summary
- **Automated unit/integration/build checks:** Passed (`npx tsx scripts/verifyV33.ts`, `tsc --noEmit`, `npm run build`).
- **Live physical-device visual / screen-reader QA:** Not executed in this CLI environment (recommended before public release).
- **Deployment / GitHub Push:** Intentionally skipped per Studio-only rule.
