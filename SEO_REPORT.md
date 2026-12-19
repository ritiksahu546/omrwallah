# V33 SEO Report

- **Sitemap Preservation & Expansion:**
  - All 82 prior public URLs remain preserved in `dist/sitemap.xml`.
  - Added **10 dedicated, genuinely playable game pages** → **92 public URLs total** (verified via `scripts/verifyV33.ts`):
    - Kids Games: `/kids-games/addition`, `/kids-games/multiplication`, `/kids-games/alphabet-matching`, `/kids-games/memory-matching`, `/kids-games/english-spelling`
    - Brain Games: `/brain-games/sudoku`, `/brain-games/memory-card`, `/brain-games/number-series`, `/brain-games/sliding-puzzle`, `/brain-games/word-scramble`
  - Query-parameter links (`?game=<id>`) remain supported for backward compatibility.
- **Metadata & Canonicals:** Every new route has a unique `<title>`, `<meta name="description">`, self-canonical URL, breadcrumbs, and FAQ schema in `src/utils/seoConfig.ts`. Updated Brain Games FAQ wording to accurately describe MRV unique-solution Sudoku verification.
- **Private Routes Excluded:** Confirmed `/admin`, `/profile`, and `/results` are **not** present in `dist/sitemap.xml`.
- **AI Discovery (`public/llms.txt`):** Updated Kids Games and Brain Games descriptions with dedicated URLs, MRV unique-solution Sudoku guarantee, and child-privacy HTML stripping note.
- **GA4 Measurement:** Preserved gated GA4 (`G-BRCKWGNR3M`) on non-kids public pages; strictly stripped from all `/kids-games*` prerendered HTML.
- **Robots / `OAI-SearchBot`:** Unchanged.
