# V33 Performance Report

Measured from `dist/assets/` after full Vite production build (2026-12-19):

| Chunk / Asset | V32 Baseline | V33 Measured | Notes |
|---|---|---|---|
| `index-*.js` (main entry) | 555.57 KB | **481 KB** | ~75 KB reduction on main entry chunk |
| `KidsGamesHub-*.js` (lazy) | 34 KB | **46 KB** | Full visual games, bilingual UI, design system (+ `kidsGamesData` 38 KB split chunk) |
| `BrainGamesHub-*.js` (lazy) | 29 KB | **57 KB** | Full MRV unique-solution Sudoku engine, SVG diagrams, all 10 games |
| `vendor-firebase-*.js` | — | **717 KB** | Pre-existing Firebase chunk (unchanged) |
| `vendor-pdf-lib-*.js` (lazy) | 440.07 KB | **430 KB** | Lazy-loaded strictly when PDF Tools are used |
| `pdf-*.js` (`pdfjs-dist`, lazy) | — | **490 KB** | Lazy-loaded strictly on PDF-to-Image |
| `index-*.css` | — | **126 KB** | Tailwind CSS v4 bundle |
| `public/images/games/*.webp` | 0 KB | **256.2 KB** | 26 crisp local WebP files (~9.8 KB avg; lazy-loaded on cards) |

## Sudoku Generator Latency
Measured via `npx tsx scripts/verifyV33.ts` (Node.js):
- Easy (100 puzzles): **261 ms total** (~2.6 ms/puzzle, 0 fallbacks)
- Medium (100 puzzles): **280 ms total** (~2.8 ms/puzzle, 0 fallbacks)
- Hard (100 puzzles): **502 ms total** (~5.0 ms/puzzle, 0 fallbacks)

## Limitations
- Live Lighthouse Core Web Vitals (LCP, CLS, INP) on throttled 4G mobile hardware were **not executed** in this CLI environment.
